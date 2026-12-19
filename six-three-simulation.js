/* Shared native execution boundary for the 6–3 browser and CLI simulators. */
(function (root) {
  'use strict';
  const node = typeof module === 'object';
  const R = node ? require('./st-rules.js') : root.STRules;
  const C = node ? require('./six-three-coach.js') : root.SixThreeCoach;
  const L = node ? require('./lab-player.js') : root.LabPlayer;
  function generator(seed) {
    if (!Number.isSafeInteger(seed) || seed < 0 || seed > 0xffffffff)
      throw Error('Seed must be an integer from 0 to 4294967295');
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
  // No new draw is available to the coach or proof. Only after a checked lock
  // may the execution host reveal replacements for consumed public pieces.
  function lock(state, advice, draw) {
    if (!C.check(state, advice).valid)
      return { valid: false, reason: 'validation-rejected' };
    const replay = R.replay(state, advice.path[0]);
    if (!replay.valid || replay.events.length !== 1)
      return { valid: false, reason: 'invalid-lock' };
    const event = replay.events[0];
    if (event.topOut) return { valid: false, reason: 'topout' };
    if (
      !C.validLayout(replay.state) ||
      (event.lines && !C.eligibleClear(event))
    )
      return { valid: false, reason: 'disallowed-lock' };
    const reveals = [];
    while (replay.state.queue.length < 6) {
      const piece = draw();
      replay.state.queue.push(piece);
      reveals.push(piece);
    }
    return { valid: true, state: replay.state, event, reveals };
  }
  const api = { generator, initial, lock };
  if (node) module.exports = api;
  else root.SixThreeSimulation = api;
})(typeof globalThis !== 'undefined' ? globalThis : this);
