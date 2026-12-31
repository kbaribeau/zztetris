/* Perfect Clear practice host. The coach never receives a seed or a draw function. */
(function (root) {
  'use strict';
  const common = typeof module === 'object',
    R = common ? require('./st-rules.js') : root.STRules,
    L = common ? require('./lab-player.js') : root.LabPlayer,
    C = common ? require('./pc-coach.js') : root.PCCoach;
  function generator(seed) {
    if (!Number.isInteger(seed) || seed < 0 || seed > 0xffffffff)
      throw Error('Expected unsigned seed');
    let v = seed,
      bag = [];
    return () => {
      if (!bag.length)
        bag = L.bag(() => {
          v = (Math.imul(v, 1664525) + 1013904223) >>> 0;
          return v / 4294967296;
        });
      return bag.shift();
    };
  }
  function initial(draw) {
    return R.createState({
      active: draw(),
      streamCursor: 1,
      queue: Array.from({ length: 6 }, () => draw()),
    });
  }
  function zero() {
    return {
      locks: 0,
      lines: 0,
      pcs: 0,
      cycleLocks: 0,
      cycleLines: 0,
      failed: false,
    };
  }
  function count(before, e, state) {
    const next = {
      ...before,
      locks: before.locks + 1,
      lines: before.lines + e.lines,
      cycleLocks: before.cycleLocks + 1,
      cycleLines: before.cycleLines + e.lines,
    };
    if (
      !next.failed &&
      next.cycleLocks === 10 &&
      next.cycleLines === 4 &&
      C.empty(state.board)
    ) {
      next.pcs++;
      next.cycleLocks = 0;
      next.cycleLines = 0;
    } else if (
      next.cycleLocks >= 10 ||
      next.cycleLines >= 4 ||
      (next.cycleLines > 0 && C.empty(state.board))
    )
      next.failed = true;
    return next;
  }
  function session(seed, demo = false) {
    const future = [],
      history = [];
    let supply = generator(seed, demo),
      cursor = 0;
    function draw() {
      if (cursor === future.length) {
        if (supply) future.push(supply());
        else future.push(...L.bag());
      }
      return future[cursor++];
    }
    let state, score, partial;
    function restart({ shuffleTail = false } = {}) {
      // A seeded replay rewinds by default. Only live practice replaces the
      // tail, including any partially consumed bag in the old generator.
      if (shuffleTail && !demo) {
        future.length = 7;
        supply = null;
      }
      cursor = 0;
      state = initial(draw);
      score = zero();
      history.length = 0;
      partial = null;
    }
    restart();
    function undo() {
      const saved = partial || history.pop();
      if (!saved) return false;
      ({ state, score, cursor } = saved);
      partial = null;
      return true;
    }
    function commit(next) {
      if (next === state) return false;
      partial ??= { state, score, cursor };
      state = next;
      if (state.lastEvent) {
        history.push(partial);
        if (history.length > 500) history.shift();
        partial = null;
        score = count(score, state.lastEvent, state);
      }
      // The host supplies the next piece only after a real swap or lock.
      while (state.queue.length < 6) state.queue.push(draw());
      return true;
    }
    function play(advice) {
      if (score.failed || !C.validates(state, advice, score)) return false;
      return commit(R.replay(state, advice.actions).state);
    }
    return {
      get state() {
        return state;
      },
      get score() {
        return score;
      },
      get canUndo() {
        return !!partial || history.length > 0;
      },
      get seen() {
        return cursor;
      },
      demo,
      seed,
      undo,
      restart,
      play,
      input: (action) => commit(R.move(state, action)),
    };
  }
  const api = Object.freeze({ generator, initial, session, zero, count });
  if (common) module.exports = api;
  else root.PCPractice = api;
})(globalThis);
