/* LST Lab. The player owns the game and can keep playing without advice. */
(function (root) {
  'use strict';
  const version = new URL(document.currentScript.src).searchParams.get('v');
  // An older cached page has no token. Use its own coach for that page
  // instead of asking a separately cached, unversioned worker.
  const workerURL = version
    ? 'lst-worker.js?v=' + encodeURIComponent(version)
    : null;
  const $ = (id) => document.getElementById(id),
    R = root.STRules,
    C = root.LstCoach,
    P = root.LabPlayer,
    binding = P.settings(localStorage),
    { keys, das } = binding,
    repeating = new Map(),
    canvas = $('b'),
    ctx = canvas.getContext('2d'),
    buttons = [...document.querySelectorAll('[data-action]')];
  const names = {
    L: 'Left',
    R: 'Right',
    SD: 'Down',
    HD: 'Hard drop',
    CW: 'CW',
    CCW: 'CCW',
    R180: '180°',
    HOLD: 'Hold',
    RESET: 'Restart',
    UNDO: 'Undo',
  };
  let game,
    enabled = true,
    advice = null,
    worker = null,
    pending = false,
    serial = 0,
    watchdog,
    delay;
  function sequence(actions) {
    const parts = [];
    for (const action of actions) {
      if (parts.at(-1)?.action === action) parts.at(-1).count++;
      else parts.push({ action, count: 1 });
    }
    return parts
      .map(
        ({ action, count }) => names[action] + (count > 1 ? ' ×' + count : ''),
      )
      .join(' · ');
  }
  function describe(a) {
    const cols = R.cells(a.target).map(([x]) => x + 1),
      min = Math.min(...cols),
      max = Math.max(...cols);
    const where = min === max ? 'column ' + min : 'columns ' + min + '–' + max;
    const heading =
      (a.actions[0] === 'HOLD' ? 'Hold for ' : 'Place ') +
      a.target.type +
      ' in ' +
      where;
    const well = a.flip ? 8 : 3;
    const why = {
      lift: 'Raise the two low columns to match the next hook slot.',
      double: 'Spin into the ' + a.phase + ' slot for a full double.',
      quad: 'Use the open channel to clear four rows and lower the stack.',
      bridge: 'Leave a small gap. A visible piece can slide under it.',
      tuck: 'Slide into the gap to fill the row under the overhang.',
      wide:
        game.score.locks === 0 &&
        a.target.type === 'I' &&
        min === 4 &&
        max === 7
          ? 'Lay I flat across the middle. Both channels are still open.'
          : 'Build up the wide side. Leave column ' + well + ' open for T.',
      narrow: ['L', 'J'].includes(a.target.type)
        ? 'Build the hook on the two-column side.'
        : 'Fit the zigzag on the two-column side.',
      roof: 'Make an overhang for the T-spin in column ' + well + '.',
    };
    return [heading, why[a.role], sequence(a.actions)];
  }
  function status() {
    const { state, score } = game;
    if (state.topOut) return ['Game over', 'Undo or restart to try again.'];
    if (score.wastedAt)
      return [
        'T missed a full double on piece ' + score.wastedAt,
        'Undo to retry the T or continue manually.',
      ];
    if (!enabled)
      return ['Advice off', 'Play manually or turn advice back on.'];
    if (pending) return ['Checking a move…'];
    if (advice?.kind === 'reveal')
      return [
        'Hold ' + state.active.type + ' first',
        'See one more piece before choosing the opening.',
        'Hold only · No piece locks',
      ];
    if (advice?.kind === 'supported') return describe(advice);
    if (['clock', 'movement', 'attempts', 'watchdog'].includes(advice?.reason))
      return [
        'No move verified this turn',
        'Play manually, undo or start a new game.',
      ];
    if (advice?.reason === 'error')
      return [
        'Coach unavailable',
        'Toggle advice to retry or keep playing manually.',
      ];
    return ['No checked LST move', 'Play manually, undo or try a new deal.'];
  }
  function drawBoard(state, a) {
    ctx.clearRect(0, 0, 200, 440);
    if (a) {
      ctx.fillStyle = '#332638';
      ctx.fillRect((a.flip ? 7 : 2) * 20, 0, 20, 440);
    }
    state.board.slice(18).forEach((row, y) =>
      [...row].forEach((type, x) => {
        if (type !== '.') P.paintCell(ctx, x, y, type);
      }),
    );
    if (state.active && !state.topOut) {
      let ghost = state;
      for (let i = 0; i < 40; i++) {
        const next = R.move(ghost, 'SD');
        if (next === ghost) break;
        ghost = next;
      }
      for (const pose of [ghost, state]) {
        for (const [x, y] of R.cells(pose.active))
          if (y >= 18)
            P.paintCell(ctx, x, y - 18, state.active.type, 20, pose !== state);
      }
    }
    const target = $('lst-target');
    target.replaceChildren();
    if (a)
      for (const [x, y] of R.cells(a.target)) {
        const rect = document.createElementNS(target.namespaceURI, 'rect');
        for (const [k, v] of Object.entries({
          x: x * 20 + 2,
          y: (y - 18) * 20 + 2,
          width: 16,
          height: 16,
          fill: 'none',
          stroke: '#ffc85b',
          'stroke-width': 3,
        }))
          rect.setAttribute(k, v);
        target.append(rect);
      }
    canvas.setAttribute(
      'aria-label',
      'Practice board. ' +
        (state.topOut ? 'Game over' : state.active.type + ' active'),
    );
  }
  function drawQueues() {
    const { hold, queue, topOut } = game.state;
    P.miniature($('h'), [hold], R);
    P.miniature($('n'), queue, R);
    $('h').setAttribute('aria-label', 'Held piece ' + (hold || 'none'));
    $('n').setAttribute('aria-label', 'Next pieces ' + queue.join(' '));
    $('hold-state').textContent = topOut ? 'Unavailable' : 'Unlimited swaps';
    if (root.TrainingSettings.bagBoundaries) {
      const n = $('n').getContext('2d');
      n.fillStyle = '#bbb';
      for (let i = 1; i < queue.length; i++)
        if ((game.seen - queue.length + i) % 7 === 0)
          n.fillRect(0, i * 60 - 9, 78, 2);
    }
  }
  function render() {
    const { state, score } = game;
    const a = advice?.kind === 'supported' ? advice : null;
    drawBoard(state, a);
    drawQueues();
    for (const key of ['lines', 'doubles', 'quads'])
      $(key).textContent = score[key];
    $('pieces').textContent = score.locks;
    $('after').textContent = Math.max(0, score.doubles - 2);
    $('undo').disabled = !game.canUndo;
    $('coach-toggle').textContent = enabled ? 'Advice ON' : 'Advice OFF';
    $('coach-toggle').setAttribute('aria-pressed', String(enabled));
    const swap = advice?.kind === 'reveal';
    $('play-advice').disabled = !a && !swap;
    $('play-advice').textContent = swap ? 'Play Hold' : 'Play suggested move';
    for (const b of buttons) b.disabled = state.topOut;
    const [move, reason = '', path = ''] = status();
    $('move').textContent = move;
    $('reason').textContent = reason;
    $('path').textContent = path;
    const usage = score.tLocks
      ? 'Full doubles on ' +
        score.doubles +
        ' of ' +
        score.tLocks +
        (score.tLocks === 1 ? ' locked T' : ' locked Ts')
      : 'No T locked yet';
    const pendingT = state.hold === 'T' ? ' · T in Hold' : '';
    $('progress').textContent =
      usage +
      pendingT +
      ' · Other clears ' +
      score.otherClears +
      ' (' +
      score.otherLines +
      (score.otherLines === 1 ? ' line)' : ' lines)');
    $('progress').classList.toggle('missed', !!score.wastedAt);
    $('mode').textContent = game.demo
      ? 'Example · FOUR’s opening bags and a fixed continuation. Both restart controls repeat the deal. Choose New game for shuffled practice.'
      : 'Opening seed ' +
        game.seed +
        ' · The Restart button keeps the first seven pieces and reshuffles later bags. Use New game or the Restart key for a fresh first bag.';
  }
  function cancel() {
    serial++;
    clearTimeout(delay);
    clearTimeout(watchdog);
    if (pending) {
      worker?.terminate();
      worker = null;
    }
    pending = false;
    advice = null;
  }
  function finish(id, a) {
    if (!pending || id !== serial) return;
    clearTimeout(watchdog);
    pending = false;
    advice =
      a?.kind === 'abstain' || C.validates(game.state, a, game.score)
        ? a
        : { kind: 'abstain', reason: 'error' };
    render();
  }
  function fail(id, reason) {
    if (!pending || id !== serial) return;
    worker?.terminate();
    worker = null;
    finish(id, { kind: 'abstain', reason });
  }
  function ask(id) {
    if (!pending || id !== serial) return;
    const request = C.request(game.state, game.score);
    try {
      if (
        !workerURL ||
        typeof Worker !== 'function' ||
        location.protocol === 'file:'
      ) {
        finish(id, C.decide(request.state, request.progress));
        return;
      }
      if (!worker) {
        const current = new Worker(workerURL);
        current.onmessage = ({ data }) => finish(data.id, data.advice);
        current.onerror = () => {
          if (current === worker) fail(serial, 'error');
        };
        worker = current;
      }
      watchdog = setTimeout(() => fail(id, 'watchdog'), 6500);
      worker.postMessage({ id, ...request });
    } catch {
      fail(id, 'error');
    }
  }
  function refresh(next = null, manual = false) {
    cancel();
    if (enabled && !game.state.topOut && !game.score.wastedAt) {
      advice = next;
      pending = !advice;
    }
    render();
    if (!pending) return;
    const id = serial;
    if (manual && typeof Worker === 'function')
      delay = setTimeout(() => ask(id), 50);
    else ask(id);
  }
  function stopRepeating() {
    for (const timer of repeating.values()) {
      clearTimeout(timer.timeout);
      clearInterval(timer.interval);
    }
    repeating.clear();
  }
  function newGame(demo = false) {
    stopRepeating();
    game = root.LstPractice.session(
      demo ? 0 : crypto.getRandomValues(new Uint32Array(1))[0],
      demo,
    );
    refresh();
  }
  function input(action) {
    if (action === 'RESET') return newGame(game.demo);
    if (action === 'UNDO') {
      stopRepeating();
      if (game.undo()) refresh();
      return;
    }
    if (!game.input(action)) return;
    refresh(C.advance(game.state, advice, action, game.score), action !== 'HD');
  }
  for (const b of buttons)
    b.addEventListener('click', () => input(b.dataset.action));
  $('undo').onclick = () => input('UNDO');
  $('new').onclick = () => {
    stopRepeating();
    game.restart({ shuffleTail: true });
    refresh();
    canvas.focus();
  };
  $('random').onclick = () => {
    newGame();
    canvas.focus();
  };
  $('example').onclick = () => {
    newGame(true);
    canvas.focus();
  };
  $('play-advice').onclick = () => {
    if (!['supported', 'reveal'].includes(advice?.kind)) return;
    stopRepeating();
    if (game.play(advice)) refresh();
    else refresh({ kind: 'abstain', reason: 'error' });
  };
  function toggle() {
    enabled = !enabled;
    refresh();
  }
  $('coach-toggle').onclick = toggle;
  const toggleKey = () => STBinding.resolve(localStorage, Object.keys(keys));
  function showKey(code, name) {
    const key = document.createElement('kbd');
    key.textContent = code.replace(/^Key([A-Z])$/, '$1');
    const label = document.createElement('span');
    label.append(key, ' ', name);
    $('controls').append(label);
  }
  for (const [code, action] of Object.entries(keys))
    showKey(code, names[action]);
  if (toggleKey()) showKey(toggleKey(), 'Toggle advice');
  document.addEventListener('keydown', (event) => {
    if (
      event.ctrlKey ||
      event.metaKey ||
      event.altKey ||
      STBinding.textEntry(event.target) ||
      event.target.closest?.('button,a,summary,[role="button"]')
    )
      return;
    const action = keys[event.code],
      switchAdvice = event.code === toggleKey();
    if (!action && !switchAdvice) return;
    event.preventDefault();
    if (event.repeat || repeating.has(event.code)) return;
    if (switchAdvice) {
      toggle();
      return;
    }
    input(action);
    if (['L', 'R', 'SD'].includes(action))
      P.repeat(repeating, event.code, action, input, binding);
  });
  document.addEventListener('keyup', (event) => {
    const token = repeating.get(event.code);
    if (!token) return;
    clearTimeout(token.timeout);
    clearInterval(token.interval);
    repeating.delete(event.code);
  });
  root.addEventListener('blur', stopRepeating);
  root.addEventListener('pagehide', () => {
    stopRepeating();
    cancel();
    worker?.terminate();
    worker = null;
  });
  root.addEventListener('pageshow', (event) => {
    if (event.persisted) refresh();
  });
  root.addEventListener('storage', (event) => {
    if (event.key === null || event.key === 'bagBoundaries') drawQueues();
  });
  root.DAS = das;
  root.ctrlsPopup = () =>
    root.open('controls.html', 'popup', 'width=1200,height=800');
  root.LstLab = Object.freeze({
    snapshot: () =>
      JSON.parse(
        JSON.stringify({
          state: game.state,
          score: game.score,
          seen: game.seen,
          seed: game.seed,
          demo: game.demo,
          enabled,
          advice,
          pending,
        }),
      ),
  });
  newGame();
})(globalThis);
