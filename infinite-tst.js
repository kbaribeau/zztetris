/* Teaching drill and public-preview practice share the native lab controls. */
(function (root) {
  'use strict';
  const R = root.STRules,
    C = root.InfiniteTstCoach,
    random = root.TstRandom,
    bags = root.TstSimulation;
  const $ = (id) => document.getElementById(id);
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
    broken;
  const drillHelp = $('help').textContent,
    drillNote = $('session-note').textContent;
  let coachEnabled = true,
    seed = null,
    supply,
    route;
  const fromBags = () => seed !== null;
  function draw() {
    // Keep previously revealed pieces for undo. Never hand the generator,
    // the seed or the cached tail to a planner.
    if (cursor >= future.length) {
      if (fromBags()) future.push(supply());
      else future.push(...LabPlayer.bag());
    }
    return future[cursor++];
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
      broken,
    };
  }
  function reset() {
    stopRepeating();
    const practice = fromBags();
    $('drill').setAttribute('aria-pressed', String(!practice));
    $('random').setAttribute('aria-pressed', String(practice));
    $('new').textContent = practice ? 'Restart bags' : 'Restart drill';
    $('help').textContent = practice
      ? 'Each suggestion checks one placement using Hold and six previews. The next Triple can depend on pieces you cannot see yet. Undo or restart to return to a checked move.'
      : drillHelp;
    $('session-note').textContent = practice
      ? 'Playing seed ' + seed + '. Restart to repeat these bags from empty.'
      : drillNote;
    $('seed-error').hidden = true;
    $('seed').removeAttribute('aria-invalid');
    if (practice) {
      supply = bags.generator(seed);
      future = [];
      cursor = 0;
      state = bags.initial(draw);
    } else {
      state = C.newDrill();
      future = [...C.stream];
      cursor = 7;
    }
    route = null;
    lines = locks = triples = 0;
    broken = false;
    history = [];
    turnStart = null;
    refresh();
  }
  function refresh() {
    advice = null;
    if (coachEnabled && !broken && !state.topOut) {
      if (fromBags()) {
        route ??= random.decide(state, triples);
        advice = route;
      } else advice = C.decide(state, locks);
    }
    render();
  }
  function compact(actions) {
    return actions
      .reduce((parts, action) => {
        const last = parts.at(-1);
        if (last?.action === action) last.count++;
        else parts.push({ action, count: 1 });
        return parts;
      }, [])
      .map(({ action, count }) => {
        const names = {
          L: 'Left',
          R: 'Right',
          SD: 'Down',
          CW: 'CW',
          CCW: 'CCW',
          R180: '180°',
          HD: 'Hard drop',
          HOLD: 'Hold',
        };
        return (names[action] || action) + (count > 1 ? ' ×' + count : '');
      })
      .join(' → ');
  }
  function render() {
    ctx.clearRect(0, 0, 200, 440);
    ctx.fillStyle = '#332638';
    ctx.fillRect(0, 0, 80, 440);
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
    $('undo').disabled = !history.length;
    $('status').textContent = state.topOut
      ? 'Game over. Restart or undo to try again.'
      : !fromBags() && locks >= C.stepCount && !broken
        ? 'Drill complete: eight T-spin Triples. You can keep playing or restart.'
        : broken
          ? 'Off the checked route. Manual play is still available. Undo or restart for advice.'
          : !coachEnabled
            ? 'Advice off.'
            : advice?.kind === 'supported'
              ? advice.label +
                ' ' +
                advice.target.type +
                ': ' +
                compact(advice.actions)
              : advice?.reason || 'No checked advice.';
    $('milestone').textContent =
      `${triples} / ${C.goal} T-spin Triples · ${lines} lines cleared`;
    if (fromBags()) {
      const right = bags.right(state.board);
      $('milestone').textContent =
        triples +
        ' full T-spin Triple' +
        (triples === 1 ? '' : 's') +
        ' · Right peak ' +
        right.peak +
        ' · ' +
        right.headroom +
        ' rows of headroom';
    }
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
    if (action === 'RESET') {
      reset();
      return;
    }
    if (action === 'UNDO') {
      const saved = (fromBags() && turnStart) || history.pop();
      if (saved) {
        ({ state, cursor, lines, locks, triples, broken } = saved);
        route = null;
        turnStart = null;
      }
      refresh();
      return;
    }
    if (state.topOut) return;
    const next = R.move(state, action);
    if (next === state) return;
    if (!turnStart) turnStart = save();
    // Keep the checked destination through manual Hold and movement.
    // Seeing a fresh preview mid-move must not retarget the landing.
    if (fromBags() && !broken) {
      if (route?.kind !== 'supported' || route.actions[0] !== action) {
        broken = true;
        route = null;
      } else if (action === 'HD') route = null;
      else
        route = {
          ...route,
          actions: route.actions.slice(1),
          label: route.label.replace(/^Hold first\. /, ''),
        };
    }
    state = next;
    if (action === 'HD') {
      history.push(turnStart);
      if (history.length > 100) history.shift();
      turnStart = null;
      const e = state.lastEvent;
      if (
        !fromBags() &&
        locks < C.stepCount &&
        !C.matchesDrillLock(e, locks, state)
      )
        broken = true;
      locks++;
      lines += e.lines;
      if (e.type === 'T' && e.lines === 3 && e.spin === 'full') triples++;
    }
    refill();
    if (
      fromBags() &&
      route?.kind === 'supported' &&
      !random.validates(state, route)
    ) {
      route = null;
      broken = true;
    }
    refresh();
  }
  document
    .querySelectorAll('[data-action]')
    .forEach((b) => b.addEventListener('click', () => input(b.dataset.action)));
  $('drill').addEventListener('click', () => {
    seed = null;
    reset();
    $('b').focus();
  });
  $('bags').addEventListener('submit', (event) => {
    event.preventDefault();
    const text = $('seed').value.trim();
    if (text && (!/^[0-9]{1,10}$/.test(text) || Number(text) > 0xffffffff)) {
      $('seed-error').textContent =
        'Enter a whole number between 0 and 4294967295.';
      $('seed-error').hidden = false;
      $('seed').setAttribute('aria-invalid', 'true');
      $('seed').focus();
      return;
    }
    seed = text
      ? Number(text)
      : root.crypto.getRandomValues(new Uint32Array(1))[0];
    $('seed').value = '';
    reset();
    $('b').focus();
  });
  $('new').addEventListener('click', reset);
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
      !(fromBags()
        ? random.validates(state, advice)
        : C.matchesDrillLock(replay.events[0], locks, replay.state))
    )
      return;
    for (const action of actions) input(action);
  });
  $('controls').textContent =
    Object.entries(keys)
      .map(([key, action]) => `${key}: ${action.toLowerCase()}`)
      .join(' · ') + ' · Set bindings in Game Settings.';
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
      seed,
      advice: advice && JSON.parse(JSON.stringify(advice)),
    }),
  });
  reset();
})(globalThis);
