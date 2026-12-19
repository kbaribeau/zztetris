/* ZZ-84: a checked empty-board curriculum, not a free-play solver. */
(function (root, factory) {
  const api = factory(
    typeof module === 'object' ? require('./st-rules.js') : root.STRules,
  );
  if (typeof module === 'object') module.exports = api;
  else root.InfiniteTstCoach = api;
})(globalThis, function (R) {
  'use strict';
  // Native poses for the first 39 locks of the Nilgiri306 Sprint reference.
  const poses = [
    ['I', 6, 38, 0],
    ['L', -1, 36, 1],
    ['Z', 2, 37, 0],
    ['O', 5, 36, 0],
    ['S', 1, 34, 1],
    ['J', 8, 35, 3],
    ['T', 4, 36, 3],
    ['I', -2, 33, 1],
    ['J', 7, 34, 1],
    ['Z', 3, 34, 1],
    ['T', 3, 32, 1],
    ['L', 2, 32, 3],
    ['S', 3, 30, 1],
    ['O', 5, 34, 0],
    ['L', 7, 32, 0],
    ['O', 6, 31, 0],
    ['J', 7, 29, 2],
    ['I', 4, 31, 1],
    ['S', 3, 28, 1],
    ['Z', -1, 29, 1],
    ['T', 0, 32, 1],
    ['Z', 5, 31, 0],
    ['T', 0, 35, 1],
    ['O', 7, 34, 0],
    ['I', 1, 35, 1],
    ['L', 7, 32, 2],
    ['S', 5, 32, 0],
    ['J', 8, 30, 3],
    ['I', 2, 31, 1],
    ['J', -1, 33, 1],
    ['Z', 4, 30, 1],
    ['O', 6, 30, 0],
    ['S', 3, 28, 1],
    ['L', 2, 31, 3],
    ['T', 1, 33, 3],
    ['S', 1, 31, 1],
    ['O', 7, 31, 0],
    ['Z', 5, 31, 0],
    ['T', 1, 36, 3],
  ];
  const tripleNames = {
    21: 'Clear Triple 1: spin beneath the first overhang.',
    23: 'Clear Triple 2 on the same side of the tower.',
    35: 'Clear Triple 3 in the opposite-facing tower.',
    39: 'Clear Triple 4 to finish the drill.',
  };
  const steps = poses.map(([type, x, y, rotation], i) => {
    const label = tripleNames[i + 1];
    return {
      target: { type, x, y, rotation },
      lines: label ? 3 : 0,
      label:
        label ||
        (i < 20
          ? 'Build the first tower and fill its supporting rows.'
          : i < 23
            ? 'Fill the remaining row gaps for the second Triple.'
            : i < 35
              ? 'Build the opposite-facing tower and fill its rows.'
              : 'Fill the remaining row gaps for the fourth Triple.'),
    };
  });
  const goal = Object.keys(tripleNames).length;
  const stepCount = steps.length;
  // Complete bag six and keep one whole bag for the final live preview.
  const stream = Object.freeze([
    ...steps.map(({ target }) => target.type),
    'I',
    'J',
    'L',
    'I',
    'O',
    'T',
    'L',
    'J',
    'S',
    'Z',
  ]);
  const matches = (a, b) =>
    ['type', 'x', 'y', 'rotation'].every((k) => a?.[k] === b?.[k]);
  function targetPath(state, step) {
    return R.targetedPlacements(
      state,
      [{ ...step.target, spin: step.lines ? 'full' : 'none' }],
      {
        allowHold: false,
        maxNodes: 9000,
      },
    ).placements.find((p) => pins(p.event, step));
  }
  const pins = (event, step) =>
    !event.topOut &&
    matches(event.target, step.target) &&
    event.lines === step.lines &&
    event.spin === (step.lines ? 'full' : 'none');
  const occupancy = (b) => b.join('').replace(/[^.]/g, '#');
  function newDrill() {
    return R.createState({
      active: stream[0],
      queue: stream.slice(1, 7),
    });
  }
  let checkpoints;
  function checkpointsForDrill() {
    if (checkpoints) return checkpoints;
    let state = R.createState({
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
        'The four-Triple drill is complete. Restart it to practise again.',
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
        'This position is outside the checked route. Undo or restart for more advice.',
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
  return Object.freeze({
    decide,
    newDrill,
    stream,
    stepCount,
    goal,
    matchesDrillLock,
  });
});
