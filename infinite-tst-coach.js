/* ZZ-84: a checked empty-board curriculum, not a free-play solver. */
(function (root, factory) {
  const api = factory(
    typeof module === 'object' ? require('./st-rules.js') : root.STRules,
  );
  if (typeof module === 'object') module.exports = api;
  else root.InfiniteTstCoach = api;
})(globalThis, function (R) {
  'use strict';
  // Native poses for the first 76 locks of the Nilgiri306 Sprint reference.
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
    ['L', -1, 36, 1],
    ['I', -2, 33, 1],
    ['O', 3, 32, 0],
    ['J', 8, 31, 3],
    ['Z', -1, 29, 1],
    ['L', 2, 32, 3],
    ['S', 5, 32, 1],
    ['J', 7, 30, 3],
    ['I', 4, 31, 0],
    ['T', 6, 28, 1],
    ['S', 6, 26, 1],
    ['O', 3, 29, 0],
    ['J', -1, 27, 1],
    ['L', 5, 28, 3],
    ['I', 7, 28, 1],
    ['T', 0, 32, 1],
    ['Z', 5, 27, 1],
    ['L', 4, 29, 2],
    ['S', 5, 26, 0],
    ['T', 0, 35, 1],
    ['I', 1, 35, 1],
    ['J', 8, 30, 3],
    ['O', 3, 31, 0],
    ['Z', 3, 28, 1],
    ['L', 2, 31, 3],
    ['T', 1, 33, 3],
    ['S', 1, 31, 1],
    ['Z', 5, 30, 0],
    ['I', 2, 29, 1],
    ['J', 7, 32, 1],
    ['O', 7, 30, 0],
    ['O', 4, 28, 0],
    ['Z', 6, 28, 1],
    ['S', 5, 26, 1],
    ['J', 4, 25, 3],
    ['I', 7, 27, 1],
    ['T', 1, 36, 3],
  ];
  const tripleNames = {
    21: 'Clear Triple 1: spin beneath the first overhang.',
    23: 'Clear Triple 2 on the same side of the tower.',
    35: 'Clear Triple 3 in the opposite-facing tower.',
    39: 'Clear Triple 4 to complete the first cycle.',
    55: 'Clear Triple 5 beneath the rebuilt first overhang.',
    59: 'Clear Triple 6 to finish the first tower of cycle two.',
    65: 'Clear Triple 7 in the opposite-facing tower.',
    76: 'Clear Triple 8 to finish the drill.',
  };
  const holdAt = new Set([40, 47, 55, 63, 70]);
  const steps = poses.map(([type, x, y, rotation], i) => {
    const label = tripleNames[i + 1];
    return {
      target: { type, x, y, rotation },
      lines: label ? 3 : 0,
      useHold: holdAt.has(i + 1),
      label:
        label ||
        (i < 20
          ? 'Build the first tower and fill its supporting rows.'
          : i < 39
            ? 'Complete the first cycle of alternating towers.'
            : i < 59
              ? 'Rebuild and fill the next tower.'
              : 'Complete the opposite-facing tower.'),
    };
  });
  const goal = Object.keys(tripleNames).length;
  const stepCount = steps.length;
  // Valid seven-bag draw order. Hold moves disambiguate the video placement
  // order. The first 39 locks are unchanged; the old filler preview is replaced.
  const stream = Object.freeze(
    [
      'ILZOSJT',
      'IJZTLSO',
      'LOJISZT',
      'ZTOILSJ',
      'IJZOSLT',
      'SOZTJLI',
      'OJZLSTI',
      'TSOJLIZ',
      'ZLSTIJO',
      'OLTSZIJ',
      'LOZSJIT',
      'IJLOSTZ',
    ]
      .join('')
      .split(''),
  );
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
  const sameInventory = (actual, expected) =>
    actual.active?.type === expected.active?.type &&
    actual.hold === expected.hold &&
    actual.streamCursor === expected.streamCursor &&
    actual.queue.every((p, i) => p === expected.queue[i]);
  let checkpoints;
  function checkpointsForDrill() {
    if (checkpoints) return checkpoints;
    let state = R.createState({
      active: stream[0],
      queue: stream.slice(1),
    });
    const verified = steps.map((step, i) => {
      const before = state;
      const entry = step.useHold ? R.move(before, 'HOLD') : before;
      const p = targetPath(entry, step);
      const path = p && (step.useHold ? ['HOLD', ...p.witness] : p.witness);
      const replay = path && R.replay(before, path);
      if (
        !replay?.valid ||
        replay.events.length !== 1 ||
        !pins(replay.events[0], step)
      )
        throw new Error('Unreachable curriculum step ' + (i + 1));
      state = replay.state;
      return { before, entry, after: state };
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
        'The eight-Triple drill is complete. Restart it to practise again.',
      );
    const checkpoint = checkpointsForDrill()[index];
    const state = R.createState(input);
    const needsHold = step.useHold && sameInventory(state, checkpoint.before);
    const entry = needsHold ? R.move(state, 'HOLD') : state;
    if (
      occupancy(state.board) !== occupancy(checkpoint.before.board) ||
      !sameInventory(entry, checkpoint.entry)
    )
      return stop(
        'This position is outside the checked route. Undo or restart for more advice.',
      );
    // Hold is an explicit instruction, never an implicit change of the board.
    const p = targetPath({ ...entry, queue: [] }, step);
    const actions = p && (needsHold ? ['HOLD', ...p.witness] : p.witness);
    const replay = actions && R.replay(state, actions);
    if (
      !replay?.valid ||
      replay.events.length !== 1 ||
      !pins(replay.events[0], step) ||
      !sameInventory(replay.state, checkpoint.after)
    )
      return stop(
        'No checked path from this piece position. Undo or restart for more advice.',
      );
    return {
      kind: 'supported',
      target: p.target,
      actions,
      label: (needsHold ? 'Hold first. ' : '') + step.label,
      lines: step.lines,
    };
  }
  const matchesDrillLock = (event, index, state) =>
    Boolean(
      event &&
      steps[index] &&
      pins(event, steps[index]) &&
      (!state || sameInventory(state, checkpointsForDrill()[index].after)),
    );
  return Object.freeze({
    decide,
    newDrill,
    stream,
    stepCount,
    goal,
    matchesDrillLock,
  });
});
