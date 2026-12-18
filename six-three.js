/* Separate practice policy; shared movement/lock engine has no 6–3 advice. */
(function (root) {
  'use strict';
  const R =
    typeof module === 'object' ? require('./st-rules.js') : root.STRules;
  const validLayout = (state) => state.board.every((row) => row[6] === '.');
  function recommendation(state, coach) {
    if (!validLayout(state) || state.topOut || !coach) return null;
    return coach(state);
  }
  const api = { validLayout, recommendation };
  if (typeof module === 'object') {
    module.exports = api;
    return;
  }
  root.SixThree = api;
  const $ = (id) => document.getElementById(id);
  const canvas = $('b'),
    ctx = canvas.getContext('2d');
  const { keys, das, arr, sdr } = LabPlayer.settings(localStorage);
  root.DAS = das;
  let state,
    future = [],
    cursor = 0,
    lines = 0,
    locks = 0,
    history = [],
    turnStart;
  const repeating = new Map();
  function drawPiece() {
    if (cursor >= future.length) future.push(...LabPlayer.bag());
    return future[cursor++];
  }
  function refill() {
    while (state.queue.length < 6) state.queue.push(drawPiece());
  }
  function reset() {
    stopRepeating();
    future = [];
    cursor = 0;
    lines = 0;
    locks = 0;
    history = [];
    turnStart = null;
    state = R.createState({
      rules: R.PROFILE.id,
      active: drawPiece(),
      streamCursor: 1,
    });
    refill();
    render();
  }
  function render() {
    ctx.clearRect(0, 0, 200, 440);
    // Only the 6–3 well is marked; ST strategy regions are not inherited.
    ctx.fillStyle = '#242b25';
    ctx.fillRect(120, 0, 20, 440);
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
      ? 'Game over. Start a new run.'
      : validLayout(state)
        ? 'Column 7 open · General coach not built yet. Manual practice is ready.'
        : 'Coaching paused: column 7 contains settled blocks. Manual play remains enabled. No repair advice.';
    document
      .querySelectorAll('[data-action]')
      .forEach((b) => (b.disabled = state.topOut));
    recommendation(state, null);
  }
  function input(action) {
    if (action === 'RESET') {
      reset();
      return;
    }
    if (action === 'UNDO') {
      const saved = history.pop();
      if (saved) {
        ({ state, cursor, lines, locks } = saved);
        turnStart = null;
        render();
      }
      return;
    }
    if (state.topOut) return;
    const next = R.move(state, action);
    if (next === state) return;
    if (!turnStart)
      turnStart = {
        state: JSON.parse(JSON.stringify(state)),
        cursor,
        lines,
        locks,
      };
    state = next;
    if (action === 'HD') {
      history.push(turnStart);
      if (history.length > 100) history.shift();
      turnStart = null;
      lines += state.lastEvent?.lines || 0;
      locks++;
    }
    refill();
    render();
  }
  document
    .querySelectorAll('[data-action]')
    .forEach((b) => b.addEventListener('click', () => input(b.dataset.action)));
  $('new').addEventListener('click', reset);
  $('undo').addEventListener('click', () => input('UNDO'));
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
  api.snapshot = () => JSON.parse(JSON.stringify(state));
  reset();
})(typeof globalThis !== 'undefined' ? globalThis : this);
