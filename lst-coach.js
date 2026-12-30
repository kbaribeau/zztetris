/* LST strategy. Number columns from the narrow side, and rows up from zero.
 * The drawing host owns the bags. Here we use only the public hand. */
(function (root) {
  'use strict';
  const common = typeof module === 'object',
    R = common ? require('./st-rules.js') : root.STRules;
  const limits = Object.freeze({
    width: 180,
    openingWidth: 700,
    repairWidth: 260,
    maxAttempts: 150000,
    maxNativeNodes: 24000,
    ms: 5000,
  });
  const reflect = { I: 'I', O: 'O', T: 'T', J: 'L', L: 'J', S: 'Z', Z: 'S' };
  const mirror = (t, flip) => (flip ? reflect[t] : t);
  const full = (e) => e.type === 'T' && e.lines === 2 && e.spin === 'full';
  function shapes(type) {
    const out = [],
      seen = new Set();
    for (let rotation = 0; rotation < 4; rotation++) {
      const raw = R.cells({ type, x: 0, y: 0, rotation });
      const x0 = Math.min(...raw.map((p) => p[0])),
        y0 = Math.max(...raw.map((p) => p[1]));
      const cells = raw.map(([x, y]) => [x - x0, y0 - y]),
        id = cells.join('/');
      if (seen.has(id)) continue;
      seen.add(id);
      const width = 1 + Math.max(...cells.map((p) => p[0]));
      const low = [],
        high = [];
      for (let x = 0; x < width; x++) {
        const ys = cells.filter(([a]) => a === x).map((p) => p[1]);
        low.push(Math.min(...ys));
        high.push(Math.max(...ys) + 1);
      }
      out.push({ cells, low, high, width });
    }
    return out;
  }
  const placements = Object.fromEntries(
    [...'IJLOSZ'].map((t) => [t, shapes(t)]),
  );
  // Canonical columns (zero-based): 0–1 narrow, 2 open, 3 shoulder,
  // 4–9 wide. Mirror both the cells and the identities for J/Z.
  // Return 0 for awaiting the hook or zigzag, 1 for one built, 2 for
  // two built, 3 for a raised shoulder that still needs its O platform.
  function side(n) {
    const [a, b] = n.h,
      m = n.floor;
    if (!n.zig && a === m - 2 && b === m - 2 && n.h[3] >= m) return 3;
    if (a === m && b === m - Number(n.zig)) return 0;
    if (a === m + (n.zig ? 2 : 3) && b === m + 1) return 1;
    if (a === m + 5 && b === m + (n.zig ? 3 : 4)) return 2;
    return -1;
  }
  // Each hook double advances the floor by one row, each I quad
  // lowers it by four. Recover any two-row O lifts from actual cells.
  function read(board, flip, doubles, quads, otherLines) {
    const zig = !!(doubles % 2),
      base = Math.ceil(doubles / 2) - 4 * quads - otherLines;
    for (
      let floor = base < 0 ? Math.abs(base % 2) : base;
      floor <= 20;
      floor += 2
    ) {
      const shape = match(board, flip, zig, floor);
      if (shape) return shape;
    }
  }
  function match(board, flip, zig, floor) {
    const h = [];
    let gap = null;

    for (let x = 0; x < 10; x++) {
      const i = flip ? 9 - x : x;
      let y = board.findIndex((r) => r[i] !== '.');
      const level = y < 0 ? 0 : 40 - y;
      if (level > 20 || (x === 2 && level)) return;
      h.push(level);
      for (let j = 0; j < level; j++) {
        const empty = board[39 - j][i] === '.';
        if (empty && x >= 4 && !gap) {
          gap = { x, y: j };
          continue;
        }
        if (empty !== ((x === 1 || x === 3) && j === floor + 1)) return;
      }
    }
    const n = { h, flip, floor, zig, gap };
    if (
      side(n) < 0 ||
      h[3] > floor + (zig ? 5 : 4) ||
      (h[1] > floor + 1 && h[3] > floor + 1)
    )
      return;
    return n;
  }
  // A tall zigzag roof needs a matching O immediately after the spin.
  // Both must appear in the checked public path before we offer a move.
  function platform(n) {
    return n.zig && n.h[3] > n.floor + 3;
  }
  function unpaid(n) {
    return !!n.gap || platform(n) || side(n) === 3;
  }
  function ready(n) {
    const m = n.floor,
      h = n.h;
    if (n.gap || h[1] <= m || h[3] <= m) return false;
    if (h[1] === m + 1 && h[3] === m + 1) return false;
    for (let x = 4; x < 10; x++) if (h[x] < m + 2) return false;
    return true;
  }
  const leftL = [
    [0, 0],
    [1, 0],
    [0, 1],
    [0, 2],
  ];
  const leftS = [
    [1, 0],
    [0, 1],
    [1, 1],
    [0, 2],
  ];
  const spin = [
    [1, 1],
    [2, 1],
    [3, 1],
    [2, 0],
  ];
  const quad = [
    [0, 0],
    [0, 1],
    [0, 2],
    [0, 3],
  ];
  function expand(n, piece, send, work) {
    const t = mirror(piece, n.flip),
      m = n.floor,
      h = n.h;
    if (side(n) === 3) {
      if (t === 'O') {
        const H = h.slice();
        H[0] = H[1] = m;
        send(H, m, false, 'lift', placements.O[0].cells, 0, m - 2);
      }
      return;
    }
    if (t === 'T') {
      if (ready(n))
        send(
          h.map((a, x) => (x === 2 ? 0 : a === m + 1 ? a - 1 : a - 2)),
          m + Number(!n.zig) + 2 * Number(platform(n)),
          !n.zig,
          'double',
          spin,
          0,
          m,
        );
      return;
    }
    if (!n.gap && t === 'I' && m >= 4 && h.every((v, i) => i === 2 || v >= 4))
      send(
        h.map((v, i) => (i === 2 ? 0 : v - 4)),
        m - 4,
        n.zig,
        'quad',
        quad,
        2,
        0,
      );
    const s = side(n);
    if (
      !n.zig &&
      s === 0 &&
      t === 'O' &&
      h[3] <= m + 1 &&
      h[4] >= m + 2 &&
      m <= 15
    ) {
      const H = h.slice();
      H[0] = H[1] = m + 2;
      send(H, m + 2, n.zig, 'lift', placements.O[0].cells, 0, m);
    }
    if (
      s < 2 &&
      t === ((s === 0) !== n.zig ? 'L' : 'S') &&
      (s !== 1 || h[3] <= m + 1)
    ) {
      const H = h.slice(),
        y = s === 0 ? m - Number(n.zig) : m + 2;
      H[0] = s === 1 ? m + 5 : m + (n.zig ? 2 : 3);
      H[1] = s === 1 ? m + (n.zig ? 3 : 4) : m + 1;
      if (H[0] <= 20)
        send(H, m, n.zig, 'narrow', t === 'L' ? leftL : leftS, 0, y);
    }
    for (const p of placements[t]) {
      outer: for (let x = 3; x <= 10 - p.width; x++) {
        if (work.attempts === limits.maxAttempts) {
          work.capped = true;
          return;
        }
        work.attempts++;
        // A repaired one-cell gap may lie only at an outer end of a wide piece.
        const edge = x === 3,
          start = h[x] + Number(edge && h[x] === m + 1),
          idx = n.gap ? n.gap.x - x : -1;
        const tuck =
          idx >= 0 && idx < p.width && p.high[idx] - p.low[idx] === 1;
        if (tuck) {
          const y = n.gap.y - p.low[idx];
          let ok = y >= 0;
          for (let j = 0; j < p.width && ok; j++) {
            if (j === idx) continue;
            ok =
              y + p.low[j] === (j === 0 ? start : h[x + j]) &&
              y + p.high[j] <= 20;
          }
          if (
            edge &&
            ((start < m + 1 && y + p.high[0] > m + 1) ||
              y + p.high[0] > m + (n.zig ? 5 : 4) ||
              (y + p.high[0] > m + 1 && h[1] > m + 1))
          )
            ok = false;
          if (ok) {
            const H = h.slice();
            for (let j = 0; j < p.width; j++)
              if (j !== idx) H[x + j] = y + p.high[j];
            send(H, m, n.zig, 'tuck', p.cells, x, y, null);
          }
        }
        let y = start - p.low[0];
        for (let j = 1; j < p.width; j++) y = Math.max(y, h[x + j] - p.low[j]);
        if (y < 0) continue;
        const end = y + p.high[0];
        if (
          edge &&
          ((p.width === 1 && start !== h[x]) ||
            y + p.low[0] !== start ||
            (start < m + 1 && end > m + 1) ||
            end > m + (n.zig ? 5 : 4) ||
            (end > m + 1 && h[1] > m + 1))
        )
          continue;
        let gap = n.gap;
        for (let j = 0; j < p.width; j++) {
          if (y + p.high[j] > 20) continue outer;
          const need = y + p.low[j] - (j === 0 ? start : h[x + j]);
          if (need === 0) continue;
          if (!work.allowGap || gap || need !== 1 || (j > 0 && j < p.width - 1))
            continue outer;
          gap = { x: x + j, y: h[x + j] };
        }
        const H = h.slice();
        for (let j = 0; j < p.width; j++) H[x + j] = y + p.high[j];
        send(
          H,
          m,
          n.zig,
          gap !== n.gap ? 'bridge' : edge && start === m + 2 ? 'roof' : 'wide',
          p.cells,
          x,
          y,
          gap,
        );
      }
    }
  }
  function obstructed(n) {
    return n.h[3] < n.floor + 1 && n.h[4] > n.floor && n.gap?.x !== 4;
  }
  // Assess the narrow build and the heights left beside the channel.
  function rank(n) {
    const { floor: m, h } = n;
    let peak = 0,
      rough = 0,
      missing = 0,
      pits = 0;
    for (let i = 4; i < 10; i++) {
      const a = h[i];
      peak = Math.max(peak, a);
      if (i > 4) rough += Math.abs(a - h[i - 1]);
      const dip = Math.max(
        0,
        (i === 9 ? h[i - 1] : i === 4 ? h[5] : Math.min(h[i - 1], h[i + 1])) -
          a -
          2,
      );
      pits += dip * dip;
      missing += Math.max(0, m + 2 - a);
    }
    const narrow = side(n),
      hasRoof = h[1] > m + 1 || h[3] > m + 1;
    const blocked = obstructed(n);
    const edge = Math.max(0, m + 1 - h[3]),
      deep = Math.max(0, h[4] - h[3] - 2);
    // Price the next shoulder after the spin, even when T is still held.
    // Clearing rows m,m+1 leaves just the filled lower cell on an open lip.
    const futureFloor = m + Number(!n.zig) + 2 * Number(platform(n));
    const futureLip = h[3] === m + 1 ? m : h[3] - 2;
    // If the open shoulder has already lost contact with the wide side,
    // a narrow roof can still score but cuts off the next rebuild.
    const trapped =
      h[3] >= m + 1 &&
      futureLip < futureFloor + 1 &&
      h[4] > futureFloor + 2 &&
      n.gap?.x !== 4;
    return (
      -Number(trapped) * 180 -
      Number(blocked) * 240 -
      Number(!!n.gap) * 6 +
      n.scored * 1000 +
      n.quads * 120 +
      (ready(n) ? 80 : 0) +
      narrow * 8 +
      Number(hasRoof) * 12 -
      edge * 10 -
      missing * 3 -
      rough * 1.6 -
      pits * 4 -
      peak * 2 -
      deep * deep * 3 -
      (n.hold === 'T' ? 0 : 1) -
      n.swaps * 0.12
    );
  }
  function mapCells(n) {
    const p = n.step;
    return p.cells.map(([dx, dy]) => [
      n.flip ? 9 - p.x - dx : p.x + dx,
      39 - p.y - dy,
    ]);
  }
  function steps(n) {
    const path = [];
    for (let u = n; u.prev; u = u.prev) path.push(u);
    return path.reverse();
  }
  function prove(state, n, work) {
    let s = state,
      first;
    const path = [];
    for (const u of steps(n)) {
      if (work.visited >= limits.maxNativeNodes || Date.now() >= work.until)
        return;
      const z = u.step;
      if (z.swap) s = R.move(s, 'HOLD');
      if (s.topOut || s.active?.type !== z.type) return;
      const target = { type: z.type, cells: mapCells(u) };
      if (z.role === 'double') target.spin = 'full';
      const check = R.targetedPlacements(s, [target], {
        allowHold: false,
        maxNodes: limits.maxNativeNodes - work.visited,
        deadline: work.until,
      });
      work.visited += check.visited;
      const found = check.placements[0];
      if (!found) return;
      const { event: e } = found;
      if (
        e.topOut ||
        (e.type === 'T' && !full(e)) ||
        e.lines !== (z.role === 'double' ? 2 : z.role === 'quad' ? 4 : 0)
      )
        return;
      s = found.state;
      // Reject drift between the compact search representation and the real board.
      const actual = match(s.board, u.flip, u.zig, u.floor);
      if (
        !actual ||
        actual.h.some((v, x) => v !== u.h[x]) ||
        actual.gap?.x !== u.gap?.x ||
        actual.gap?.y !== u.gap?.y
      )
        return;
      const actions = [...(z.swap ? ['HOLD'] : []), ...found.witness];
      path.push(actions);
      if (!first)
        first = {
          kind: 'supported',
          target: e.target,
          actions,
          path,
          role: z.role,
          flip: n.flip,
          phase: u.prev.zig ? 'zigzag' : 'hook',
          lines: e.lines,
        };
    }
    return first;
  }
  function attempt(state, progress, allowGap, work) {
    const { doubles = 0, quads = 0 } = progress;
    work.allowGap = allowGap;
    work.depth = 0;
    const fail = (reason) => ({ kind: 'abstain', reason, work });
    if (
      state.topOut ||
      !state.active ||
      state.rules !== R.PROFILE.id ||
      state.queue.length !== 6 ||
      R.validate(state).length
    )
      return fail('state');
    const seq = [state.active.type, ...state.queue],
      limit = state.hold ? 7 : 6;
    let beam = [];
    for (const flip of [false, true]) {
      const shape = read(
        state.board,
        flip,
        doubles,
        quads,
        progress.otherLines,
      );
      if (shape)
        beam.push({
          ...shape,
          hold: state.hold,
          i: 0,
          scored: 0,
          quads: 0,
          swaps: 0,
        });
    }
    if (!beam.length) return fail('shape');
    const levels = [];
    for (let ply = 0; ply < limit; ply++) {
      const layer = new Map();
      for (const p of beam) {
        if (Date.now() >= work.until) return fail('clock');
        for (const swap of [false, true]) {
          const active = seq[p.i],
            type = swap ? p.hold || seq[p.i + 1] : active;
          if (!type || (swap && p.hold === active)) continue;
          const hold = swap ? active : p.hold,
            i = p.i + 1 + Number(swap && !p.hold);
          expand(
            p,
            type,
            (h, floor, zig, role, cells, x, y, gap = p.gap) => {
              const child = {
                earlyHook: p.earlyHook ?? role === 'narrow',
                gap,
                h,
                floor,
                zig,
                hold,
                i,
                flip: p.flip,
                scored: p.scored + Number(role === 'double'),
                quads: p.quads + Number(role === 'quad'),
                swaps: p.swaps + Number(swap),
                step: { type, swap, role, cells, x, y },
                prev: p,
              };
              const id = [
                Number(p.flip),
                i,
                hold,
                floor,
                Number(zig),
                gap?.x,
                gap?.y,
                ...h,
              ].join('/');
              if (layer.has(id) && layer.get(id).swaps <= child.swaps) return;
              const need = mirror(zig ? 'S' : 'L', p.flip);
              const missing =
                side(child) === 0 && hold !== need && !seq.includes(need, i);
              child.rank = rank(child) - (missing ? 125 : 0);
              if (
                !doubles &&
                !child.scored &&
                child.hold === 'T' &&
                ready(child)
              ) {
                if (child.earlyHook && side(child) === 2) child.rank += 8;
                // With Hold occupied and T still in preview there is no free reveal.
                // Price the shoulder cells the projected spin would leave unfilled.
                if (
                  state.hold &&
                  state.hold !== 'T' &&
                  state.active.type !== 'T'
                ) {
                  const nextLip = h[3] === floor + 1 ? floor : h[3] - 2;
                  child.rank -= Math.max(0, floor + 2 - nextLip) * 10;
                }
              }
              layer.set(id, child);
            },
            work,
          );
          if (work.capped) return fail('attempts');
        }
      }
      if (!layer.size) break;
      beam = [...layer.values()]
        .sort((a, b) => b.rank - a.rank)
        .slice(
          0,
          allowGap
            ? doubles === 0
              ? limits.openingWidth
              : limits.repairWidth
            : limits.width,
        );
      work.depth = ply + 1;
      levels.push(beam);
    }
    // Prefer a checked continuation that uses the whole visible hand.
    // Neither a tuck nor an extra-high roof may be left outstanding.
    for (const layer of levels.reverse()) {
      for (const p of layer) {
        if (unpaid(p)) continue;
        const a = prove(state, p, work);
        if (Date.now() >= work.until) return fail('clock');
        if (a)
          return {
            ...a,
            work: { ...work },
            value: p.rank,
            blocked: obstructed(p),
            pending: p.hold === 'T' && ready(p),
            length: a.path.length,
            expect: p.scored,
          };
        if (work.visited >= limits.maxNativeNodes) return fail('movement');
      }
    }
    return fail('unsupported');
  }
  function search(s, p = {}) {
    const work = {
      until: Date.now() + limits.ms,
      attempts: 0,
      visited: 0,
      depth: 0,
    };
    const a = attempt(s, p, false, work);
    const visibleT = [s.active?.type, s.hold, ...s.queue].includes('T');
    if (
      visibleT &&
      ((a.kind === 'abstain' && a.reason === 'unsupported') ||
        (a.kind === 'supported' &&
          (a.length < (s.hold ? 7 : 6) ||
            a.blocked ||
            (!a.expect && !a.pending))))
    ) {
      // The optional tuck search spends the same decision budget. A failed
      // repair never discards the checked ordinary continuation.
      const b = attempt(s, p, true, work);
      if (
        b.kind === 'supported' &&
        (a.kind !== 'supported' ||
          b.expect > a.expect ||
          (b.expect === a.expect &&
            ((b.pending && !a.pending) ||
              b.length > a.length ||
              (b.length === a.length && b.value > a.value + 100))))
      )
        return b;
      if (a.kind !== 'supported') return b;
      a.work = {
        ...work,
        depth: a.work.depth,
        allowGap: false,
        tried: true,
        repairStop: b.reason ?? null,
      };
    }
    return a;
  }
  // Only the current board, movement facts, Hold, six previews and public
  // counters cross the boundary. Never send the host stream or future bags.
  function request(s, { doubles = 0, quads = 0, otherLines = 0 } = {}) {
    const { board, active, hold, canHold, topOut, rules } = s;
    return {
      state: R.createState({
        board,
        active,
        hold,
        canHold,
        topOut,
        rules,
        queue: s.queue.slice(0, 6),
      }),
      progress: { doubles, quads, otherLines },
    };
  }
  function decide(s, progress = {}) {
    const q = request(s, progress);
    if (
      Object.values(q.progress).some((x) => !Number.isSafeInteger(x) || x < 0)
    )
      return { kind: 'abstain', reason: 'state' };
    const a = search(q.state, q.progress);
    const { until, ...work } = a.work;
    // A normal first Hold reveals one real piece. Return the swap as its
    // own decision. Never use a forecast of that piece to choose a landing.
    if (
      a.kind === 'supported' &&
      !q.state.hold &&
      !q.progress.doubles &&
      !a.pending &&
      !a.expect &&
      q.state.board.every((row) => row === '..........')
    )
      return { kind: 'reveal', actions: ['HOLD'], work };
    if (a.kind !== 'supported') return { kind: a.kind, reason: a.reason, work };
    const { kind, target, actions, role, flip, phase, lines, path, expect } = a;
    return {
      kind,
      target,
      actions,
      role,
      flip,
      phase,
      lines,
      path,
      expect,
      work,
    };
  }
  function matches(e, a) {
    return (
      !e.topOut &&
      e.lines === a.lines &&
      e.type === a.target.type &&
      e.target.rotation === a.target.rotation &&
      e.target.x === a.target.x &&
      e.target.y === a.target.y
    );
  }
  function legal(e) {
    return !e.topOut && (e.type !== 'T' || full(e));
  }
  function validates(state, a, progress) {
    const input = request(state, progress);
    state = input.state;
    if (
      state.rules !== R.PROFILE.id ||
      state.topOut ||
      !state.active ||
      state.queue.length !== 6 ||
      R.validate(state).length
    )
      return false;
    if (a?.kind === 'reveal') {
      if (
        state.hold ||
        !Array.isArray(a.actions) ||
        a.actions.length !== 1 ||
        a.actions[0] !== 'HOLD' ||
        !state.board.every((row) => row === '..........')
      )
        return false;
      const swap = R.move(state, 'HOLD');
      return swap !== state && !swap.topOut && swap.hold === state.active.type;
    }
    if (
      a?.kind !== 'supported' ||
      !a.target ||
      !Array.isArray(a.actions) ||
      !Array.isArray(a.path) ||
      a.path.length < 1 ||
      a.path.length > 7 ||
      a.actions.length !== a.path[0]?.length ||
      a.actions.some((act, i) => act !== a.path[0][i])
    )
      return false;
    let s = state,
      count = 0,
      { doubles, quads, otherLines } = input.progress;
    let pos = read(s.board, a.flip, doubles, quads, otherLines);
    if (!pos || a.phase !== (pos.zig ? 'zigzag' : 'hook')) return false;
    for (let i = 0; i < a.path.length; i++) {
      const actions = a.path[i];
      if (
        !Array.isArray(actions) ||
        actions.at(-1) !== 'HD' ||
        actions.length > 150
      )
        return false;
      const r = R.replay(s, actions);
      if (
        !r.valid ||
        r.events.length !== 1 ||
        !legal(r.events[0]) ||
        (i === 0 && !matches(r.events[0], a))
      )
        return false;
      const e = r.events[0];
      if (
        side(pos) === 3 &&
        (e.type !== 'O' || e.cells.some(([x]) => (a.flip ? x < 8 : x > 1)))
      )
        return false;
      if (full(e)) count++;
      else if (e.type === 'I' && e.lines === 4) quads++;
      else otherLines += e.lines;
      s = r.state;
      pos = read(s.board, a.flip, doubles + count, quads, otherLines);
      if (!pos) return false;
    }
    return count === a.expect && !unpaid(pos);
  }
  function advance(state, a, action, progress) {
    if (a?.kind !== 'supported' || action === 'HD') return;
    const check = (actions) => {
      const candidate = { ...a, actions, path: [actions, ...a.path.slice(1)] };
      return validates(state, candidate, progress) ? candidate : null;
    };
    if (action === a.actions[0]) return check(a.actions.slice(1));
    if (action === 'HOLD') return;
    // Try the same landing from the actual pose. If the player has moved
    // beyond it, fall back to a fresh request. No relocation or forced spin.
    const target = { ...a.target };
    if (target.type === 'T') target.spin = 'full';
    const swap = a.actions[0] === 'HOLD',
      q = swap ? R.move(state, 'HOLD') : state;
    const p = R.targetedPlacements(q, [target], {
      allowHold: false,
      maxNodes: 1800,
      deadline: Date.now() + 20,
    }).placements[0];
    if (p) return check(swap ? ['HOLD', ...p.witness] : p.witness);
  }
  const api = Object.freeze({
    limits,
    full,
    request,
    decide,
    validates,
    advance,
  });
  if (common) module.exports = api;
  else root.LstCoach = api;
})(globalThis);
