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
  const canvas = document.querySelector('canvas'),
    ctx = canvas.getContext('2d');
  let state,
    bag = [],
    lines = 0;
  function drawPiece() {
    if (!bag.length) {
      bag = [...'IJLOSTZ'];
      for (let i = bag.length - 1; i > 0; i--) {
        const j = Math.floor(Math.random() * (i + 1));
        [bag[i], bag[j]] = [bag[j], bag[i]];
      }
    }
    return bag.pop();
  }
  function refill() {
    while (state.queue.length < 7) state.queue.push(drawPiece());
  }
  function reset() {
    bag = [];
    lines = 0;
    state = R.createState({ rules: R.LEGACY_PROFILE.id, active: drawPiece() });
    refill();
    render();
  }
  const colors = {
    I: '#56d9ed',
    O: '#ffda60',
    T: '#c89afa',
    S: '#8cdc83',
    Z: '#fa8c8c',
    J: '#88aafa',
    L: '#ffb873',
  };
  function cell(x, y, color) {
    if (y < 20) return;
    ctx.fillStyle = color;
    ctx.fillRect(x * 26 + 1, (y - 20) * 26 + 1, 24, 24);
  }
  function render() {
    ctx.fillStyle = '#101522';
    ctx.fillRect(0, 0, 260, 520);
    ctx.fillStyle = '#263949';
    ctx.fillRect(156, 0, 26, 520);
    state.board.forEach((row, y) =>
      [...row].forEach((t, x) => {
        if (t !== '.') cell(x, y, colors[t] || '#aaa');
      }),
    );
    if (state.active && !state.topOut) {
      let ghost = state;
      while (true) {
        const next = R.move(ghost, 'SD');
        if (next === ghost) break;
        ghost = next;
      }
      R.cells(ghost.active).forEach(([x, y]) => cell(x, y, '#485567'));
      R.cells(state.active).forEach(([x, y]) =>
        cell(x, y, colors[state.active.type]),
      );
    }
    document.querySelector('#supply').textContent =
      `Hold: ${state.hold || 'empty'} · Next: ${state.queue.slice(0, 6).join(' ')}`;
    document.querySelector('#lines').textContent =
      `Manual lines: ${lines} (not milestone credit)`;
    document.querySelector('#status').textContent = state.topOut
      ? 'Game over. Start a new run.'
      : validLayout(state)
        ? 'Column 7 open · General coach not built yet. Manual practice is ready.'
        : 'Coaching paused: column 7 contains settled blocks. Manual play remains enabled. No repair advice.';
    document
      .querySelectorAll('[data-action]')
      .forEach((b) => (b.disabled = state.topOut));
    // A future ordinary coach may be called only through this layout gate.
    recommendation(state, null);
  }
  function input(action) {
    if (state.topOut) return;
    const next = R.move(state, action);
    if (next === state) return;
    state = next;
    if (state.lastEvent) lines += state.lastEvent.lines;
    refill();
    render();
  }
  document
    .querySelectorAll('[data-action]')
    .forEach((b) => b.addEventListener('click', () => input(b.dataset.action)));
  document.querySelector('#new').addEventListener('click', reset);
  const keys = {
    ArrowLeft: 'L',
    ArrowRight: 'R',
    ArrowDown: 'SD',
    ArrowUp: 'CW',
    KeyX: 'CW',
    KeyZ: 'CCW',
    Space: 'HD',
    ShiftLeft: 'HOLD',
    KeyC: 'HOLD',
  };
  document.addEventListener('keydown', (e) => {
    if (e.target.closest('button,a,input,select,textarea')) return;
    if (keys[e.code]) {
      e.preventDefault();
      if (!e.repeat || ['L', 'R', 'SD'].includes(keys[e.code]))
        input(keys[e.code]);
    }
  });
  root.ctrlsPopup = () =>
    window.open('controls.html', 'popup', 'width=1200,height=800');
  reset();
})(typeof globalThis !== 'undefined' ? globalThis : this);
