/* The game host alone owns the draw stream. A coach sees the six previews. */
(function (root) {
  'use strict';
  const common = typeof module === 'object',
    L = common ? require('./lab-player.js') : root.LabPlayer;
  const R = common ? require('./st-rules.js') : root.STRules;
  const C = common ? require('./infinite-tst-random.js') : root.TstRandom;
  function generator(seed) {
    if (!Number.isInteger(seed) || seed < 0 || seed > 0xffffffff)
      throw Error('Expected a 32-bit unsigned seed');
    let value = seed,
      bag = [];
    const random = () => {
      value = (Math.imul(value, 1664525) + 1013904223) >>> 0;
      return value / 4294967296;
    };
    return () => {
      if (!bag.length) bag = L.bag(random);
      return bag.shift();
    };
  }
  function initial(draw) {
    const state = R.createState({
      rules: R.PROFILE.id,
      active: draw(),
      streamCursor: 1,
    });
    while (state.queue.length < 6) state.queue.push(draw());
    return state;
  }
  function right(board) {
    const heights = [],
      cols = [4, 5, 6, 7, 8, 9];
    let cells = 0;
    for (const x of cols) {
      const row = board.findIndex((r) => r[x] !== '.');
      heights.push(row < 0 ? 0 : board.length - row);
      for (const r of board) if (r[x] !== '.') cells++;
    }
    const peak = Math.max(...heights),
      sum = heights.reduce((n, y) => n + y, 0);
    return {
      heights,
      peak,
      headroom: 20 - peak,
      mean: sum / 6,
      cells,
      holes: sum - cells,
    };
  }
  function lock(state, advice, draw) {
    if (!C.validates(state, advice)) throw Error('Advice failed native replay');
    const replay = R.replay(state, advice.actions),
      e = replay.events[0],
      after = replay.state;
    const placed = state.board.slice();
    for (const [x, y] of e.cells)
      placed[y] = placed[y].slice(0, x) + e.type + placed[y].slice(x + 1);
    const pre = right(placed),
      post = right(after.board);
    if (pre.cells - 6 * e.lines !== post.cells)
      throw Error('Unexpected right-side mass');
    const reveals = [];
    while (after.queue.length < 6) {
      const t = draw();
      after.queue.push(t);
      reveals.push(t);
    }
    return { after, event: e, pre, post, reveals };
  }
  const api = Object.freeze({ generator, initial, right, lock });
  if (common) module.exports = api;
  else root.TstSimulation = api;
})(globalThis);
