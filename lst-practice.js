/* LST practice host. The coach never receives a seed or a draw function. */
(function (root) {
  'use strict';
  const common = typeof module === 'object',
    R = common ? require('./st-rules.js') : root.STRules,
    L = common ? require('./lab-player.js') : root.LabPlayer,
    C = common ? require('./lst-coach.js') : root.LstCoach;
  // Public flat-top TKI example order from FOUR, https://www.four.lol/openers/tki/
  // The example's continuation uses seed zero. The same public coach handles both modes.
  const example = 'ZIOLTSJ' + 'JTIOLSZ' + 'SILTJOZ';
  function generator(seed, demo = false) {
    if (!Number.isInteger(seed) || seed < 0 || seed > 0xffffffff)
      throw Error('Expected a 32-bit unsigned seed');
    let v = demo ? 0 : seed,
      bag = demo ? [...example] : [];
    const next = () => {
      v = (Math.imul(v, 1664525) + 1013904223) >>> 0;
      return v / 4294967296;
    };
    return () => {
      if (!bag.length) bag = L.bag(next);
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
      doubles: 0,
      tLocks: 0,
      quads: 0,
      otherClears: 0,
      otherLines: 0,
      wastedAt: null,
    };
  }
  function count(before, e) {
    const next = {
      ...before,
      locks: before.locks + 1,
      lines: before.lines + e.lines,
    };
    if (e.type === 'T') {
      next.tLocks++;
      if (C.full(e)) next.doubles++;
      else next.wastedAt ??= next.locks;
    } else if (e.type === 'I' && e.lines === 4) next.quads++;
    else if (e.lines) {
      next.otherClears++;
      next.otherLines += e.lines;
    }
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
        score = count(score, state.lastEvent);
      }
      // The host supplies the next piece only after a real swap or lock.
      while (state.queue.length < 6) state.queue.push(draw());
      return true;
    }
    function play(advice) {
      if (score.wastedAt || !C.validates(state, advice, score)) return false;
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
  else root.LstPractice = api;
})(globalThis);
