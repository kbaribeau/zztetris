/* ZZ-84: a checked prepared-position curriculum, not a free-play solver. */
(function (root, factory) {
  const api = factory(
    typeof module === 'object' ? require('./st-rules.js') : root.STRules,
  );
  if (typeof module === 'object') module.exports = api;
  else root.InfiniteTstCoach = api;
})(globalThis, function (R) {
  'use strict';
  const bottom = [
    'LL.#',
    'J.JJ',
    'JJ.J',
    'Z..J',
    'ZZ.I',
    'JZ.I',
    'J..I',
    'JJ.I',
    '...S',
    '..SS',
    '..S.',
  ];
  const board = Array.from(
    { length: 40 },
    (_, y) => (bottom[39 - y] || '....') + (y >= 22 ? '######' : '......'),
  );
  const t = (x, y, rotation, label) => ({
    target: { type: 'T', x, y, rotation },
    lines: 3,
    label,
  });
  const build = (type, x, y, rotation, label) => ({
    target: { type, x, y, rotation },
    lines: 0,
    label,
  });
  const circuit = [
    t(1, 31, 3, 'Clear the upper Triple beneath the S overhang.'),
    t(1, 34, 3, 'Clear the lower Triple to expose the opposite-facing setup.'),
    build(
      'I',
      -1,
      34,
      3,
      'Raise the outside wall for the opposite-facing tower.',
    ),
    build('L', 2, 32, 3, 'Build the inner wall across the next two T slots.'),
    build(
      'J',
      -1,
      30,
      1,
      'Cap the second tower while keeping both T-spin paths open.',
    ),
    t(0, 32, 1, 'Clear the upper Triple in the opposite-facing tower.'),
    t(0, 35, 1, 'Clear the lower Triple and leave the base for the next loop.'),
  ];
  const refill = Array.from({ length: 6 }, (_, level) =>
    [3, 5, 7].map((x) =>
      build(
        'O',
        x,
        31 - 2 * level,
        0,
        'Fill the six-column side for the next loop without covering the tower.',
      ),
    ),
  ).flat();
  const restore = [
    build('J', 2, 35, 3, 'Rebuild the right wall of the first tower.'),
    build('Z', 0, 33, 3, 'Form the lower ledge for the first tower.'),
    build('I', 2, 32, 3, 'Raise the inside wall for the first tower.'),
    build('J', -1, 31, 1, 'Build the upper ledge.'),
    build('S', 2, 28, 3, 'Restore the S overhang that starts the loop.'),
  ];
  const steps = [...circuit, ...refill, ...restore, ...circuit];
  const stream = Object.freeze(steps.map(({ target }) => target.type));
  const matches = (a, b) =>
    ['type', 'x', 'y', 'rotation'].every((k) => a?.[k] === b?.[k]);
  function targetPath(state, step) {
    return R.targetedPlacements(state, [step.target], {
      maxNodes: 9000,
    }).placements.find((p) => pins(p.event, step));
  }
  const pins = (event, step) =>
    !event.topOut &&
    matches(event.target, step.target) &&
    event.lines === step.lines &&
    event.spin === (step.lines ? 'full' : 'none');
  const occupancy = (b) => b.join('').replace(/[^.]/g, '#');
  function newDrill() {
    return R.createState({
      board,
      active: stream[0],
      queue: stream.slice(1, 7),
    });
  }
  let checkpoints;
  function checkpointsForDrill() {
    if (checkpoints) return checkpoints;
    let state = R.createState({
      board,
      active: stream[0],
      queue: stream.slice(1),
    });
    const verified = steps.map((step, i) => {
      const before = occupancy(state.board);
      const p = targetPath(state, step);
      const replay = p && R.replay(state, p.witness);
      if (
        !replay?.valid ||
        replay.events.length !== 1 ||
        !pins(replay.events[0], step)
      )
        throw new Error('Unreachable curriculum step ' + (i + 1));
      state = replay.state;
      return before;
    });
    checkpoints = verified;
    return checkpoints;
  }
  function decide(input, index) {
    const stop = (reason) => ({ kind: 'abstain', reason });
    if (
      R.validate(input).length ||
      input.rules !== R.PROFILE.id ||
      input.topOut
    )
      return stop('This position is unavailable.');
    const step = steps[index];
    if (!step)
      return stop(
        'The prepared drill is complete. Restart it to practise again.',
      );
    if (
      input.active?.type !== stream[index] ||
      input.hold ||
      input.queue.some((type, offset) => {
        const expected = stream[index + offset + 1];
        return expected && expected !== type;
      }) ||
      occupancy(input.board) !== checkpointsForDrill()[index]
    )
      return stop(
        'This position is outside the prepared route. Undo or restart for more advice.',
      );
    const state = R.createState(input);
    // Never search through Hold: advice must start with the currently visible piece.
    const p = targetPath({ ...state, queue: [] }, step);
    const replay = p && R.replay(state, p.witness);
    if (
      !replay?.valid ||
      replay.events.length !== 1 ||
      !pins(replay.events[0], step)
    )
      return stop(
        'No checked path from this piece position. Undo or restart for more advice.',
      );
    return {
      kind: 'supported',
      target: p.target,
      actions: p.witness,
      label: step.label,
      lines: step.lines,
    };
  }
  const matchesDrillLock = (event, index) =>
    Boolean(event && steps[index] && pins(event, steps[index]));
  return Object.freeze({ decide, newDrill, stream, matchesDrillLock });
});
