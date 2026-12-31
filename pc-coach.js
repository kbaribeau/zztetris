/* Four-line PC spike: public-hand geometric beam, then native SRS witness.
 * No seed, draw function or private future enters this module. */
(function (root) {
  'use strict';
  const R = typeof module === 'object' ? require('./st-rules') : root.STRules;
  const limits = Object.freeze({
    width: 160,
    attempts: 400000,
    nativeNodes: 60000,
    proofPaths: 64,
    finishWidth: 8192,
    finishAttempts: 8000000,
    finishNativeNodes: 200000,
    finishProofPaths: 256,
    coverageAttempts: 200000,
    coverageWeight: 50,
    setupCaseAttempts: 5000000,
    setupTotalAttempts: 32000000,
    setupCaseNative: 100000,
    setupTotalNative: 800000,
    setupGoalCap: 1000,
    setupAlternativeRoots: 3,
  });
  const shapes = {};
  for (const type of 'IJLOSTZ') {
    const seen = new Set();
    shapes[type] = [];
    for (let rotation = 0; rotation < 4; rotation++) {
      const raw = R.cells({ type, rotation, x: 0, y: 0 });
      const minX = Math.min(...raw.map((p) => p[0])),
        minY = Math.min(...raw.map((p) => p[1]));
      const cells = raw.map(([x, y]) => [x - minX, y - minY]);
      const key = JSON.stringify(cells.slice().sort());
      if (seen.has(key)) continue;
      seen.add(key);
      shapes[type].push({ cells, rotation, minX, minY });
    }
  }
  function request(state, score) {
    return {
      state: R.createState({
        rules: state.rules,
        board: state.board,
        active: state.active,
        hold: state.hold,
        canHold: state.canHold,
        topOut: state.topOut,
        queue: state.queue.slice(0, 6),
        streamCursor: state.streamCursor,
      }),
      progress: {
        cycleLocks: score.cycleLocks,
        cycleLines: score.cycleLines,
        failed: score.failed,
      },
    };
  }
  const empty = (b) => b.every((row) => row === '..........');
  function rank(rows) {
    let holes = 0,
      rough = 0,
      height = 0,
      prev = 0,
      isolated = 0;
    for (let x = 0; x < 10; x++) {
      let h = 0;
      for (let y = 0; y < rows.length; y++)
        if (rows[y] & (1 << x)) {
          h = rows.length - y;
          break;
        }
      for (let y = rows.length - h; y < rows.length; y++)
        if (!(rows[y] & (1 << x))) holes++;
      height += h;
      if (x) rough += Math.abs(h - prev);
      prev = h;
    }
    const seen = new Set();
    for (let y = 0; y < rows.length; y++)
      for (let x = 0; x < 10; x++) {
        const id = y * 10 + x;
        if (rows[y] & (1 << x) || seen.has(id)) continue;
        let size = 0,
          q = [[x, y]];
        seen.add(id);
        while (q.length) {
          const [a, b] = q.pop();
          size++;
          for (const [c, d] of [
            [a - 1, b],
            [a + 1, b],
            [a, b - 1],
            [a, b + 1],
          ])
            if (
              c >= 0 &&
              c < 10 &&
              d >= 0 &&
              d < rows.length &&
              !(rows[d] & (1 << c)) &&
              !seen.has(d * 10 + c)
            ) {
              seen.add(d * 10 + c);
              q.push([c, d]);
            }
        }
        isolated += size % 4;
      }
    return isolated * 1000 + holes * 30 + height + rough * 2;
  }
  // Experimental geometric completion diversity over POSSIBLE unseen bags.
  // This is only a ranking heuristic, never a native PC certificate.
  function futureCoverage(beam, state) {
    const types = 'IJLOSTZ',
      units = Array.from({ length: 7 }, (_, i) => 1 << (i * 2));
    const offset = (state.streamCursor + state.queue.length) % 7;
    const known = offset ? state.queue.slice(-offset) : [];
    const pool = [...types].filter((t) => !known.includes(t));
    const memo = new Map();
    let attempts = 0;
    function tilings(rows, remain) {
      if (!remain) return new Set([0]);
      const key = rows.join(',');
      if (memo.has(key)) return memo.get(key);
      const result = new Set();
      let ax = -1,
        ay = -1;
      outer: for (let y = 0; y < rows.length; y++)
        for (let x = 0; x < 10; x++)
          if (!(rows[y] & (1 << x))) {
            ax = x;
            ay = y;
            break outer;
          }
      if (ax < 0) return result;
      for (let t = 0; t < types.length; t++)
        for (const shape of shapes[types[t]])
          for (const [dx, dy] of shape.cells) {
            if (attempts >= limits.coverageAttempts) return result;
            attempts++;
            const cells = shape.cells.map(([x, y]) => [
              x + ax - dx,
              y + ay - dy,
            ]);
            if (
              cells.some(
                ([x, y]) =>
                  x < 0 ||
                  x >= 10 ||
                  y < 0 ||
                  y >= rows.length ||
                  rows[y] & (1 << x),
              )
            )
              continue;
            const next = rows.slice();
            for (const [x, y] of cells) next[y] |= 1 << x;
            for (const code of tilings(next, remain - 1))
              result.add(code + units[t]);
          }
      memo.set(key, result);
      return result;
    }
    function outcomes(n, left = pool, code = 0, result = []) {
      if (!n) {
        result.push(code);
        return result;
      }
      if (!left.length) left = [...types];
      for (let i = 0; i < left.length; i++)
        outcomes(
          n - 1,
          left.filter((_, j) => i !== j),
          code + units[types.indexOf(left[i])],
          result,
        );
      return result;
    }
    const possible = new Map();
    for (const n of beam) {
      const missing = 10 - n.locks;
      if (n.active || missing < 1 || missing > 3) continue;
      if (!possible.has(missing)) possible.set(missing, outcomes(missing));
      const completions = tilings(n.rows, missing),
        futures = possible.get(missing),
        held = units[types.indexOf(n.hold)];
      let covered = 0;
      for (const future of futures) {
        const inventory = future + held;
        for (const code of completions) {
          let fits = true;
          for (let t = 0; t < 7; t++)
            if (((code >> (2 * t)) & 3) > ((inventory >> (2 * t)) & 3)) {
              fits = false;
              break;
            }
          if (fits) {
            covered++;
            break;
          }
        }
      }
      n.coverage = covered / futures.length;
    }
    return attempts;
  }
  function search(raw, score, options = {}) {
    const { state, progress } = request(raw, score),
      budget = { ...limits, ...options };
    if (progress.failed || state.topOut || !state.active)
      return { kind: 'abstain', reason: 'cycle-failed' };
    const remaining = 4 - progress.cycleLines;
    if (
      remaining <= 0 ||
      state.board.slice(0, 40 - remaining).some((r) => r !== '..........')
    )
      return { kind: 'abstain', reason: 'outside-four-line-field' };
    if (!state.hold && state.queue.length === 6)
      return { kind: 'reveal', actions: ['HOLD'] };
    const nativeRoot = R.placements(state, { maxNodes: budget.nativeNodes });
    let nativeWork = nativeRoot.visited;
    const cellKey = (type, cells) =>
      type +
      cells
        .map(([x, y]) => x + ',' + y)
        .sort()
        .join(';');
    const rootTargets = new Map(
      nativeRoot.placements.map((p) => [
        cellKey(p.event.type, p.event.cells),
        p,
      ]),
    );
    const rows = state.board
      .slice(40 - remaining)
      .map((r) => [...r].reduce((v, c, x) => v | (c === '.' ? 0 : 1 << x), 0));
    let beam = [
        {
          rows,
          active: state.active.type,
          hold: state.hold,
          queue: state.queue,
          lines: progress.cycleLines,
          locks: progress.cycleLocks,
          first: null,
          path: [],
        },
      ],
      attempts = 0,
      best = null,
      depth = 0,
      capped = false;
    const horizon = Math.min(10 - progress.cycleLocks, state.queue.length + 1);
    outer: for (let d = 0; d < horizon; d++) {
      const solutions = [],
        next = [],
        seen = new Set();
      for (const n of beam) {
        const hands = [{ type: n.active, hold: n.hold, queue: n.queue }];
        if (n.hold && n.hold !== n.active)
          hands.push({ type: n.hold, hold: n.active, queue: n.queue });
        for (const hand of hands)
          for (const shape of shapes[hand.type])
            for (let x = 0; x < 10; x++)
              for (let y = 0; y < n.rows.length; y++) {
                if (++attempts > budget.attempts) {
                  capped = true;
                  break outer;
                }
                const cells = shape.cells.map(([a, b]) => [a + x, b + y]);
                if (
                  cells.some(
                    ([a, b]) =>
                      a >= 10 || b >= n.rows.length || n.rows[b] & (1 << a),
                  )
                )
                  continue;
                if (
                  !cells.some(
                    ([a, b]) =>
                      b + 1 === n.rows.length || n.rows[b + 1] & (1 << a),
                  )
                )
                  continue;
                const absoluteCells = cells.map(([a, b]) => [
                  a,
                  40 - n.rows.length + b,
                ]);
                if (
                  d === 0 &&
                  !rootTargets.has(cellKey(hand.type, absoluteCells))
                )
                  continue;
                const placed = n.rows.slice();
                for (const [a, b] of cells) placed[b] |= 1 << a;
                const cleared = placed.filter((r) => r === 1023).length,
                  after = placed.filter((r) => r !== 1023);
                const target = {
                  cells: absoluteCells,
                  type: hand.type,
                  rotation: shape.rotation,
                  x: x - shape.minX,
                  y: 40 - n.rows.length + y - shape.minY,
                };
                const child = {
                  rows: after,
                  active: hand.queue[0],
                  hold: hand.hold,
                  queue: hand.queue.slice(1),
                  lines: n.lines + cleared,
                  locks: n.locks + 1,
                  first: n.first || target,
                  path: n.path.concat([target]),
                };
                if (
                  child.locks === 10 &&
                  child.lines === 4 &&
                  after.length === 0
                ) {
                  child.rank = -1;
                  solutions.push(child);
                  continue;
                }
                if (
                  (cleared && after.every((r) => r === 0)) ||
                  child.locks >= 10 ||
                  (!child.active && d + 1 < horizon) ||
                  child.lines >= 4
                )
                  continue;
                const key = JSON.stringify([
                  after,
                  child.active,
                  child.hold,
                  child.queue,
                ]);
                if (seen.has(key)) continue;
                seen.add(key);
                child.rank = rank(after);
                next.push(child);
              }
      }
      if (solutions.length) {
        beam = solutions;
        best = beam[0];
        depth = d + 1;
        break;
      }
      if (!next.length) break;
      next.sort((a, b) => a.rank - b.rank);
      beam = next.slice(0, budget.width);
      best = beam[0];
      depth = d + 1;
    }
    if (!best?.first)
      return {
        kind: 'abstain',
        reason: capped ? 'search-cap' : 'no-geometric-continuation',
        nativeWork,
        attempts,
        depth,
        oracle: 'unknown',
      };
    // Every accepted multi-move path is now independently reproduced by native
    // SRS, including actual Hold and queue transitions, not geometry alone.
    const cache = new Map();
    let bestProof = [],
      checkedPaths = 0;
    const coverageWork = futureCoverage(beam, state);
    const candidates = beam
      .filter((n) => n.path.length)
      .sort(
        (a, b) =>
          ((b.coverage || 0) - (a.coverage || 0)) * budget.coverageWeight +
          (a.rank || 0) -
          (b.rank || 0),
      );
    for (const candidate of candidates.slice(0, budget.proofPaths)) {
      let current = state,
        proof = [];
      checkedPaths++;
      for (const target of candidate.path) {
        const key = JSON.stringify([
          current.board,
          current.active,
          current.hold,
          current.queue,
          target.type,
          target.cells,
        ]);
        let p;
        if (proof.length === 0)
          p = rootTargets.get(cellKey(target.type, target.cells));
        else if (cache.has(key)) p = cache.get(key);
        else {
          if (nativeWork >= budget.nativeNodes) break;
          const found = R.targetedPlacements(
            current,
            [{ type: target.type, cells: target.cells }],
            { maxNodes: budget.nativeNodes - nativeWork },
          );
          nativeWork += found.visited;
          p = found.placements[0] || null;
          cache.set(key, p);
        }
        if (!p) break;
        const replay = R.replay(current, p.witness);
        if (!replay.valid || replay.events.length !== 1 || replay.state.topOut)
          break;
        proof.push({
          actions: p.witness,
          target: replay.events[0].target,
          before: request(current, score).state,
          after: replay.state,
        });
        current = replay.state;
      }
      if (proof.length > bestProof.length) bestProof = proof;
      if (proof.length === candidate.path.length) {
        bestProof = proof;
        break;
      }
    }
    if (!bestProof.length)
      return {
        kind: 'abstain',
        reason: nativeRoot.complete
          ? 'no-native-continuation'
          : 'native-search-cap',
        oracle: 'unknown',
        attempts,
        depth,
        nativeWork,
      };
    const end = bestProof.at(-1).after;
    const provedPC =
      progress.cycleLocks + bestProof.length === 10 && empty(end.board);
    return {
      kind: 'supported',
      target: bestProof[0].target,
      actions: bestProof[0].actions,
      attempts,
      depth,
      capped,
      nativeWork,
      checkedPaths,
      coverageWork,
      provedDepth: bestProof.length,
      projectedPC: provedPC,
      proof: bestProof,
    };
  }

  // Research setup policy: enumerate only possible unseen bag members, never the
  // actual draw. A native-replayed lower coverage bound must exceed the original
  // move's upper bound within this four-row model before replacing its first move.
  const types = 'IJLOSTZ',
    geometries = {};
  for (const type of types) {
    geometries[type] = {};
    for (let h = 1; h <= 4; h++) {
      const all = [];
      for (const shape of shapes[type])
        for (let x = 0; x < 10; x++)
          for (let y = 0; y < h; y++) {
            const cells = shape.cells.map(([a, b]) => [a + x, b + y]);
            if (cells.some(([a, b]) => a >= 10 || b >= h)) continue;
            const masks = Array(h).fill(0);
            for (const [a, b] of cells) masks[b] |= 1 << a;
            all.push({ type, cells, masks });
          }
      geometries[type][h] = all;
    }
  }
  function finishCover(
    state,
    score,
    { maxAttempts = 2000000, maxNative = 200000, maxGoals = 5000 } = {},
  ) {
    const remaining = 10 - score.cycleLocks,
      h = 4 - score.cycleLines;
    if (
      !state.hold ||
      remaining > state.queue.length + 1 ||
      h < 1 ||
      state.board.slice(0, 40 - h).some((r) => r !== '..........')
    )
      return { result: 'outside-known-finish' };
    const initialRows = state.board
        .slice(40 - h)
        .map((r) =>
          [...r].reduce((m, c, x) => m | (c === '.' ? 0 : 1 << x), 0),
        ),
      inventory = {};
    for (const t of [
      state.active.type,
      state.hold,
      ...state.queue.slice(0, remaining - 1),
    ])
      inventory[t] = (inventory[t] || 0) + 1;
    const anchors = Array.from({ length: h * 10 }, () => []);
    for (const type of types) {
      const seen = new Set();
      for (let removed = 0; removed < 1 << h; removed++) {
        const retained = Array.from({ length: h }, (_, i) => i).filter(
          (i) => !(removed & (1 << i)),
        );
        if (!retained.length) continue;
        for (const base of geometries[type][retained.length]) {
          const cells = base.cells.map(([x, y]) => [x, retained[y]]),
            masks = Array(h).fill(0);
          for (const [x, y] of cells) masks[y] |= 1 << x;
          const key = masks.join(',');
          if (seen.has(key) || masks.some((m, i) => m & initialRows[i]))
            continue;
          seen.add(key);
          const g = { type, cells, masks };
          for (const [x, y] of cells) anchors[y * 10 + x].push(g);
        }
      }
    }
    let attempts = 0,
      native = 0,
      goals = 0,
      stopped = false,
      solution = null;
    const cache = new Map();
    function prove(targets) {
      if (++goals > maxGoals) {
        stopped = true;
        return false;
      }
      const dead = new Set();
      function visit(current, left, filled, proof) {
        if (stopped) return null;
        if (!left.length)
          return current.board.every((r) => r === '..........') ? proof : null;
        const key = JSON.stringify([
          left.map((t) => targets.indexOf(t)),
          current.active?.type,
          current.hold,
        ]);
        if (dead.has(key)) return null;
        const rows = filled.flatMap((r, i) => (r === 1023 ? [] : [i]));
        for (let i = 0; i < left.length; i++) {
          const t = left[i];
          if (t.type !== current.active?.type && t.type !== current.hold)
            continue;
          if (t.cells.some(([, y]) => !rows.includes(y))) continue;
          const target = {
              type: t.type,
              cells: t.cells.map(([x, y]) => [
                x,
                40 - rows.length + rows.indexOf(y),
              ]),
            },
            ck = JSON.stringify([
              current.board,
              current.active,
              current.hold,
              current.queue,
              target,
            ]);
          let p;
          if (cache.has(ck)) p = cache.get(ck);
          else {
            if (native >= maxNative) {
              stopped = true;
              return null;
            }
            const found = R.targetedPlacements(current, [target], {
              maxNodes: maxNative - native,
            });
            native += found.visited;
            p = found.placements[0] || null;
            if (!p && !found.complete) {
              stopped = true;
              return null;
            }
            cache.set(ck, p);
          }
          if (!p) continue;
          const replay = R.replay(current, p.witness);
          if (
            !replay.valid ||
            replay.events.length !== 1 ||
            replay.state.topOut
          )
            throw Error('bad native path');
          const nextFilled = filled.map((r, j) => r | t.masks[j]);
          if (
            left.length > 1 &&
            replay.state.board.every((r) => r === '..........')
          )
            continue;
          const result = visit(
            replay.state,
            left.filter((_, j) => j !== i),
            nextFilled,
            proof.concat({
              actions: p.witness,
              target: replay.events[0].target,
              before: current,
              after: replay.state,
            }),
          );
          if (result) return result;
        }
        if (!stopped) dead.add(key);
        return null;
      }
      solution = visit(state, targets, initialRows, []);
      return !!solution;
    }
    function tile(rows, counts, path) {
      if (stopped) return false;
      let choices = null;
      // Exact-cover minimum-column ordering: inspect the most constrained empty
      // cell first. This changes search order, not the native acceptance test.
      for (let y = 0; y < h; y++)
        for (let x = 0; x < 10; x++)
          if (!(rows[y] & (1 << x))) {
            const fit = [];
            for (const g of anchors[y * 10 + x]) {
              if (++attempts > maxAttempts) {
                stopped = true;
                return false;
              }
              if (!counts[g.type] || g.masks.some((m, i) => m & rows[i]))
                continue;
              fit.push(g);
              if (choices && fit.length >= choices.length) break;
            }
            if (!fit.length) return false;
            if (!choices || fit.length < choices.length) choices = fit;
          }
      if (!choices) return path.length === remaining && prove(path);
      for (const g of choices) {
        const next = rows.map((r, i) => r | g.masks[i]);
        counts[g.type]--;
        const ok = tile(next, counts, path.concat(g));
        counts[g.type]++;
        if (ok) return true;
        if (stopped) return false;
      }
      return false;
    }
    tile(initialRows, { ...inventory }, []);
    return {
      result: solution
        ? 'native-finish-found'
        : stopped
          ? 'unknown-budget'
          : 'no-static-tiling-native-finish',
      attempts,
      native,
      geometryGoals: goals,
      proof: solution,
    };
  }
  const setupKey = (p) =>
    p.target.type + JSON.stringify(R.cells(p.target).slice().sort());
  function publicCoverage(raw, score, original) {
    const state = request(raw, score).state,
      offset = (state.streamCursor + state.queue.length) % 7,
      known = offset ? state.queue.slice(-offset) : [],
      possible = [...'IJLOSTZ'].filter((t) => !known.includes(t));
    if (
      score.cycleLocks !== 2 ||
      state.queue.length !== 6 ||
      !state.hold ||
      original.kind !== 'supported'
    )
      return original;
    let attempts = 0,
      native = 0,
      checkedPaths = 0;
    const maxTotal = limits.setupTotalAttempts,
      maxNative = limits.setupTotalNative,
      calls = [];
    function solve(s, q) {
      if (attempts >= maxTotal || native >= maxNative)
        return {
          result: 'unknown-budget',
          attempts: 0,
          native: 0,
          geometryGoals: 0,
        };
      const a = finishCover(s, q, {
        maxAttempts: Math.min(limits.setupCaseAttempts, maxTotal - attempts),
        maxNative: Math.min(limits.setupCaseNative, maxNative - native),
        maxGoals: limits.setupGoalCap,
      });
      attempts += a.attempts || 0;
      native += a.native || 0;
      checkedPaths += a.geometryGoals || 0;
      return a;
    }
    const roots = new Map([
        [setupKey(original), { advice: original, initial: 0 }],
      ]),
      initial = new Map();
    for (const future of possible) {
      const s = R.createState({ ...state, queue: state.queue.concat(future) }),
        r = solve(s, score);
      calls.push({
        phase: 'discover',
        future,
        result: r.result,
        attempts: r.attempts,
        native: r.native,
      });
      if (r.proof) {
        const p = r.proof[0],
          k = setupKey(p);
        if (!roots.has(k))
          roots.set(k, {
            advice: {
              kind: 'supported',
              ...p,
              proof: [p],
              projectedPC: false,
              provedDepth: 1,
            },
            initial: 0,
          });
        roots.get(k).initial++;
        initial.set(future, { key: k, result: r });
      }
    }
    const candidates = [
        roots.get(setupKey(original)),
        ...[...roots.entries()]
          .filter(([k]) => k !== setupKey(original))
          .map(([, r]) => r)
          .sort((a, b) => b.initial - a.initial)
          .slice(0, limits.setupAlternativeRoots),
      ],
      matrix = [];
    for (const root of candidates) {
      const row = {
        key: setupKey(root.advice),
        good: 0,
        unknown: 0,
        cases: [],
        continuations: [],
      };
      for (const future of possible) {
        if (initial.get(future)?.key === row.key) {
          row.good++;
          row.continuations.push(initial.get(future).result.proof.slice(1));
          row.cases.push({
            future,
            result: 'native-finish-found',
            from: 'discovery',
          });
          continue;
        }
        if (attempts >= maxTotal || native >= maxNative) {
          row.unknown++;
          row.cases.push({ future, result: 'unknown-total-budget' });
          continue;
        }
        const s = R.createState({
            ...state,
            queue: state.queue.concat(future),
          }),
          r = R.replay(s, root.advice.actions);
        if (!r.valid || r.events.length !== 1) throw Error('invalid root');
        const result = solve(r.state, {
          ...score,
          cycleLocks: 3,
          cycleLines: score.cycleLines + r.events[0].lines,
        });
        if (result.proof) {
          row.good++;
          row.continuations.push(result.proof);
        } else if (result.result === 'unknown-budget') row.unknown++;
        row.cases.push({
          future,
          result: result.result,
          attempts: result.attempts,
          native: result.native,
        });
      }
      matrix.push(row);
    }
    let chosen = 0;
    for (let i = 1; i < matrix.length; i++)
      if (
        matrix[i].good > matrix[0].good + matrix[0].unknown &&
        matrix[i].good > matrix[chosen].good
      )
        chosen = i;
    const metrics = {
      attempts: (original.attempts || 0) + attempts,
      nativeWork: (original.nativeWork || 0) + native,
      checkedPaths: (original.checkedPaths || 0) + checkedPaths,
      setupCases: possible.length,
      setupSwitch: chosen !== 0,
      setupLower: matrix[chosen].good,
      setupOriginalUpper: matrix[0].good + matrix[0].unknown,
      setupUnknown: matrix.reduce((n, r) => n + r.unknown, 0),
      capped:
        !!original.capped ||
        calls.some((c) => c.result === 'unknown-budget') ||
        matrix.some((r) => r.unknown > 0),
    };
    const conditional = {
      conditionalProofs: matrix[chosen].continuations,
      conditionalCycleLocks: score.cycleLocks + 1,
      conditionalCycleLines:
        score.cycleLines +
        R.replay(state, candidates[chosen].advice.actions).events[0].lines,
    };
    if (!chosen) return { ...original, ...metrics, ...conditional };
    const actions = candidates[chosen].advice.actions,
      replay = R.replay(state, actions);
    if (!replay.valid || replay.events.length !== 1 || replay.state.topOut)
      return { ...original, ...metrics, setupSwitch: false };
    const target = replay.events[0].target;
    return {
      kind: 'supported',
      actions,
      target,
      proof: [{ before: state, after: replay.state, target, actions }],
      projectedPC: false,
      provedDepth: 1,
      depth: 1,
      coverageWork: original.coverageWork || 0,
      ...metrics,
      ...conditional,
    };
  }
  function decide(raw, score, options = {}) {
    const first = search(raw, score, options);
    if (
      !Object.keys(options).length &&
      score.cycleLocks === 2 &&
      first.kind === 'supported' &&
      !score.failed
    )
      return publicCoverage(raw, score, first);
    if (
      Object.keys(options).length ||
      first.projectedPC ||
      score.failed ||
      10 - score.cycleLocks > Math.min(raw.queue.length, 6) + 1 ||
      ['cycle-failed', 'outside-four-line-field'].includes(first.reason)
    )
      return first;
    const finish = search(raw, score, {
      width: limits.finishWidth,
      attempts: limits.finishAttempts,
      nativeNodes: limits.finishNativeNodes,
      proofPaths: limits.finishProofPaths,
    });
    const chosen = finish.projectedPC ? finish : first;
    return {
      ...chosen,
      finishAttempted: true,
      finishRecovered: !!finish.projectedPC,
      attempts: (first.attempts || 0) + (finish.attempts || 0),
      nativeWork: (first.nativeWork || 0) + (finish.nativeWork || 0),
      coverageWork: (first.coverageWork || 0) + (finish.coverageWork || 0),
      checkedPaths: (first.checkedPaths || 0) + (finish.checkedPaths || 0),
      capped: !!first.capped || !!finish.capped,
    };
  }
  function follow(state, score, previous) {
    // A hypothetical finish is not live advice. Activate only after the real
    // newly revealed preview and complete native state identify one branch,
    // then replay every remaining move again using only that visible state.
    let tail,
      conditionalActivated = false;
    if (previous?.conditionalProofs?.length) {
      if (
        score.cycleLocks !== previous.conditionalCycleLocks ||
        score.cycleLines !== previous.conditionalCycleLines
      )
        return null;
      const matches = previous.conditionalProofs.filter((p) => {
        const e = p[0]?.before;
        return (
          e &&
          e.queue.length === 6 &&
          state.queue.length === 6 &&
          state.rules === e.rules &&
          state.streamCursor === e.streamCursor &&
          state.canHold === e.canHold &&
          state.hold === e.hold &&
          JSON.stringify(state.board) === JSON.stringify(e.board) &&
          JSON.stringify(state.active) === JSON.stringify(e.active) &&
          JSON.stringify(state.queue) === JSON.stringify(e.queue)
        );
      });
      if (matches.length !== 1) return null;
      tail = matches[0];
      conditionalActivated = true;
    } else {
      if (
        !previous?.projectedPC ||
        !previous.proof ||
        previous.proof.length < 2
      )
        return null;
      tail = previous.proof.slice(1);
    }
    const expected = tail[0].before;
    if (
      state.rules !== expected.rules ||
      JSON.stringify(state.board) !== JSON.stringify(expected.board) ||
      state.hold !== expected.hold ||
      JSON.stringify(state.active) !== JSON.stringify(expected.active) ||
      expected.queue.some((p, i) => state.queue[i] !== p)
    )
      return null;
    let current = request(state, score).state,
      proof = [];
    for (const step of tail) {
      const r = R.replay(current, step.actions);
      if (
        !r.valid ||
        r.events.length !== 1 ||
        r.state.topOut ||
        ['type', 'x', 'y', 'rotation'].some(
          (k) => r.events[0].target[k] !== step.target[k],
        )
      )
        return null;
      proof.push({ ...step, before: current, after: r.state });
      current = r.state;
    }
    if (
      score.failed ||
      score.cycleLocks + proof.length !== 10 ||
      score.cycleLines +
        proof.reduce((n, p) => n + p.after.lastEvent.lines, 0) !==
        4 ||
      !empty(current.board)
    )
      return null;
    return {
      kind: 'supported',
      target: proof[0].target,
      actions: proof[0].actions,
      proof,
      projectedPC: true,
      provedDepth: proof.length,
      retained: true,
      conditionalActivated,
      attempts: 0,
      nativeWork: 0,
      depth: proof.length,
      capped: false,
    };
  }
  function validates(state, a, score) {
    if (a?.kind === 'reveal')
      return (
        !state.hold &&
        a.actions?.join() === 'HOLD' &&
        R.move(state, 'HOLD') !== state
      );
    if (
      a?.kind !== 'supported' ||
      !Array.isArray(a.actions) ||
      a.actions.at(-1) !== 'HD'
    )
      return false;
    const r = R.replay(state, a.actions);
    return (
      r.valid &&
      r.events.length === 1 &&
      !r.state.topOut &&
      ['type', 'x', 'y', 'rotation'].every(
        (k) => r.state.lastEvent.target[k] === a.target?.[k],
      ) &&
      r.state.lastEvent.lines + score.cycleLines <= 4 &&
      (!empty(r.state.board) ||
        (score.cycleLocks + 1 === 10 &&
          score.cycleLines + r.state.lastEvent.lines === 4))
    );
  }
  const api = {
    limits,
    request,
    decide,
    validates,
    follow,
    empty,
    advance: () => null,
  };
  if (typeof module === 'object') module.exports = api;
  else root.PCCoach = api;
})(globalThis);
