/* Random seven-bag practice with the shared lab controls. */
(function (root) {
  'use strict';
  const R = root.STRules,
    M = root.STMirror,
    random = root.TstRandom,
    bags = root.TstSimulation;
  const $ = (id) => document.getElementById(id);
  const mirror = $('tst-mirror');
  const ctx = $('b').getContext('2d');
  const { keys, das, arr, sdr } = LabPlayer.settings(localStorage);
  root.DAS = das;
  const repeating = new Map();
  let state,
    future,
    cursor,
    lines,
    locks,
    triples,
    history,
    turnStart,
    advice,
    suggest;
  let coachEnabled = true,
    mirrored = false,
    seed,
    supply,
    route;
  function draw() {
    // Keep previously revealed pieces for undo. Never hand the generator,
    // the seed or the cached tail to a planner.
    if (cursor >= future.length) {
      if (supply) future.push(supply());
      else future.push(...LabPlayer.bag());
    }
    const type = future[cursor++];
    return mirrored ? M.piece(type) : type;
  }
  function refill() {
    while (state.queue.length < 6) state.queue.push(draw());
  }
  function save() {
    return {
      state: R.createState(state),
      cursor,
      lines,
      locks,
      triples,
    };
  }
  function newGame() {
    seed = root.crypto.getRandomValues(new Uint32Array(1))[0];
    reset();
  }
  function reset({ keepOpening = false, rewind = false } = {}) {
    stopRepeating();
    if (!rewind) {
      // Discard both the cached tail and the old generator's partial bag.
      supply = keepOpening ? null : bags.generator(seed);
      future = keepOpening ? future.slice(0, 7) : [];
    }
    cursor = 0;
    state = bags.initial(draw);
    lines = locks = triples = 0;
    startTurn();
    history = [];
    turnStart = null;
    refresh();
  }
  function startTurn() {
    route = null;
    suggest = random.forTurn(triples, mirrored);
  }
  function refresh(action) {
    advice = null;
    if (coachEnabled && !state.topOut) {
      route ??= suggest(state, action);
      advice = route;
    }
    render();
  }
  const actionNames = {
    L: 'Left',
    R: 'Right',
    SD: 'Down',
    CW: 'CW',
    CCW: 'CCW',
    R180: '180°',
    HD: 'Hard drop',
    HOLD: 'Hold',
    RESET: 'Restart',
    UNDO: 'Undo',
  };
  function compact(actions) {
    return actions
      .reduce((parts, action) => {
        const last = parts.at(-1);
        if (last?.action === action) last.count++;
        else parts.push({ action, count: 1 });
        return parts;
      }, [])
      .map(({ action, count }) => {
        return (
          (actionNames[action] || action) + (count > 1 ? ' ×' + count : '')
        );
      })
      .join(' → ');
  }
  function render() {
    ctx.clearRect(0, 0, 200, 440);
    ctx.fillStyle = '#332638';
    ctx.fillRect(mirrored ? 120 : 0, 0, 80, 440);
    mirror.checked = mirrored;
    $('tst-orientation').textContent = mirrored
      ? 'Build the tower on the right. Fill on the left.'
      : 'Build the tower on the left. Fill on the right.';
    state.board.forEach((row, y) => {
      if (y < 18) return;
      [...row].forEach((type, x) => {
        if (type !== '.') LabPlayer.paintCell(ctx, x, y - 18, type);
      });
    });
    if (state.active) {
      let ghost = state;
      for (let i = 0; i < 40; i++) {
        const next = R.move(ghost, 'SD');
        if (next === ghost) break;
        ghost = next;
      }
      R.cells(ghost.active).forEach(([x, y]) => {
        if (y >= 18)
          LabPlayer.paintCell(ctx, x, y - 18, ghost.active.type, 20, true);
      });
      R.cells(state.active).forEach(([x, y]) => {
        if (y >= 18) LabPlayer.paintCell(ctx, x, y - 18, state.active.type);
      });
    }
    LabPlayer.miniature($('h'), [state.hold], R);
    LabPlayer.miniature($('n'), state.queue.slice(0, 6), R);
    $('h').setAttribute('aria-label', `Held piece: ${state.hold || 'none'}`);
    $('n').setAttribute('aria-label', `Next pieces: ${state.queue.join(' ')}`);
    $('hold-state').textContent =
      !state.topOut && state.active ? 'Unlimited swaps' : 'Unavailable';
    $('lines').textContent = lines;
    $('pieces').textContent = locks;
    $('undo').disabled = !turnStart && !history.length;
    $('status').textContent = state.topOut
      ? 'Game over. Restart or undo to try again.'
      : !coachEnabled
        ? 'Advice off.'
        : advice?.kind === 'supported'
          ? advice.label +
            ' ' +
            advice.target.type +
            ': ' +
            compact(advice.actions)
          : advice?.reason || 'No checked advice.';
    const support = bags.right(mirrored ? M.board(state.board) : state.board);
    $('milestone').textContent =
      triples +
      ' full T-spin Triple' +
      (triples === 1 ? '' : 's') +
      (mirrored ? ' · Left peak ' : ' · Right peak ') +
      support.peak +
      ' · ' +
      support.headroom +
      ' rows of headroom';
    $('play-advice').disabled = advice?.kind !== 'supported';
    document
      .querySelectorAll('[data-action]')
      .forEach((b) => (b.disabled = state.topOut));
    $('coach-toggle').textContent = coachEnabled ? 'Advice ON' : 'Advice OFF';
    $('coach-toggle').setAttribute('aria-pressed', String(coachEnabled));
    $('tst-target').replaceChildren();
    if (advice?.kind === 'supported' && coachEnabled) {
      for (const [x, y] of R.cells(advice.target)) {
        if (y < 18) continue;
        const rect = document.createElementNS(
          'http://www.w3.org/2000/svg',
          'rect',
        );
        for (const [k, v] of Object.entries({
          x: x * 20 + 2,
          y: (y - 18) * 20 + 2,
          width: 16,
          height: 16,
          fill: 'none',
          stroke: '#ffc85b',
          'stroke-width': 3,
        }))
          rect.setAttribute(k, String(v));
        $('tst-target').append(rect);
      }
    }
  }
  function input(action) {
    if (action === 'RESET') return newGame();
    if (action === 'UNDO') {
      const saved = turnStart || history.pop();
      if (saved) {
        ({ state, cursor, lines, locks, triples } = saved);
        startTurn();
        turnStart = null;
      }
      refresh();
      return;
    }
    if (state.topOut) return;
    const next = R.move(state, action);
    if (next === state) return;
    if (!turnStart) turnStart = save();
    route = null;
    state = next;
    if (action === 'HD') {
      history.push(turnStart);
      if (history.length > 100) history.shift();
      turnStart = null;
      const e = state.lastEvent;
      locks++;
      lines += e.lines;
      if (random.full(e)) triples++;
      startTurn();
    }
    refill();
    refresh(action);
  }
  document
    .querySelectorAll('[data-action]')
    .forEach((b) => b.addEventListener('click', () => input(b.dataset.action)));
  mirror.addEventListener('change', () => {
    const next = mirror.checked;
    mirror.blur();
    if (next === mirrored) return;
    stopRepeating();
    const started = locks > 0 || !!turnStart;
    if (
      started &&
      !root.confirm(
        'Switch sides and restart this deal? Your current position and Undo history will be lost.',
      )
    ) {
      mirror.checked = mirrored;
      return;
    }
    mirrored = next;
    // Keep even the private tail when inspecting an untouched deal.
    reset({ keepOpening: true, rewind: !started });
    $('b').focus();
  });
  $('random').addEventListener('click', () => {
    newGame();
    $('b').focus();
  });
  $('new').addEventListener('click', () => {
    reset({ keepOpening: true });
    $('b').focus();
  });
  $('undo').addEventListener('click', () => input('UNDO'));
  $('coach-toggle').addEventListener('click', () => {
    coachEnabled = !coachEnabled;
    refresh();
  });
  $('play-advice').addEventListener('click', () => {
    if (advice?.kind !== 'supported') return;
    const actions = advice.actions;
    // Guard the complete path before touching the board.
    const replay = R.replay(state, actions);
    if (
      !replay.valid ||
      replay.events.length !== 1 ||
      !random.validates(state, advice, undefined, mirrored)
    )
      return;
    for (const action of actions) input(action);
  });
  const keyNames = {
    ArrowLeft: '←',
    ArrowRight: '→',
    ArrowDown: '↓',
    ArrowUp: '↑',
    ShiftLeft: 'Left Shift',
    ShiftRight: 'Right Shift',
  };
  for (const [code, action] of Object.entries(keys)) {
    const key = document.createElement('kbd');
    key.textContent = keyNames[code] || code.replace(/^Key([A-Z])$/, '$1');
    const label = document.createElement('span');
    label.append(key, ' ', actionNames[action]);
    $('controls').append(label, ' ');
  }
  function stopRepeating() {
    for (const timer of repeating.values()) {
      clearTimeout(timer.timeout);
      clearInterval(timer.interval);
    }
    repeating.clear();
  }
  document.addEventListener('keydown', (event) => {
    if (
      event.ctrlKey ||
      event.metaKey ||
      event.altKey ||
      STBinding.textEntry(event.target) ||
      event.target.closest?.('button,a,summary,[role="button"],.lab-phase')
    )
      return;
    if (event.code === STBinding.resolve(localStorage, Object.keys(keys))) {
      event.preventDefault();
      if (!event.repeat) $('coach-toggle').click();
      return;
    }
    const action = keys[event.code];
    if (!action) return;
    event.preventDefault();
    if (event.repeat || repeating.has(event.code)) return;
    input(action);
    if (['L', 'R', 'SD'].includes(action))
      LabPlayer.repeat(repeating, event.code, action, input, { arr, sdr, das });
  });
  document.addEventListener('keyup', (event) => {
    const token = repeating.get(event.code);
    if (token) {
      clearTimeout(token.timeout);
      clearInterval(token.interval);
      repeating.delete(event.code);
    }
  });
  window.addEventListener('blur', stopRepeating);
  window.addEventListener('pagehide', stopRepeating);
  root.ctrlsPopup = () =>
    window.open('controls.html', 'popup', 'width=1200,height=800');
  root.InfiniteTst = Object.freeze({
    snapshot: () => ({
      ...save(),
      mirrored,
      // Preserve the snapshot diagnostic without storing an input latch.
      broken: advice?.kind === 'abstain',
      seed,
      advice: advice && JSON.parse(JSON.stringify(advice)),
    }),
  });
  newGame();
})(globalThis);
