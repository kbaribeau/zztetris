/* Empty-board tower practice. The coach receives only the current public state. */
(function (root, factory) {
  const api = factory(
    typeof module === 'object' ? require('./st-rules.js') : root.STRules,
    typeof module === 'object' ? require('./st-mirror.js') : root.STMirror,
  );
  if (typeof module === 'object') module.exports = api;
  else root.TstRandom = api;
})(globalThis, function (R, M) {
  'use strict';
  const limits = Object.freeze({
    maxDepth: 7,
    maxBeam: 96,
    maxVirtualAttempts: 75000,
    maxNativeNodes: 16000,
    maxDecisionMs: 5000,
  });
  // Left rows, bottom up. Each # is a support cell. The three gaps in each
  // direction are the vertical stem of the T. The upper slot clears first.
  const rightSlot = ['#.##', '#..#', '#.##'],
    leftSlot = ['##.#', '#..#', '##.#'];
  const overRight = ['#...', '##..', '.#..'],
    overLeft = ['...#', '..##'];
  const phases = [
    {
      slot: 4,
      rows: ['##.#', ...rightSlot, ...rightSlot, ...overRight],
      ahead: [
        '....',
        '....',
        '....',
        '....',
        '....',
        '....',
        '....',
        '....',
        '....',
        '#...',
        '#...',
        '##..',
      ],
    },
    {
      slot: 1,
      rows: ['##.#', ...rightSlot, ...overRight],
      // The lower T slides from the right. Building the next vertical
      // support in c4 here would wall off its kick. The c1 overhang is
      // safe to start. The c4 support belongs after this Triple.
      ahead: [
        '....',
        '....',
        '....',
        '....',
        '....',
        '....',
        '#...',
        '#...',
        '##..',
      ],
    },
    {
      slot: 3,
      rows: [...leftSlot, ...leftSlot, ...overLeft],
      ahead: [
        '....',
        '....',
        '....',
        '....',
        '....',
        '....',
        '....',
        '....',
        '...#',
        '..##',
        '..#.',
      ],
    },
    {
      slot: 0,
      rows: [...leftSlot, ...overLeft],
      ahead: ['....', '....', '....', '....', '....', '...#', '..##', '..#.'],
    },
  ];
  const bits = (row) =>
    [...row].reduce((m, c, x) => (c === '.' ? m : m | (1 << x)), 0);
  for (const p of phases) {
    p.need = p.rows.map(bits);
    p.fit = p.ahead.map((row, i) => bits(row) | (p.need[i] || 0));
  }
  const pop = [0, 1, 1, 2, 1, 2, 2, 3, 1, 2, 2, 3, 2, 3, 3, 4];
  const shapes = {};
  for (const type of 'IJLOSTZ') {
    const poses = new Map();
    for (let rotation = 0; rotation < 4; rotation++) {
      const cells = R.cells({ type, x: 0, y: 0, rotation }),
        left = Math.min(...cells.map((c) => c[0])),
        bottom = Math.max(...cells.map((c) => c[1]));
      const points = cells.map(([x, y]) => [x - left, bottom - y]),
        key = points
          .map((c) => c.join())
          .sort()
          .join('/');
      if (poses.has(key)) continue;
      const width = 1 + Math.max(...points.map((c) => c[0]));
      const cols = Array.from({ length: width }, (_, i) =>
        points.filter(([x]) => x === i).map((c) => c[1]),
      );
      poses.set(key, {
        type,
        rotation,
        left,
        bottom,
        points,
        width,
        low: cols.map((c) => Math.min(...c)),
        high: cols.map((c) => Math.max(...c) + 1),
      });
    }
    shapes[type] = [...poses.values()];
  }
  const landing = (shape, x, y) => ({
    type: shape.type,
    x: x - shape.left,
    y: 39 - y - shape.bottom,
    rotation: shape.rotation,
  });
  const keyOf = (rows) => rows.map((x) => x.toString(16)).join('');
  const towerCache = new Map();
  // Enumerate stackable, non-overlapping supports. Discard partial tilings
  // with no way to finish the required cells. This is a geometry filter,
  // never a claim that a piece is available or that a kick can be made.
  function tower(rows, phase) {
    const key = phase + '/' + keyOf(rows);
    if (towerCache.has(key)) return towerCache.get(key);
    const p = phases[phase];
    if (rows.some((r, i) => r & ~p.fit[i])) return null;
    const heights = [0, 0, 0, 0];
    rows.forEach((r, i) => {
      for (let x = 0; x < 4; x++) if (r & (1 << x)) heights[x] = i + 1;
    });
    const missing = p.need.reduce((n, r, i) => n + pop[r & ~rows[i]], 0);
    const moves = {};
    const node = {
      key,
      phase,
      rows,
      missing,
      moves,
      ready: missing === 0,
      bridge: phase === 0 && !(rows[0] & 8),
    };
    // The one-cell bridge gives the first four-column base its odd area.
    // Later turns reuse the actual ledge left behind by the opposite tower.
    const emptyBridge = phase === 0 && !(rows[0] & 8);
    for (const type of 'IJLOSZ') {
      for (const shape of shapes[type])
        for (let x = 0; x + shape.width <= (emptyBridge ? 5 : 4); x++) {
          const cross = x + shape.width > 4;
          const bottom = Math.max(
            ...shape.low.map((v, k) => (heights[x + k] || 0) - v),
          );
          const next = rows.slice();
          let valid = true;
          if (
            cross &&
            (bottom !== 0 ||
              shape.points.filter(([dx, dy]) => x + dx === 4 && dy === 0)
                .length !== 1)
          )
            continue;
          for (const [dx, dy] of shape.points) {
            const col = x + dx,
              y = bottom + dy;
            if (col === 4 && y === 0) continue;
            if (col === 4 || !(p.fit[y] & (1 << col))) {
              valid = false;
              break;
            }
            while (next.length <= y) next.push(0);
            next[y] |= 1 << col;
          }
          if (!valid) continue;
          // A required cell beneath a support cannot later be reached by
          // another vertical drop. Ignore the reserved cavities themselves.
          for (let covered = 0, i = next.length - 1; i >= 0; i--) {
            if (p.need[i] & ~next[i] & covered) {
              valid = false;
              break;
            }
            covered |= next[i];
          }
          if (!valid) continue;
          const child = tower(next, phase);
          if (!child) continue;
          (moves[type] ??= []).push({
            target: landing(shape, x, bottom),
            child,
            cross,
          });
        }
    }
    const result = node.ready || Object.keys(moves).length ? node : null;
    towerCache.set(key, result);
    return result;
  }
  function read(board, phase) {
    const rows = board.map((row) => bits(row.slice(0, 4))).reverse();
    while (rows.length && !rows.at(-1)) rows.pop();
    const h = Array(6).fill(0);
    for (let y = 39; y >= 0; y--)
      for (let i = 0; i < 6; i++)
        if (board[y][i + 4] !== '.') {
          if (h[i] !== 39 - y) return null;
          h[i]++;
        }
    const left = tower(rows, phase);
    return left ? { left, h } : null;
  }
  function afterSpin(left) {
    const p = phases[left.phase],
      rows = left.rows.slice();
    rows.splice(p.slot, 3);
    return tower(rows, (left.phase + 1) % 4);
  }
  function spinTarget(left) {
    const phase = left.phase;
    return {
      type: 'T',
      x: phase < 2 ? 0 : 1,
      y: 36 - phases[phase].slot,
      rotation: phase < 2 ? 1 : 3,
    };
  }
  // Project a solid supply stack on the right. All other placements are
  // outside this construction, including plugs over unfilled support cells.
  function expand(parent, type, add, budget) {
    const { left, h } = parent;
    const ready = left.ready && Math.min(...h) >= phases[left.phase].slot + 3;
    if (type === 'T' && ready) {
      const next = afterSpin(left);
      if (next)
        add(
          next,
          h.map((y) => y - 3),
          spinTarget(left),
          'spin',
        );
    }
    for (const m of left.moves[type] || []) {
      if (m.cross && h[0]) continue;
      const after = m.cross ? [1, ...h.slice(1)] : h;
      add(m.child, after, m.target, 'tower');
    }
    for (const shape of shapes[type]) {
      for (let x = left.bridge ? 1 : 0; x + shape.width <= 6; x++) {
        if (budget.attempts >= limits.maxVirtualAttempts) {
          budget.partial = true;
          return;
        }
        budget.attempts++;
        const bottom = h[x] - shape.low[0];
        if (bottom < 0) continue;
        let fit = true;
        for (let i = 0; i < shape.width; i++) {
          if (
            h[x + i] !== bottom + shape.low[i] ||
            bottom + shape.high[i] > 20
          ) {
            fit = false;
            break;
          }
        }
        if (!fit) continue;
        const heights = h.slice();
        for (let i = 0; i < shape.width; i++)
          heights[x + i] = bottom + shape.high[i];
        add(left, heights, landing(shape, 4 + x, bottom), 'supply');
      }
    }
  }
  function rank(n) {
    const { left, h } = n,
      low = Math.min(...h),
      high = Math.max(...h);
    let rough = 0,
      deep = 0;
    for (let i = 0; i < 6; i++) {
      if (i) rough += Math.abs(h[i] - h[i - 1]);
      deep += Math.max(0, Math.min(h[i - 1] ?? 20, h[i + 1] ?? 20) - h[i] - 2);
    }
    const fill = Math.min(phases[left.phase].slot + 3, low);
    return (
      n.clears * 1000 -
      left.missing * 4 +
      fill * 4 -
      rough -
      deep * 8 -
      high -
      n.supplyTs * 4
    );
  }
  // Within a ply the public draws, Hold and number of Triples determine
  // how many other Ts were spent. Equal states need only one route.
  const key = (n) =>
    [n.left.key, n.h.join(','), n.hold, n.i, n.clears].join('/');
  function compare(a, b) {
    return b.value - a.value || a.holds - b.holds;
  }
  // The upper Triple in phase 2 needs one L. After the lower Triple,
  // the opposite tower needs two together. If both scores already have
  // right support, look for a way to build now and carry the spare L.
  function keepLForNextTower(root, beam, depth) {
    const best = beam[0];
    if (
      depth !== limits.maxDepth ||
      root.left.phase !== 2 ||
      best.choice.kind !== 'supply' ||
      best.choice.target.type !== 'L' ||
      best.clears !== 1 ||
      best.hold === 'L' ||
      Math.min(...root.h) < phases[2].slot + 3
    )
      return;
    // Match the projected clear and the exact supports left behind,
    // including any early work on the next tower.
    return beam.find(
      (n) =>
        n.choice.kind === 'tower' &&
        n.choice.target.type === 'L' &&
        n.hold === 'L' &&
        n.clears === best.clears &&
        n.supplyTs <= best.supplyTs &&
        n.left.key === best.left.key &&
        Math.min(...n.h) >= phases[3].slot + 3,
    )?.choice;
  }
  function search(state, root, budget) {
    const pieces = [state.active.type, ...state.queue];
    let beam = [
        { ...root, i: 0, hold: state.hold, supplyTs: 0, holds: 0, clears: 0 },
      ],
      roots = [];
    const depth = Math.min(
      limits.maxDepth,
      pieces.length - (state.hold ? 0 : 1),
    );
    for (let ply = 0; ply < depth; ply++) {
      const seen = new Map();
      for (const n of beam) {
        if (
          budget.attempts >= limits.maxVirtualAttempts ||
          Date.now() >= budget.end
        ) {
          budget.partial = true;
          break;
        }
        for (let swap = 0; swap < 2; swap++) {
          const type = swap ? n.hold || pieces[n.i + 1] : pieces[n.i];
          if (!type || (swap && type === pieces[n.i])) continue;
          const hold = swap ? pieces[n.i] : n.hold,
            i = n.i + 1 + (swap && !n.hold ? 1 : 0);
          expand(
            n,
            type,
            (left, h, target, kind) => {
              const choice = n.choice || { target, kind, swap: !!swap };
              const child = {
                left,
                h,
                i,
                hold,
                choice,
                holds: n.holds + swap,

                // A T used for supply cannot also score a Triple. It is still
                // a legal option when needed to fill the support or smooth a stack.
                supplyTs:
                  n.supplyTs + (type === 'T' && kind === 'supply' ? 1 : 0),
                clears: n.clears + (kind === 'spin' ? 1 : 0),
              };
              const k = key(child),
                last = seen.get(k);
              if (last && last.holds <= child.holds) return;
              child.value = rank(child);
              seen.set(k, child);
            },
            budget,
          );
        }
      }
      if (!seen.size || budget.partial || Date.now() >= budget.end) break;
      beam = [...seen.values()].sort(compare).slice(0, limits.maxBeam);
      if (!ply) roots = beam;
      budget.depth = ply + 1;
    }
    // Only promote a first choice. The caller still checks the native
    // landing and replans from the next public hand after every lock.
    const reserve = keepLForNextTower(root, beam, budget.depth);
    const options = [...beam, ...roots].map((n) => n.choice);
    if (reserve) options.unshift(reserve);
    return [...new Set(options.filter(Boolean))];
  }
  const samePose = (a, b) =>
    ['x', 'y', 'rotation', 'type'].every((k) => a?.[k] === b?.[k]);
  const full = (e) => e.type === 'T' && e.spin === 'full' && e.lines === 3;
  function validates(state, advice, expectedSpin, mirrored = false) {
    if (
      R.validate(state).length ||
      state.rules !== R.PROFILE.id ||
      !state.active ||
      state.topOut ||
      state.queue.length !== 6 ||
      !advice ||
      advice.kind !== 'supported' ||
      !Array.isArray(advice.actions) ||
      (!state.canHold && advice.actions.includes('HOLD')) ||
      !['supply', 'tower', 'spin'].includes(advice.role)
    )
      return false;
    const tower = ([x]) => (mirrored ? x >= 6 : x < 4);
    const r = R.replay(state, advice.actions),
      e = r.events[0];
    return (
      r.valid &&
      r.events.length === 1 &&
      advice.actions.at(-1) === 'HD' &&
      !e.topOut &&
      samePose(e.target, advice.target) &&
      e.lines === advice.lines &&
      (expectedSpin === undefined || e.spin === expectedSpin) &&
      (advice.role === 'spin' ? full(e) : e.lines === 0) &&
      (advice.role === 'supply' ? !e.cells.some(tower) : e.cells.some(tower))
    );
  }
  // The beam forecasts geometry in one left-tower frame. Only this turn's
  // route is certified: project the native spawn and kick order into search,
  // then require the translated controls to work on the physical board.
  function physical(input, triples, mirrored, turn, action) {
    if (!mirrored) return recommend(input, triples, turn, action);
    if (R.validate(input).length) return recommend(input, triples);
    const { board, active, hold, canHold, queue, rules, topOut } = input;
    const state = R.createState({
      board,
      active,
      hold,
      canHold,
      queue,
      rules,
      topOut,
    });
    const view = M.position(state);
    const plan = R.withCoordinates(true, () =>
      recommend(view, triples, turn, M.action(action)),
    );
    if (plan.kind !== 'supported') return plan;
    const advice = {
      ...plan,
      target: M.pose(plan.target),
      actions: plan.actions.map(M.action),
      label: M.message(plan.label),
    };
    if (validates(state, advice, undefined, true)) return advice;
    if (turn) turn.goal = null;
    return {
      kind: 'abstain',
      reason: 'No move verified from here. You can keep playing manually.',
      work: plan.work,
    };
  }
  function decide(input, triples = 0, mirrored = false) {
    return physical(input, triples, mirrored);
  }

  // A page owns this preference for just one piece. Do not carry it over a
  // lock, Undo or reset. The ordinary empty-board coach has no preference.
  function forTurn(triples, mirrored = false) {
    const turn = {};
    return (input, action) => physical(input, triples, mirrored, turn, action);
  }

  // Only Hold can change the inventory before a lock. An empty Hold reveals
  // one new preview. After that, swaps alternate between two inventories.
  // Pose and kick evidence are checked by native replay from the new state.
  function sameTurn(from, to) {
    if (!from.board.every((row, i) => row === to.board[i])) return false;
    for (let swaps = 0; swaps <= 2; swaps++) {
      if (
        from.active.type === to.active.type &&
        from.hold === to.hold &&
        from.canHold === to.canHold &&
        from.queue.every((piece, i) => piece === to.queue[i])
      )
        return true;
      if (swaps === 2 || !from.canHold) break;
      from = R.move(from, 'HOLD');
      if (from.topOut) break;
    }
    return false;
  }

  function recommend(input, triples, turn, action) {
    const budget = {
      attempts: 0,
      depth: 0,
      visited: 0,
      end: Date.now() + limits.maxDecisionMs,
    };
    const usage = () => ({
      attempts: budget.attempts,
      truncated: !!budget.partial,
      depth: budget.depth,
      visited: budget.visited,
    });
    const stop = (reason) => ({ kind: 'abstain', reason, work: usage() });
    if (
      !Number.isSafeInteger(triples) ||
      triples < 0 ||
      R.validate(input).length ||
      input.rules !== R.PROFILE.id ||
      input.topOut ||
      !input.active ||
      input.queue.length !== 6
    )
      return stop('This position is unavailable.');
    // Exclude any host-only generation state, even when this function
    // is called outside the lab.
    const { board, active, hold, canHold, queue, rules } = input;
    const state = R.createState({ board, active, hold, canHold, queue, rules });

    function checked(event, kind, actions, work = usage()) {
      const label =
        kind === 'spin'
          ? 'Spin under the overhang for a full Triple.'
          : kind === 'tower'
            ? 'Build the tower while leaving the T slot open.'
            : 'Fill the supporting rows on the right without covering a gap.';
      const advice = {
        kind: 'supported',
        target: { ...event.target },
        actions,
        lines: event.lines,
        label: (actions[0] === 'HOLD' ? 'Hold first. ' : '') + label,
        role: kind,
        work,
      };
      if (!validates(state, advice, event.spin) || Date.now() >= budget.end)
        return null;
      if (turn)
        turn.goal = {
          state,
          event,
          role: kind,
          actions: actions.slice(),
          work: { ...work },
        };
      return advice;
    }

    // The actual pose, kick evidence and visible inventory determine whether
    // this landing can still be played. A new preview alone is no reason to
    // switch. Charge this attempt and any fallback to one decision budget.
    const goal = turn?.goal;
    if (goal && sameTurn(goal.state, state)) {
      const { event, role } = goal;
      const { target, spin } = event;
      // Replay a matching suffix from the real pose, including kick evidence.
      // A different input needs a new path to the same native event.
      if (action !== undefined && goal.actions[0] === action) {
        const rest = checked(event, role, goal.actions.slice(1), goal.work);
        if (rest) return rest;
      }
      const paths = R.targetedPlacements(state, [{ ...target, spin }], {
        allowHold: state.canHold,
        maxNodes: limits.maxNativeNodes,
        deadline: budget.end,
      });
      budget.visited += paths.visited;
      if (!paths.complete) budget.partial = true;
      // Prefer a direct route from the player's piece over swapping it out
      // and back to spawn under the lab's unlimited Hold rules.
      const p = paths.placements.find((x) => !x.hold) || paths.placements[0];
      if (p) {
        const kept = checked(event, role, p.witness);
        if (kept) return kept;
      }
      if (
        !paths.complete ||
        Date.now() >= budget.end ||
        budget.visited >= limits.maxNativeNodes
      ) {
        budget.partial = true;
        return stop(
          'No move verified from here. You can keep playing manually.',
        );
      }
    }
    const root = read(state.board, triples % 4);
    if (!root)
      return stop(
        'This board is outside the supported tower shapes. You can keep playing manually.',
      );

    const options = search(state, root, budget);
    for (const { target, swap, kind } of options) {
      if (swap && !state.canHold) continue;
      const entry = swap ? R.move(state, 'HOLD') : state;
      if (!entry || entry.active?.type !== target.type || entry.topOut)
        continue;
      if (Date.now() >= budget.end || budget.visited >= limits.maxNativeNodes)
        break;
      const spin = kind === 'spin';
      const result = R.targetedPlacements(
        entry,
        [spin ? { ...target, spin: 'full' } : target],
        {
          allowHold: false,
          maxNodes: limits.maxNativeNodes - budget.visited,
          deadline: budget.end,
        },
      );
      budget.visited += result.visited;
      const p = result.placements.find((x) =>
        spin ? full(x.event) : !x.event.lines,
      );
      if (!p) continue;
      const actions = swap ? ['HOLD', ...p.witness] : p.witness;
      const advice = checked(p.event, kind, actions);
      if (advice) return advice;
    }
    return stop(
      'No checked continuation from here. You can keep playing manually.',
    );
  }
  return Object.freeze({ decide, forTurn, validates, full, limits });
});
