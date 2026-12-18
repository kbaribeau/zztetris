/* One experimental 6–3 policy. No ST coach, region policy or hidden supply. */
(function (root, factory) {
  const api = factory(
    typeof module === 'object' ? require('./st-rules.js') : root.STRules,
  );
  if (typeof module === 'object') module.exports = api;
  else root.SixThreeCoach = api;
})(typeof globalThis !== 'undefined' ? globalThis : this, function (R) {
  'use strict';
  const DEFAULTS = Object.freeze({ maxNodes: 12000, rootNodes: 4000, beam: 6 });
  const validLayout = (s) => s.board.every((row) => row[6] === '.');
  function eligibleClear(e) {
    if (
      !e ||
      e.topOut ||
      e.lines !== 4 ||
      e.type !== 'I' ||
      e.spin !== 'none' ||
      !Array.isArray(e.cells) ||
      e.cells.length !== 4 ||
      !Array.isArray(e.clearedRows) ||
      e.clearedRows.length !== 4
    )
      return false;
    const rows = e.cells
      .map(([x, y]) => (x === 6 ? y : -1))
      .sort((a, b) => a - b);
    return (
      new Set(rows).size === 4 &&
      rows.every(
        (y, i) =>
          y >= 0 &&
          y < 40 &&
          y === rows[0] + i &&
          y === [...e.clearedRows].sort((a, b) => a - b)[i],
      )
    );
  }
  function publicState(input) {
    return R.createState(
      Object.fromEntries(
        [
          'rules',
          'board',
          'active',
          'hold',
          'queue',
          'canHold',
          'revision',
          'streamCursor',
          'topOut',
        ].map((k) => [k, input[k]]),
      ),
    );
  }
  const binding = (s) => JSON.stringify(publicState(s));
  function features(s) {
    const heights = Array.from({ length: 10 }, (_, x) => {
      const y = s.board.findIndex((row) => row[x] !== '.');
      return y < 0 ? 0 : 40 - y;
    });
    let holes = 0,
      roughness = 0,
      pits = 0;
    for (const bank of [
      [0, 1, 2, 3, 4, 5],
      [7, 8, 9],
    ]) {
      for (const x of bank) {
        for (let y = 40 - heights[x]; y < 40; y++)
          if (s.board[y][x] === '.') holes++;
        const adjacent = bank
          .filter((c) => Math.abs(c - x) === 1)
          .map((c) => heights[c]);
        pits += Math.max(0, Math.min(...adjacent) - heights[x] - 2);
      }
      for (let i = 1; i < bank.length; i++)
        roughness += Math.abs(heights[bank[i]] - heights[bank[i - 1]]);
    }
    const left = heights.slice(0, 6).reduce((a, b) => a + b, 0) / 6;
    const right = heights.slice(7).reduce((a, b) => a + b, 0) / 3;
    const peak = Math.max(...heights),
      balance = Math.abs(left - right);
    return {
      left,
      right,
      peak,
      headroom: 20 - peak,
      holes,
      roughness,
      pits,
      balance,
      cost:
        holes * 1000 +
        peak * 20 +
        balance * 40 +
        roughness * 6 +
        pits * 12 +
        heights.reduce((a, b) => a + b, 0) * 2,
    };
  }
  function allowed(state, event) {
    return (
      !state.topOut &&
      validLayout(state) &&
      (event.lines === 0 || eligibleClear(event))
    );
  }
  function check(input, advice) {
    let state = publicState(input);
    if (
      R.validate(state).length ||
      state.rules !== R.PROFILE.id ||
      !validLayout(state) ||
      state.topOut ||
      advice?.binding !== binding(state) ||
      !Array.isArray(advice.path) ||
      advice.path.length !== 2
    )
      return { valid: false, reason: 'root-or-binding' };
    const events = [];
    for (const witness of advice.path) {
      if (!Array.isArray(witness) || witness.length > 200)
        return { valid: false, reason: 'path' };
      const replay = R.replay(state, witness);
      if (
        !replay.valid ||
        replay.events.length !== 1 ||
        !allowed(replay.state, replay.events[0])
      )
        return { valid: false, reason: 'illegal-or-disallowed-lock' };
      state = replay.state;
      events.push(replay.events[0]);
    }
    if (JSON.stringify(advice.target) !== JSON.stringify(events[0].target))
      return { valid: false, reason: 'target-mismatch' };
    return { valid: true, state, events };
  }
  function decide(input, options = {}) {
    const state = publicState(input),
      maxNodes = options.maxNodes ?? DEFAULTS.maxNodes;
    const metrics = {
      nodes: 0,
      replayActions: 0,
      enumerations: 0,
      incompleteEnumerations: 0,
      legalRootOptions: 0,
      checkedRootBranches: 0,
    };
    const abstain = (reason) => ({ kind: 'abstain', reason, metrics });
    if (
      R.validate(state).length ||
      state.rules !== R.PROFILE.id ||
      state.queue.length > 6 ||
      !state.active ||
      state.topOut
    )
      return abstain('invalid-or-terminal');
    if (!validLayout(state)) return abstain('blocked-well');
    if (!Number.isSafeInteger(maxNodes) || maxNodes < 1)
      return abstain('budget');
    const reserve = 200;
    function enumerate(s, limit) {
      const allowance = Math.min(
        limit,
        Math.max(0, maxNodes - metrics.nodes - metrics.replayActions - reserve),
      );
      if (allowance < 1) return [];
      const r = R.placements(s, { maxNodes: allowance });
      metrics.nodes += r.visited;
      metrics.enumerations++;
      if (!r.complete) metrics.incompleteEnumerations++;
      return r.placements
        .filter((p) => allowed(p.state, p.event))
        .map((p, i) => ({ ...p, order: i, assessment: features(p.state) }))
        .sort(
          (a, b) => a.assessment.cost - b.assessment.cost || a.order - b.order,
        );
    }
    const roots = enumerate(state, DEFAULTS.rootNodes);
    metrics.legalRootOptions = roots.length;
    if (!roots.length)
      return abstain(
        metrics.incompleteEnumerations ? 'bounded-no-route' : 'no-legal-route',
      );
    const beam = roots.slice(0, DEFAULTS.beam);
    let best = null;
    for (let i = 0; i < beam.length; i++) {
      const first = beam[i];
      const children = enumerate(
        first.state,
        Math.floor(
          (maxNodes - metrics.nodes - metrics.replayActions - reserve) /
            (beam.length - i),
        ),
      );
      if (!children.length) continue;
      metrics.checkedRootBranches++;
      const child = children[0],
        path = [first.witness, child.witness];
      const candidate = {
        kind: 'supported',
        binding: binding(state),
        path,
        target: first.target,
        features: child.assessment,
        rootFeatures: first.assessment,
        reachableNextOptions: children.length,
      };
      const cost = child.assessment.cost;
      if (
        !best ||
        cost < best.cost ||
        (cost === best.cost &&
          children.length > best.advice.reachableNextOptions)
      )
        best = { cost, advice: candidate };
    }
    if (!best) return abstain('bounded-no-two-lock-continuation');
    const units = best.advice.path.flat().length;
    if (metrics.nodes + metrics.replayActions + units > maxNodes)
      return abstain('validation-budget');
    metrics.replayActions += units;
    const verified = check(state, best.advice);
    if (!verified.valid) return abstain('validation-rejected');
    return {
      ...best.advice,
      metrics,
      reason:
        'Balance the banks while preserving headroom and reachable placements. Two public locks checked; long-term play is not guaranteed.',
    };
  }
  return Object.freeze({
    DEFAULTS,
    validLayout,
    eligibleClear,
    publicState,
    features,
    check,
    decide,
  });
});
