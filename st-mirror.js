/* ST's policy, checkpoints and obligation identities always use the same
 * coordinates. Convert at the physical control, display and tape boundaries. */
(function (root, factory) {
  const api =
    typeof module === 'object' && module.exports
      ? factory(require('./st-rules'), require('./st-bag'))
      : factory(root.STRules, root.STBag);
  if (typeof module === 'object' && module.exports) module.exports = api;
  else root.STMirror = api;
})(typeof globalThis !== 'undefined' ? globalThis : this, function (R, B) {
  'use strict';
  const pieces = { J: 'L', L: 'J', S: 'Z', Z: 'S' },
    inputs = { L: 'R', R: 'L', CW: 'CCW', CCW: 'CW' };
  const piece = (type) => pieces[type] ?? type;
  const action = (input) => inputs[input] ?? input;
  const board = (rows) =>
    rows.map((row) => [...row].reverse().map(piece).join(''));
  const rotation = R.reflectRotation;
  function pose(a) {
    if (!a) return a;
    const result = {
      ...a,
      type: piece(a.type),
      x: R.reflectX(a.type, a.x),
      rotation: rotation(a.rotation),
    };
    // The kick index identifies the trial in the real physical table.
    if (a.lastRotation)
      result.lastRotation = {
        ...a.lastRotation,
        from: rotation(a.lastRotation.from),
        to: rotation(a.lastRotation.to),
      };
    return result;
  }
  function event(e) {
    if (!e) return e;
    const target = pose(e.target);
    return {
      ...e,
      type: piece(e.type),
      target,
      cells: e.cells
        .map(([x, y]) => [9 - x, y])
        .sort(([x, y], [u, v]) => y - v || x - u),
    };
  }
  const mask = (m) => B.mapMask(m, piece);
  const bag = (k) => ({
    ...k,
    remaining: k.remaining.map(mask).sort((a, b) => a - b),
  });
  function position(s) {
    return {
      ...s,
      board: board(s.board),
      active: pose(s.active),
      hold: piece(s.hold),
      queue: s.queue.map(piece),
      ...(s.bag ? { bag: bag(s.bag) } : {}),
      ...(s.lastEvent ? { lastEvent: event(s.lastEvent) } : {}),
    };
  }
  function inventory(h) {
    if (h.status !== 'available') return h;
    const item = (p) => (p ? { ...p, type: piece(p.type) } : p);
    return {
      ...h,
      active: item(h.active),
      hold: item(h.hold),
      queue: h.queue.map(item),
      frontier: h.frontier
        ? { ...h.frontier, seenMask: mask(h.frontier.seenMask) }
        : null,
      knowledge: h.knowledge ? bag(h.knowledge) : null,
    };
  }
  // Play the actual user's input in physical space, independent of the
  // planner's search frame. Preserve identity on blocked input.
  function play(s, input) {
    return R.withCoordinates(false, () => {
      const before = position(s),
        after = R.move(before, input);
      return before === after ? s : position(after);
    });
  }
  const same = (a, b) => JSON.stringify(a) === JSON.stringify(b);
  // The controller also checks the whole visible proof against native moves.
  // Never guess an unrevealed bag member, nor accept a different kick/clear.
  function verified(s, advice) {
    if (
      !advice?.continuation?.length ||
      !same(advice.target, advice.continuation[0].target) ||
      !same(advice.witness, advice.continuation[0].witness)
    )
      return false;
    return R.withCoordinates(false, () => {
      let physical = position(s);
      const forced = physical.bag && B.forcedNext(physical.bag);
      if (forced) physical.queue.push(forced);
      for (const step of advice.continuation) {
        if (
          !Array.isArray(step.witness) ||
          step.witness.at(-1) !== 'HD' ||
          !step.event ||
          !same(step.target, step.event.target)
        )
          return false;
        const holds = step.witness.filter((a) => a === 'HOLD').length;
        if (
          (step.hold !== undefined && step.hold !== holds > 0) ||
          (step.holdCount !== undefined && step.holdCount !== holds)
        )
          return false;
        const proof = R.replay(physical, step.witness.map(action));
        if (
          !proof.valid ||
          proof.events.length !== 1 ||
          proof.state.topOut ||
          !same(event(proof.events[0]), step.event) ||
          (step.board && !same(board(proof.state.board), step.board))
        )
          return false;
        physical = proof.state;
      }
      return true;
    });
  }
  // Translate player-facing prose only. Evidence keys, source titles and
  // identifiers remain in the canonical strategy vocabulary.
  const sides = {
    Left: 'Right',
    Right: 'Left',
    left: 'right',
    right: 'left',
    CW: 'CCW',
    CCW: 'CW',
  };
  function message(text) {
    return text
      ?.replace(
        /\b(Left|Right|left|right|CW|CCW|SL|ZJ|SJ|ZL|[JLSZ])\b/g,
        (word) => sides[word] || [...word].map(piece).join(''),
      )
      .replace(
        /\b(columns?\s+|c)(10|[1-9])(?:([–-])(10|[1-9]))?\b/gi,
        (_, prefix, a, sep, b) =>
          prefix + (b ? 11 - b + sep + (11 - a) : 11 - a),
      );
  }
  function advice(value) {
    if (!value) return value;
    const step = (s) => ({
      ...s,
      ...(s.target ? { target: pose(s.target) } : {}),
      ...(s.witness ? { witness: s.witness.map(action) } : {}),
      ...(s.event ? { event: event(s.event) } : {}),
      ...(s.board ? { board: board(s.board) } : {}),
    });
    return {
      ...step(value),
      reason: message(value.reason),
      ...(value.continuation
        ? { continuation: value.continuation.map(step) }
        : {}),
      evidenceCoordinates: 'canonical-st',
    };
  }
  return Object.freeze({
    piece,
    action,
    board,
    pose,
    event,
    position,
    inventory,
    play,
    verified,
    message,
    advice,
  });
});
