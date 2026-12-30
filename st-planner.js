/* Milestone-one finite-information coach. No fixture IDs, seeds or hidden queues. */
(function (root, factory) {
  const api =
    typeof module === 'object' && module.exports
      ? factory(
          require('./st-rules.js'),
          require('./st-bag.js'),
          require('./st-structure.js'),
          require('./st-paired-repair.js'),
          require('./st-access.js'),
          require('./st-pattern-history.js'),
          require('./st-left-foundation.js'),
          require('./st-obligation-resources.js'),
          require('./st-left-context.js'),
          require('./st-midgame-coaches.js'),
          require('./st-reset-coach.js'),
          require('./st-handoff-continuity.js'),
          require('./st-resource-provider.js'),
          require('./st-plan-continuity.js'),
          require('./st-left-routes.js'),
        )
      : factory(
          root.STRules,
          root.STBag,
          root.STStructure,
          root.STPairedRepair,
          root.STAccess,
          root.STPatternHistory,
          root.STLeftFoundation,
          root.STObligationResources,
          root.STLeftContext,
          root.STMidgameCoaches,
          root.STResetCoach,
          root.STHandoffContinuity,
          root.STResourceProvider,
          root.STPlanContinuity,
          root.STLeftRoutes,
        );
  if (typeof module === 'object' && module.exports) module.exports = api;
  else root.STPlanner = api;
})(
  typeof globalThis !== 'undefined' ? globalThis : this,
  function (R, B, S, X, A, H, Y, M, L, C, Reset, HC, Provider, PC, LR) {
    'use strict';
    // Classic scripts capture dependencies at initialization. A mixed asset set
    // must fail explicitly rather than crashing later or silently dropping lookups.
    if (!LR || typeof LR.prepare !== 'function')
      throw new Error(
        'ST planner dependency STLeftRoutes.prepare is unavailable. Update the checkout/site and reload the ST lab to load matching assets.',
      );
    const coaches = C.create(L);
    const clone = (x) => JSON.parse(JSON.stringify(x));
    // Synchronous request-local diagnostics; never re-run lookup for presentation.
    // Nested/future-position searches cannot contribute routes for another board.
    let lookupDiagnostics = null;
    function withLookupDiagnostics(raw, run) {
      if (lookupDiagnostics) return run();
      let origin, originRevision;
      try {
        const current = observe(raw);
        origin = JSON.stringify(current);
        originRevision = current.revision;
      } catch {
        return run();
      }
      const collector = { origin, queries: [], routes: [] };
      lookupDiagnostics = collector;
      try {
        const result = run();
        result.lookupContinuations = {
          originRevision,
          status: collector.queries.length ? 'queried' : 'not-queried',
          queries: collector.queries,
          routes: collector.routes,
          claim:
            'Retrieved lookup matches, not verified legal or selected continuations.',
        };
        return result;
      } finally {
        lookupDiagnostics = null;
      }
    }
    function recordLookup(raw, prepared) {
      const c = lookupDiagnostics;
      if (!c || JSON.stringify(observe(raw)) !== c.origin) return;
      c.queries.push({ ...prepared.stats, contour: prepared.query.contour });
      for (const route of prepared.routes)
        if (!c.routes.some((r) => r.id === route.id))
          c.routes.push(clone(route));
    }

    // Node annotations may be copied; immutable finite Resources keep their
    // locally established route identity rather than being reimported as facts.
    const cloneNode = (n) => ({
      ...clone({ ...n, resources: null }),
      resources: n.resources,
    });
    // Ordinary midgame assigns Right (columns 8–10) to Z, T and I. Inspect the
    // actual lock, including HOLD and boundary-crossing minos; existing board
    // colors, target origins and claimed region/repair labels are not authority.
    function ordinaryRightEligible(event) {
      return (
        S.rightIFloorAllowed(event) &&
        (!event.cells.some(([x]) => x >= 7) ||
          ['Z', 'T', 'I'].includes(event.type))
      );
    }
    // Within one parent, a movement witness establishes reachability rather than a
    // separate strategic choice. Keep one exact, replayable representative of each
    // lock outcome. HOLD count retains subject identity even when piece letters
    // match; spin and resulting supply are outcomes, not path bookkeeping.
    // The public rules enumerator and exact-target/cached queries stay unchanged.
    function ordinaryPlacementOutcomeKey(p) {
      const e = p.event,
        s = p.state,
        cells = e.cells
          .slice()
          .sort(([ax, ay], [bx, by]) => ay - by || ax - bx);
      return JSON.stringify([
        e.type,
        cells,
        e.spin,
        e.lines,
        e.clearedRows,
        e.topOut,
        p.witness.filter((a) => a === 'HOLD').length,
        s.rules,
        s.board,
        s.active,
        s.hold,
        s.canHold,
        s.queue,
        s.streamCursor,
        s.bag ?? null,
        s.topOut,
      ]);
    }
    function ordinaryPlacementOutcomes(placements) {
      const unique = new Map();
      for (const p of placements) {
        const key = ordinaryPlacementOutcomeKey(p);
        const prior = unique.get(key);
        if (!prior || p.witness.length < prior.witness.length)
          unique.set(key, p);
      }
      return [...unique.values()];
    }
    // The shared construction presenter also serves the existing paired-T recovery.
    // Only a freshly replay-verified, Reset-eligible proof receives this private
    // scope. No serialized construction kind or caller option can exempt a route.
    const resetScoringExtension = Symbol('reset-scoring-extension'),
      pairedResetProofs = new WeakSet(),
      pairedResetScope = Symbol('paired-reset-scope'),
      pendingLStageDisabled = Symbol('pending-L-stage-disabled'),
      pendingLSelections = new WeakSet(),
      pendingLHint = Symbol('pending-L-replay-hint'),
      iAllocationGoals = Symbol('I-allocation-goals');
    function constructionPolicyOptions(advice, options) {
      return {
        ...options,
        [pairedResetScope]: pairedResetProofs.has(
          advice?.evidence?.construction,
        ),
        [pendingLStageDisabled]: Boolean(advice?.evidence?.construction),
      };
    }
    // Prepare actual input once per public request. A nested route carries its own
    // fixed root and may never reinitialize accounting at a projected endpoint.
    function resourceInput(raw, options = {}) {
      if (options.resourceInput?.facts) {
        Provider.facts(options.resourceInput);
        return options.resourceInput;
      }
      return Provider.prepare(observe(raw), options);
    }
    function withRootHoldIdentity(raw, options, run) {
      let root = null;
      try {
        const input = resourceInput(raw, options),
          facts = Provider.facts(input);
        const { active, hold } = facts.instances || {};
        const ids = [active?.id, hold?.id];
        const refs = [
          ...(facts.hangingL?.evidence || []).map((x) => x.lId),
          ...(facts.hangingS?.evidence || []).map((x) => x.sId),
        ];
        if (
          input.status === 'available' &&
          Provider.bound(raw, input) &&
          active?.type === hold?.type &&
          ids.every((id) => Number.isInteger(id) && id > 0) &&
          ids[0] !== ids[1] &&
          ids.filter((id) => refs.includes(id)).length === 1
        )
          root = observe(raw);
      } catch {
        // Keep the existing unavailable/misbound-input rejection path.
      }
      return R.withRootHoldIdentity(root, run);
    }
    function resourceSummary(raw, options = {}) {
      return resourceInput(raw, options).facts;
    }
    function resourceAvailable(raw, options = {}) {
      return resourceInput(raw, options).status === 'available';
    }
    function resourceKnown(raw, options = {}) {
      return resourceInput(raw, options).availability === 'known';
    }
    function resourceSupplied(raw, options = {}) {
      return resourceInput(raw, options).supplied;
    }
    function resourceRoot(raw, options = {}, routeOptions = {}) {
      return (
        options.resource ||
        Provider.startRoute(resourceInput(raw, options), {
          horizon: 14,
          ...routeOptions,
        })
      );
    }
    function ordinaryResourceCheck(raw, path, options = {}) {
      if (!resourceAvailable(raw, options))
        return { valid: false, reason: 'unavailable-resource-context' };
      const root = resourceRoot(raw, options);
      return M.checkPath(M.position(root), path, root);
    }
    function resourceFacts(r) {
      return {
        extraZ: r.extraZ,
        pendingCenter: r.pendingCenter,
        hangingS: r.hangingS,
        unclassifiedS: r.unclassifiedS,
        hangingL: r.hangingL,
        unclassifiedL: r.unclassifiedL,
        uncertainty: r.uncertainty,
      };
    }
    function unavailableResources(raw, reason) {
      return {
        status: 'no-supported-continuation-found',
        revision: raw?.revision ?? 0,
        target: null,
        witness: [],
        continuation: [],
        reason: 'Current resource accounting is unavailable. ' + reason,
        metrics: { nodes: 0, certifiedHorizon: 0 },
        evidence: { resourceObligations: { status: 'unavailable', reason } },
      };
    }
    function prepareResourceOptions(raw, options = {}) {
      const state = observe(raw);
      // A caller may continue a locally prepared route whose public deduction is
      // already materialized. That is not a new actual import or a new allowance.
      if (
        options.resource &&
        options.resourceInput &&
        JSON.stringify(R.createState(state)) ===
          JSON.stringify(R.createState(M.position(options.resource)))
      ) {
        const input = resourceInput(raw, options);
        if (M.rootBinding(options.resource) !== Provider.binding(input))
          throw Error(
            'Projected route differs from its prepared request root.',
          );
        return Provider.withOptions(Provider.frame(input).position, {
          ...options,
          resourceInput: input,
        });
      }
      return Provider.withOptions(state, options);
    }
    // A literal payment of an authenticated retained SL target is not new
    // unsupported construction merely because the post-clear motif is absent.
    // It cannot erase an unrelated earlier departure, manufacture a stage, or
    // forgive a lost target: exact generated geometry and actual closure agree.
    function paysRetainedSL(virtual, event, projected, next) {
      return (
        event.type === 'L' &&
        event.lines === 0 &&
        projected.pendingCenter.some(
          (p) =>
            p.family === 'SL' &&
            Number.isInteger(p.rootId) &&
            p.rootId > 0 &&
            !p.lost &&
            !next.pendingCenter.some((q) => q.rootId === p.rootId) &&
            p.alternatives.some(
              (a) =>
                a.piece === 'L' &&
                centerCellsKey(a.cells) === centerCellsKey(event.cells),
            ) &&
            S.geometry(virtual.board).center.completions.some(
              (c) =>
                S.supportedCenterCompletion(c, [p]) &&
                c.piece === 'L' &&
                centerCellsKey(c.cells) === centerCellsKey(event.cells),
            ),
        )
      );
    }
    function checkedResourceEndpoint(raw, path, options = {}) {
      if (!options.resourceInput)
        options = prepareResourceOptions(raw, options);
      const result = resourceEndpointCore(raw, path, options);
      if (options.budgetTracker)
        options.budgetTracker.nodes += result.visited || 0;
      return result;
    }
    function resourceEndpointCore(raw, path, options = {}) {
      const checked = ordinaryResourceCheck(raw, path, options);
      if (
        !checked.valid &&
        (options[pendingLStageDisabled] ||
          checked.reason !== 'center-partner-blocked-by-T-or-unseen' ||
          !M.pendingLStageEligible(checked.state, checked.resource))
      )
        return { ...checked, visited: 0 };
      let visited = 0;
      const delayedDPlans = [],
        checkedIExits = [];
      const now = options.now || (() => Date.now()),
        deadline = options.deadline ?? Infinity,
        limit = options.maxNodes ?? 45000;

      const observed = resourceSummary(raw, options);
      let centerDeparture = false,
        projected = resourceRoot(raw, options),
        virtual = M.position(projected),
        notches = H.resolve(observe(raw), options.patternHistory);
      for (const [index, step] of path.entries()) {
        const r = R.replay(virtual, step.witness);
        if (!r.valid || r.events.length !== 1)
          return {
            ...checked,
            valid: false,
            visited,
            reason: 'invalid-resource-witness',
          };
        if (
          !S.leftCenterJAllowed(
            virtual,
            { state: r.state, event: r.events[0] },
            notches,
          )
        )
          return {
            ...checked,
            valid: false,
            visited,
            reason: 'unsupported-left-center-J-intrusion',
          };
        if (!options[pairedResetScope] && !ordinaryRightEligible(r.events[0]))
          return {
            ...checked,
            valid: false,
            visited,
            reason: 'ordinary-right-requires-Z-T-I',
          };
        const phase = S.advanceNotches(
          virtual.board,
          { state: r.state, event: r.events[0] },
          notches,
        );
        if (!phase.valid)
          return {
            ...checked,
            valid: false,
            visited,
            reason: 'invalid-resource-repair-phase',
          };
        notches = phase.pattern;
        const next = M.step(
            virtual,
            { ...step, state: r.state, event: r.events[0] },
            projected,
          ),
          event = r.events[0];
        const exactSL = paysRetainedSL(virtual, event, projected, next);
        const center = S.geometry(r.state.board, { notches }).center;
        if (
          event.lines === 0 &&
          event.cells.every(([x]) => x >= 4 && x <= 6) &&
          !supportedCenterPattern(center) &&
          !exactSL
        )
          centerDeparture = true;
        projected = next;
        if (supportedCenterPattern(center)) centerDeparture = false;
        virtual = r.state;
      }
      // Retention cannot turn imported claims into an eligibility exception. An
      // exceptional intermediate Center must actually return to a supported shape
      // in this replayed visible prefix; all existing resource/access checks remain.
      if (centerDeparture)
        return {
          ...checked,
          valid: false,
          visited,
          reason: 'unsupported-center-without-executed-repair',
        };
      // Shared by fresh advice AND construction/ordinary retention. A replayed
      // construction flag cannot make an observed pre-existing obligation vanish.
      if (!resourceAvailable(raw, options))
        return {
          ...checked,
          valid: false,
          visited,
          reason: 'unverified-covered-repair-history',
        };
      const restoration = A.repairPrefix(
        M.position(resourceRoot(raw, options)),
        path,
        {
          notches: H.resolve(raw, options.patternHistory),
          initialDebt: observed.coveredRepair?.cells,
          stages: observed.center?.pending,
        },
      );
      if (!restoration.valid)
        return {
          ...checked,
          valid: false,
          visited,
          reason: 'unresolved-covered-cells',
          coveredRepair: restoration,
        };
      if (checked.resource.tCollision) {
        const access = R.tDoubleAccess(checked.state.board, {
          maxNodes: Math.max(0, limit - visited),
          deadline,
          now,
        });
        visited += access.visited;
        const replay = access.reachable
          ? R.replay(checked.state, access.witness)
          : null;
        if (
          !replay?.valid ||
          replay.events.length !== 1 ||
          replay.events[0].type !== 'T' ||
          replay.events[0].spin !== 'full' ||
          replay.events[0].lines !== 2
        )
          return {
            ...checked,
            valid: false,
            visited,
            reason: 'pending-T-collision-without-score',
          };
      }
      const repair = resourceRepair(checked.state, checked.resource, {
        ...options,
        notches,
        coveredDebt: restoration.outstandingCells,
        maxNodes: Math.min(4000, Math.max(0, limit - visited)),
        deadline,
        now,
      });
      visited += repair.visited;
      return {
        ...checked,
        valid: repair.valid === true,
        reason: repair.valid === true ? null : repair.status,
        visited,
        repair,
        delayedDPlans,
        checkedIExits,
      };
    }
    // Successful completion witnesses may be reused only inside one synchronous plan.
    // Bind the actual pose, inventory, resource identities and phase; caller evidence
    // never supplies this private cache and failed/budget-limited probes are not saved.
    const resourceRepairCache = Symbol('resource-repair-cache'),
      rightCapAdmission = Symbol('right-cap-admission'),
      supportedSLAdmission = Symbol('supported-SL-admission'),
      openingHandoffBoundary = Symbol('opening-handoff-boundary'),
      supportedMaintenanceOnly = Symbol('supported-maintenance-only'),
      contourRouteAdmission = Symbol('contour-route-admission');
    function resourceRepair(state, resource, options) {
      options = { ...options, waitingHint: options[pendingLHint] ?? null };
      const cache = options[resourceRepairCache],
        key = JSON.stringify([
          observe(state),
          M.binding(resource),
          options.notches,
          options.coveredDebt || [],
          Boolean(resource.pendingLDiverted),
          Boolean(options[pendingLStageDisabled]),
          options.waitingHint,
        ]);
      if (cache?.has(key))
        return { ...cache.get(key), visited: 0, reused: true };
      const eligible =
          !options[pendingLStageDisabled] &&
          M.pendingLStageEligible(state, resource),
        hasL = [resource.active, resource.hold, ...resource.queue].some(
          (p) => p?.type === 'L',
        );
      let proof =
        eligible && !hasL
          ? M.pendingLStage(state, resource, options)
          : M.repair(state, resource, options);
      if (
        !proof.valid &&
        eligible &&
        hasL &&
        (proof.visited || 0) < options.maxNodes
      ) {
        const extra = M.pendingLStage(state, resource, {
          ...options,
          maxNodes: Math.max(0, options.maxNodes - (proof.visited || 0)),
        });
        proof = {
          ...extra,
          visited: (proof.visited || 0) + (extra.visited || 0),
        };
      }
      if (proof.valid) cache?.set(key, proof);
      return proof;
    }
    function pendingLProof(proof) {
      return proof?.waitingStage
        ? {
            status: proof.status,
            rootId: proof.rootId,
            origin: clone(proof.origin),
            hintReplayed: proof.hintReplayed || 0,
            target: clone(proof.target),
            endpointTarget: clone(proof.endpointTarget),
            waiting: proof.path.map((p) => ({
              witness: p.witness.slice(),
              event: clone(p.event),
            })),
            publicDrawsExhausted: proof.publicDrawsExhausted,
            parkedHold: proof.parkedHold,
            arrival: 'not-established',
            scope: proof.scope,
          }
        : null;
    }

    function pendingLPresentation(
      path,
      assessment,
      construction,
      proof,
      delayedDPlans = [],
    ) {
      const result = advicePresentation(path, assessment, construction);
      if (delayedDPlans.length)
        result.reason +=
          ' A public Center completion followed by J Left has been checked for the D surface.';
      if (proof?.waitingStage)
        result.reason +=
          ' The exact Center L target remains pending; the visible intervening pieces have a checked waiting route. L arrival is not yet established.';
      return result;
    }

    function resourceBinding(raw, options = {}) {
      return M.rootBinding(resourceRoot(raw, options));
    }

    const holdCount = (p) =>
      p.holdCount ?? p.witness.filter((a) => a === 'HOLD').length;
    const holdPrompt = (p) =>
      holdCount(p) === 2 ? 'Hold twice. ' : holdCount(p) ? 'Hold once. ' : '';
    const ADVICE_SOURCES = {
      'SHOCKY-1': {
        url: 'https://docs.google.com/document/d/1oqu0zqANYqorEf3tRpWuoMQ8FIJPWCi13uJSjgjrvbA/edit',
        section: 'Chapter 1: The ST Stacking Timeline and Anatomy',
        id: 'SHOCKY-1',
        label: "Shocky's ST Stacking Guide",
        scope:
          'Defines Left as columns 1–4, Center as 5–7, Right as 8–10, Pocket as column 10, Well as column 8, and a Z covering the Pocket as capped. Supports terminology, not this checked cap-replacement sequence.',
      },
      'SHOCKY-3.1': {
        url: 'https://docs.google.com/document/d/1oqu0zqANYqorEf3tRpWuoMQ8FIJPWCi13uJSjgjrvbA/edit',
        section: 'Chapter 3.1: The Right',
        id: 'SHOCKY-3.1',
        label: "Shocky's ST Stacking Guide",
        scope:
          'Describes repeated Z-cap/T-spin-double play and I placement in Pocket/Well. Prefer the Pocket when both I placements are available. Does not certify a particular computed route.',
      },
      'SHOCKY-3.2': {
        url: 'https://docs.google.com/document/d/1oqu0zqANYqorEf3tRpWuoMQ8FIJPWCi13uJSjgjrvbA/edit',
        section: 'Chapter 3.2: The Center',
        id: 'SHOCKY-3.2',
        label: "Shocky's ST Stacking Guide",
        scope:
          'Describes SL, OJ, LO and ZJ overhang pairs. LO can leave a Hanging S; ZJ needs contextual Z accounting. ZJ can be built in either order, and placement order depends on the position. A matching shape alone does not establish whole-run piece balance.',
      },
      'SHOCKY-4': {
        url: 'https://docs.google.com/document/d/1oqu0zqANYqorEf3tRpWuoMQ8FIJPWCi13uJSjgjrvbA/edit',
        section: 'Chapter 4: The Reset',
        id: 'SHOCKY-4',
        label: "Shocky's ST Stacking Guide",
        scope:
          'Describes using two T pieces with Z pieces to rebuild Left/Center, and distinguishes mino parity from S/L parity. The project’s finite paired-T repair is not proof of a completed Reset.',
      },
      'SHOCKY-8': {
        url: 'https://docs.google.com/document/d/1oqu0zqANYqorEf3tRpWuoMQ8FIJPWCi13uJSjgjrvbA/edit',
        section:
          'Chapters 8: The Extra Z and 9: Remembering What You’ve Forgotten',
        id: 'SHOCKY-8',
        label: "Shocky's ST Stacking Guide",
        scope:
          'Discusses one Extra Z in the Midgame and observable piece-flow clues. A local cap replacement is not sufficient evidence that the historical Extra Z remains available.',
      },
      'FLAME-TETRIS': {
        url: 'https://tl.net/forum/games/175252-10000-guide-tetris-ultra-st-stacking',
        section: 'Tetrising',
        id: 'FLAME-TETRIS',
        label: "Flamewheel's ST Stacking Guide",
        scope:
          'Explains I-piece clears of right-side residue and prefers the rightmost option when both are available. Timing advice is written for timed Ultra and is not a universal survival rule.',
      },
      'FLAME-CENTER': {
        url: 'https://tl.net/forum/games/175252-10000-guide-tetris-ultra-st-stacking',
        section: 'Center Stacking',
        id: 'FLAME-CENTER',
        label: "Flamewheel's ST Stacking Guide",
        scope:
          'Explains two-piece center combinations with an open lower-right corner and a level three-wide top; capping here means finishing a combination. Its color-based piece names differ from current Guideline letters.',
      },
      'FLAME-LEFT': {
        url: 'https://tl.net/forum/games/175252-10000-guide-tetris-ultra-st-stacking',
        section: 'Left-Side Stacking',
        id: 'FLAME-LEFT',
        label: "Flamewheel's ST Stacking Guide",
        scope:
          'Describes shaped left surfaces and accommodation for awkward pieces, not a universal rule to keep all four left columns flat.',
      },
      'SHOCKY-LEFT': {
        url: 'https://docs.google.com/document/d/1oqu0zqANYqorEf3tRpWuoMQ8FIJPWCi13uJSjgjrvbA/edit',
        section:
          'Chapters 3.3: The Left; 5: The Inconvenient I Piece; 6: The Pesky O Piece',
        id: 'SHOCKY-LEFT',
        label: "Shocky's ST Stacking Guide",
        scope:
          'Normal Left is not fully flat; local O-friendly surfaces matter; horizontal I placements are exceptional.',
      },
    };

    // Presentation only: source background never supplies a move or changes ranking.
    function advicePresentation(path, assessment = {}, construction = null) {
      const first = path[0];
      if (!first)
        return { reason: 'No checked move is available.', sources: [] };
      const ids = new Set(),
        add = (...keys) => keys.forEach((k) => ids.add(k));
      const facts = first.structuralEvidence ?? {},
        center = (p) => p.event.cells.every(([x]) => x >= 4 && x < 7);
      const tsdAt = path.findIndex(
        (p) => p.event.spin === 'full' && p.event.lines === 2,
      );
      const region = [
        ...new Set(
          first.event.cells.map(([x]) =>
            x < 4
              ? 'Left (columns 1–4)'
              : x < 7
                ? 'Center (columns 5–7)'
                : 'Right (columns 8–10)',
          ),
        ),
      ].join(' / ');
      let structural = '';
      if (construction) {
        const tRepairs = path.filter(
          (p) => p.event.type === 'T' && p.event.lines === 0,
        ).length;
        if (first.event.spin === 'full' && first.event.lines === 2) {
          structural = 'Take the checked T-spin double.';
          add('SHOCKY-3.1');
        } else if (construction.kind === 'cap-deferral') {
          const capAt = path.findIndex(
            (p) => p.event.type === 'Z' && p.event.cells.some(([x]) => x >= 7),
          );
          structural =
            capAt === 0
              ? 'Place Z on the Right to restore the cap over the Pocket (column 10).'
              : `Place ${first.event.type} in the ${region} as shown.`;
          if (capAt > 0)
            structural += ` The checked sequence restores the Z cap in ${capAt + 1} placements, including this one.`;
          add('SHOCKY-1');
        } else {
          structural =
            first.event.type === 'T' && !first.event.lines
              ? tRepairs > 1
                ? `Place T in the ${region} to begin the checked paired-T mino-parity repair.`
                : `Place T in the ${region} to balance the checked pair of T placements.`
              : `Build the ${region} with ${first.event.type} as shown.`;
          if (tRepairs) add('SHOCKY-4');
          if (center(first)) add('SHOCKY-3.2', 'FLAME-CENTER');
        }
        if (construction.kind === 'left-scoring-foundation')
          structural +=
            ' This I supplies the missing Left cells in the checked Z/T scoring rows; it replaces optional preparation, not an existing cleanup I.';
        if (construction.kind === 'left-support')
          structural +=
            ' Fill the checked Left support before covering it; a distinct visible I completes the original Right preparation at the end of this finite route.';
        if (construction.kind === 'left-foundation')
          structural +=
            ' This checked pair fills the missing Left cells beside the next scoring rows; it does not yet complete the Center or prove the next score.';
        if (tsdAt > 0) {
          structural += ` This checked sequence reaches a T-spin double in ${tsdAt + 1} placements, including this one.`;
          add('SHOCKY-3.1');
        }
        structural +=
          construction.kind === 'left-scoring-foundation'
            ? ' This finite scoring construction does not certify the exposed Center motif or continued play.'
            : construction.kind === 'cap-deferral'
              ? ' This verifies a visible cap replacement, not whether an Extra Z remains available.'
              : ' This finite repair is not proof of a completed Reset.';
      } else {
        let pair = facts.pairProgress;
        // A scored first lock can expose a center-only suffix that was not the
        // original root pair. Describe its actual checked cells, without mutating
        // planner evidence or assuming preparation history from a piece letter.
        const partner = S.CENTER_PAIRS[first.event.type];
        if (
          center(first) &&
          first.event.lines === 0 &&
          partner &&
          facts.structure?.center.patternSupport === 'reference-supported'
        ) {
          const key = (cells) =>
            JSON.stringify(
              cells.slice().sort(([ax, ay], [bx, by]) => ax - bx || ay - by),
            );
          // A checked S/L completion can follow a real TSD. Translate the original
          // S's exact supported targets, never infer a different later pair or trust
          // a copied completed-in-prefix label after its L step has been removed.
          if (
            first.event.type === 'S' &&
            pair?.status === 'completed-in-checked-prefix'
          )
            pair = null;
          let alternatives = facts.structure.center.completions
            .filter(
              (c) =>
                S.centerPairCompletion(first.event.type, c) &&
                c.resultStatus === 'level' &&
                c.patternSupport === 'reference-supported',
            )
            .map((c) => c.cells);
          for (let i = 1; i < path.length; i++) {
            const next = path[i];
            if (next.event.lines) {
              if (first.event.type !== 'S') break;
              const rows = next.event.clearedRows || [];
              alternatives = alternatives
                .map((cells) =>
                  cells.map(([x, y]) => [
                    x,
                    rows.includes(y)
                      ? -1
                      : y + rows.filter((r) => r > y).length,
                  ]),
                )
                .filter((cells) => cells.every(([, y]) => y >= 0));
              continue;
            }
            if (next.event.cells.some(([x]) => x >= 4 && x < 7)) {
              if (
                center(next) &&
                next.event.type === partner &&
                alternatives.some(
                  (cells) => key(cells) === key(next.event.cells),
                )
              )
                pair = {
                  status: 'completed-in-checked-prefix',
                  step: 1,
                  orderedPieces: [first.event.type, partner],
                  completionLock: i + 1,
                };
              break;
            }
          }
        }
        if (pair?.status === 'completed-in-checked-prefix' && pair.step === 1) {
          const [a, b] = pair.orderedPieces;
          structural = `Place ${a} in the Center. ${pair.completionLock === 2 ? 'Then place ' + b : 'The checked sequence later places ' + b} to complete the ${a}/${b} overhang.`;
          add('SHOCKY-3.2', 'FLAME-CENTER');
        } else if (pair?.status === 'completed' && pair.step === 2) {
          structural = `Complete the ${pair.orderedPieces.join('/')} center overhang as shown.`;
          add('SHOCKY-3.2', 'FLAME-CENTER');
        } else if (
          facts.allocation === 'horizontal-left-I' &&
          facts.structure?.left.flat
        ) {
          structural = 'Place I across the Left as shown.';
          add('SHOCKY-LEFT', 'FLAME-LEFT');
        } else if (facts.allocation === 'center-partner-preparation') {
          structural =
            'Build the Center as shown. A completing placement has not been checked yet.';
          add('SHOCKY-3.2', 'FLAME-CENTER');
        } else if (facts.allocation === 'center-completion') {
          structural =
            new Set(facts.structure?.center.profile).size === 1
              ? 'Complete the center overhang with a level top.'
              : 'Build the Center as shown; more work is needed to finish the overhang.';
          add('SHOCKY-3.2', 'FLAME-CENTER');
        } else if (facts.allocation === 'quad-preparation') {
          structural =
            'Prepare the I-piece Tetris on the Right, keeping the Well (column 8) open.';
          add('SHOCKY-3.1', 'FLAME-TETRIS');
        } else if (facts.allocation === 'right-cap-preparation') {
          structural =
            'Rebuild the Z cap over the Pocket (column 10) as shown.';
          add('SHOCKY-1');
          const follow = path.slice(1);
          if (
            follow.length &&
            follow.every(
              (p) => !p.event.lines && p.event.cells.every(([x]) => x < 4),
            )
          )
            structural += ` Then build the Left with ${follow.map((p) => p.event.type).join(' then ')}.`;
        } else if (facts.allocation === 'left-filler') {
          structural = 'Build within the Left four columns.';
          add('SHOCKY-LEFT');
        }
        let tactical;
        if (tsdAt >= 0) {
          tactical =
            tsdAt === 0
              ? 'Take the T-spin double.'
              : `This checked sequence reaches a T-spin double in ${tsdAt + 1} placements, including this one.`;
          add('SHOCKY-3.1');
        } else {
          const quad = first.event.type === 'I' && first.event.lines === 4;
          const column = first.event.cells[0][0] + 1;
          tactical = quad
            ? `Take the Tetris in ${column === 8 ? 'the Well (column 8)' : column === 10 ? 'the Pocket (column 10)' : 'column ' + column}. `
            : first.event.lines === 0
              ? 'Place here without clearing a line. '
              : 'Place here. ';
          if (assessment.right?.entry?.status === 'reachable-if-T-available')
            tactical +=
              'At the end of this sequence, a T-spin-double entry is reachable if a T is available.';
          else if (assessment.channel?.openBelowStack) {
            tactical +=
              'At the end of this sequence, the Well (column 8) stays below the Left and Center stacks.';
            add('SHOCKY-1');
          } else
            tactical +=
              'The end position still needs rebuilding on the Right. Continued ST play is not established.';
          if (first.event.type === 'I' && first.event.lines === 4)
            add('SHOCKY-3.1', 'FLAME-TETRIS');
        }
        structural = [structural, tactical].filter(Boolean).join(' ');
      }
      if (facts.levelBaseReentry)
        structural +=
          ' This one placement restores a recognized Center pattern from the level-two base. It does not repair existing Left gaps or prove the next score.';
      const leftRepairAt = path.findIndex(
        (p) => p.structuralEvidence?.leftRepair,
      );
      if (leftRepairAt >= 0) {
        structural +=
          leftRepairAt === 0
            ? ' This J fills the checked Left deficit.'
            : ` Keep the visible J for the checked Left repair in ${leftRepairAt + 1} placements, including this one.`;
        add('SHOCKY-LEFT');
      }
      return {
        reason: holdPrompt(first) + structural,
        sources: [...ids].map((id) => ({ ...ADVICE_SOURCES[id] })),
      };
    }
    function observe(input) {
      const s = R.createState({
        rules: input.rules,
        board: input.board,
        active: input.active,
        hold: input.hold,
        canHold: input.canHold,
        queue: input.queue,
        revision: input.revision,
        streamCursor: input.streamCursor,
        topOut: input.topOut,
      });
      if (input.bag) s.bag = clone(input.bag);
      return s;
    }
    // Opening-only cavity query; independent reference tests bind both assessment
    // modes to the same top-connected sealed-air set.
    function cavityAssessment(board) {
      const air = new Uint8Array(400),
        todo = new Uint16Array(400);
      let tail = 0;
      for (let x = 0; x < 10; x++)
        if (board[0][x] === '.') {
          air[x] = 1;
          todo[tail++] = x;
        }
      // Enqueue each reachable cell once. This is the same top-connected air
      // flood, not tetromino access; marking on enqueue avoids duplicate work.
      for (let i = 0; i < tail; i++) {
        const key = todo[i],
          x = key % 10,
          y = Math.floor(key / 10);
        if (x > 0 && !air[key - 1] && board[y][x - 1] === '.') {
          air[key - 1] = 1;
          todo[tail++] = key - 1;
        }
        if (x < 9 && !air[key + 1] && board[y][x + 1] === '.') {
          air[key + 1] = 1;
          todo[tail++] = key + 1;
        }
        if (y > 0 && !air[key - 10] && board[y - 1][x] === '.') {
          air[key - 10] = 1;
          todo[tail++] = key - 10;
        }
        if (y < 39 && !air[key + 10] && board[y + 1][x] === '.') {
          air[key + 10] = 1;
          todo[tail++] = key + 10;
        }
      }
      const sealedCells = [];
      for (let x = 0; x < 10; x++)
        for (let y = 0; y < 40; y++)
          if (board[y][x] === '.' && !air[y * 10 + x]) sealedCells.push([x, y]);
      return { sealedCells };
    }
    function assess(board, { cavitiesOnly = false } = {}) {
      if (cavitiesOnly) return cavityAssessment(board);
      const heights = Array.from({ length: 10 }, (_, x) => {
        const y = board.findIndex((r) => r[x] !== '.');
        return y < 0 ? 0 : 40 - y;
      });
      // Air flood identifies sealed cavities, not every roofed cell. A T-slot under
      // an overhang can be accessible from the side and is not automatically bad.
      const { sealedCells, sealed, covered, leftSealed } = S.cavityFacts(
        board,
        heights,
      );
      const slots = [];
      for (let y = Math.max(17, 40 - Math.max(...heights) - 4); y < 39; y++)
        for (let x = 5; x < 9; x++)
          for (let rotation = 0; rotation < 4; rotation++) {
            const a = {
              type: 'T',
              x,
              y,
              rotation,
              lastRotation: {
                from: (rotation + 3) % 4,
                to: rotation,
                kickIndex: 0,
              },
            };
            if (
              !R.fits(board, a) ||
              R.fits(board, { ...a, y: y + 1 }) ||
              R.spin(board, a) === 'none'
            )
              continue;
            const cells = R.cells(a),
              rowSet = new Set(cells.map((c) => c[1]));
            let lines = 0;
            for (const ry of rowSet)
              if (
                [...board[ry]].every(
                  (v, cx) =>
                    v !== '.' ||
                    cells.some(([xx, yy]) => xx === cx && yy === ry),
                )
              )
                lines++;
            if (lines === 2)
              slots.push({ x, y, rotation, lines, access: 'geometry-only' });
          }
      const uniqueSlots = [
        ...new Map(slots.map((s) => [`${s.x},${s.y}`, s])).values(),
      ];
      const left = heights.slice(0, 4),
        center = heights.slice(4, 7),
        right = heights.slice(7);
      const roughness = left
        .slice(1)
        .reduce((n, h, i) => n + Math.abs(h - left[i]), 0);
      const maxHeight = Math.max(...heights),
        rightHeight = Math.max(...right),
        leftHeight = Math.max(...left),
        centerHeight = Math.max(...center);
      // Right-hand ST reservoir: estimate, not legality or a proof of continuation.
      const imbalance = Math.max(
        0,
        rightHeight - Math.max(leftHeight, centerHeight) + 3,
      );
      const regionImbalance = Math.max(
        0,
        Math.abs(centerHeight - leftHeight) - 4,
      );
      const partnerDeficit = center.reduce(
        (sum, h) => sum + centerHeight - h,
        0,
      );
      const establishedBase =
        leftHeight >= 2 &&
        centerHeight >= 3 &&
        heights.slice(0, 7).filter((h) => h >= 2).length >= 5;
      // Input may be between stable shapes after a checked clear. Broader admission
      // does not certify it: the returned endpoint must still satisfy strict support.
      const recoverableBase =
        establishedBase ||
        (leftHeight >= 1 &&
          centerHeight >= 5 &&
          heights.slice(0, 7).filter((h) => h >= 1).length >= 4);
      const maintenanceScope =
        recoverableBase && heights[7] < Math.max(leftHeight, centerHeight);
      const regionalSupport =
        establishedBase && heights[7] <= Math.min(leftHeight, centerHeight) - 2;
      return {
        maintenanceScope,
        regionalSupport,
        regionImbalance,
        channel: {
          column: 7,
          height: heights[7],
          openBelowStack: heights[7] <= Math.min(leftHeight, centerHeight) - 2,
        },
        heights,
        maxHeight,
        headroom: 20 - maxHeight,
        sealed,
        sealedCells,
        leftSealed,
        covered,
        damageSealed: sealed,
        damageCovered: covered,
        left: { height: leftHeight, roughness },
        center: {
          height: centerHeight,
          profile: center,
          partnerDeficit,
          partnerStatus: partnerDeficit
            ? 'unfinished-open-surface'
            : 'level-surface',
        },
        right: { height: rightHeight, slots: uniqueSlots },
        obligations: uniqueSlots
          .map((s) => ({
            kind: 'T-slot',
            demands: ['T'],
            status: 'unresolved',
            at: [s.x, s.y],
            note: 'Geometric slot; arrival and executable entry not yet proved.',
          }))
          .concat(
            partnerDeficit
              ? [
                  {
                    kind: 'center-partner',
                    demands: [],
                    openSurfaceCells: partnerDeficit,
                    status: 'unresolved',
                    note: 'Uneven center surface, not a requirement to fill every gap; compatible piece identity must be established by a checked continuation, not guessed from a silhouette.',
                  },
                ]
              : [],
          ),
        estimate:
          -leftSealed * 12 -
          (sealed - leftSealed) * 2 -
          covered -
          roughness * 1.3 -
          imbalance * 4 -
          regionImbalance * 4 -
          maxHeight * 0.3,
        assumptions: [
          'Structural estimates are heuristic; only the returned input prefix is verified.',
        ],
      };
    }
    // Full assessment depends only on the raw board and the fixed full mode. Phase,
    // supply and mutable candidate annotations are added later and are not cached.
    // A reader belongs to one planCore invocation, including a separate reader for
    // nested plans. Never expose its pristine bases to callers or keep it globally.
    function createAssessmentReader(read = assess) {
      const cache = new Map();
      const copy = (value) => {
        if (Array.isArray(value)) return value.map(copy);
        if (value && typeof value === 'object') {
          const out = {};
          for (const key of Object.keys(value)) out[key] = copy(value[key]);
          return out;
        }
        return value;
      };
      return (board) => {
        const key = 'full:' + board.join('');
        let base = cache.get(key);
        if (base === undefined) {
          base = read(board);
          if (cache.size >= 256) cache.delete(cache.keys().next().value);
        } else cache.delete(key);
        cache.set(key, base);
        // Preserve numeric identity (including -0); JSON cloning would change it.
        return copy(base);
      };
    }
    const cavityRepairDebt = S.cavityRepairDebt;
    const centerCellsKey = (cells) =>
      JSON.stringify(
        cells.slice().sort(([ax, ay], [bx, by]) => ax - bx || ay - by),
      );
    // A recognized J landing repairs an existing deep Left deficit. Geometry is
    // only the target: the caller must replay its actual public piece identity.
    function leftRepairStep(before, p, resource) {
      const e = p.event;
      if (e.type !== 'J' || e.lines || !e.cells.every(([x]) => x < 4))
        return null;
      const piece = resource && placedResource(resource, p.witness || []);
      if (!Number.isInteger(piece?.id) || piece.id <= 0) return null;
      const geometry = S.geometry(before.board).left,
        target = geometry.completions.find(
          (c) =>
            c.piece === 'J' &&
            c.resultStatus === 'partial-repair' &&
            centerCellsKey(c.cells) === centerCellsKey(e.cells),
        );
      return target
        ? {
            pieceId: piece.id,
            piece: 'J',
            cells: clone(target.cells),
            beforeProfile: geometry.profile.slice(),
            resultProfile: target.resultProfile.slice(),
          }
        : null;
    }
    // A checked allocation may carry an exact already-observed Hanging S job.
    // Like the J repair label, this is rederived from actual identity and cells;
    // serialized labels never manufacture permission or a new hanging obligation.
    function hangingSAccommodationStep(p, resource) {
      const event = p.event,
        piece = resource && placedResource(resource, p.witness || []);
      return event.type === 'S' &&
        !event.lines &&
        event.cells.every(([x]) => x < 4) &&
        piece?.id > 0 &&
        resource.hangingS.some((q) => q.id === piece.id)
        ? { pieceId: piece.id, piece: 'S', cells: clone(event.cells) }
        : null;
    }
    function hangingSGoalKeys(path) {
      let rows = Array.from({ length: 40 }, (_, y) => y);
      const keys = [];
      for (const p of path) {
        const g = p.structuralEvidence?.hangingSAccommodation;
        if (
          g?.piece === 'S' &&
          Number.isInteger(g.pieceId) &&
          g.pieceId > 0 &&
          Array.isArray(g.cells) &&
          g.cells.length === 4 &&
          g.cells.every(
            (c) =>
              Array.isArray(c) &&
              c.length === 2 &&
              Number.isInteger(c[0]) &&
              c[0] >= 0 &&
              c[0] < 4 &&
              Number.isInteger(c[1]) &&
              rows[c[1]] != null,
          )
        )
          keys.push(
            g.pieceId +
              ':' +
              centerCellsKey(g.cells.map(([x, y]) => [x, rows[y]])),
          );
        const cleared = p.event.clearedRows || [];
        rows = [
          ...Array(cleared.length).fill(null),
          ...rows.filter((_, y) => !cleared.includes(y)),
        ];
      }
      return keys;
    }
    // A vertical I fills the open floor between three pairs of side cells.
    // Check the actual rows, including the left wall.
    function leftWellColumn(board, event) {
      const x = event.cells[0][0];
      if (
        event.type !== 'I' ||
        event.lines ||
        x >= 4 ||
        !event.cells.every(([col]) => col === x)
      )
        return null;
      const y = Math.max(...event.cells.map(([, row]) => row));
      if (
        y < 2 ||
        (y + 1 < board.length && board[y + 1][x] === '.') ||
        board.slice(0, y + 1).some((r) => r[x] !== '.')
      )
        return null;
      for (let j = y; j >= y - 2; j--) {
        if ((x && board[j][x - 1] === '.') || board[j][x + 1] === '.')
          return null;
      }
      return x;
    }

    function leftRepairKeys(path) {
      let rows = Array.from({ length: 40 }, (_, y) => y);
      const keys = [];
      for (const p of path) {
        const g = p.structuralEvidence?.leftRepair;
        if (
          g?.piece === 'J' &&
          Number.isInteger(g.pieceId) &&
          g.pieceId > 0 &&
          Array.isArray(g.cells) &&
          g.cells.length === 4 &&
          g.cells.every(
            (c) =>
              Array.isArray(c) &&
              c.length === 2 &&
              Number.isInteger(c[0]) &&
              c[0] >= 0 &&
              c[0] < 4 &&
              Number.isInteger(c[1]) &&
              rows[c[1]] != null,
          )
        )
          keys.push(
            g.pieceId +
              ':' +
              centerCellsKey(g.cells.map(([x, y]) => [x, rows[y]])),
          );
        const cleared = p.event.clearedRows || [];
        rows = [
          ...Array(cleared.length).fill(null),
          ...rows.filter((_, y) => !cleared.includes(y)),
        ];
      }
      return keys;
    }
    // Serialized goal labels are not certificates. Rebuild the actual identity
    // and landing at every retention boundary, including partial HOLD execution.
    function refreshLeftRepairs(raw, path, options) {
      if (
        !path.some(
          (p) =>
            p.structuralEvidence?.leftRepair ||
            p.structuralEvidence?.hangingSAccommodation ||
            (p.event.type === 'J' &&
              !p.event.lines &&
              p.event.cells.every(([x]) => x < 4)),
        )
      )
        return path;
      let resource = resourceRoot(raw, options),
        state = M.position(resource);
      const result = [];
      for (const p of path) {
        const replay = R.replay(state, p.witness);
        if (!replay.valid || replay.events.length !== 1) return null;
        const step = { ...p, state: replay.state, event: replay.events[0] },
          goal = leftRepairStep(state, step, resource),
          saved = p.structuralEvidence?.leftRepair;
        if (saved && JSON.stringify(saved) !== JSON.stringify(goal))
          return null;
        const savedS = p.structuralEvidence?.hangingSAccommodation;
        if (
          savedS &&
          JSON.stringify(savedS) !==
            JSON.stringify(hangingSAccommodationStep(step, resource))
        )
          return null;
        result.push({
          ...p,
          structuralEvidence: { ...p.structuralEvidence, leftRepair: goal },
        });
        resource = M.step(state, step, resource);
        state = replay.state;
      }
      return result;
    }
    function centerReservationStep(before, p, inherited = [], notches) {
      // Reserve only known finishing placements, not every hypothetical preparatory
      // silhouette. Ordinary shape transformations remain governed by geometry.
      const completions = S.geometry(before.board, {
        notches: notches ?? S.notchPattern(before.board),
      }).center.completions.filter(
        (c) =>
          c.resultStatus === 'level' &&
          c.patternSupport === 'reference-supported',
      );
      const matches = (c) =>
        c.piece === p.event.type &&
        centerCellsKey(c.cells) === centerCellsKey(p.event.cells);
      const completed = completions
        .filter(matches)
        .map((c) => ({ piece: c.piece, cells: c.cells.map((c) => c.slice()) }));
      // The target must still be a recognized safe completion after any support
      // changes, not merely the same tetromino placed at remembered coordinates.
      let debt = inherited.filter(
        (group) => !completed.length || !group.alternatives.some(matches),
      );
      const cleared = p.event.clearedRows || [];
      const translate = (cells) =>
        cells.map(([x, y]) => [
          x,
          y < 0 || cleared.includes(y)
            ? -1
            : y + cleared.filter((r) => r > y).length,
        ]);
      if (
        !completed.length &&
        completions.some((c) => c.piece === p.event.type)
      ) {
        const alternatives = completions.map((c) => ({
          piece: c.piece,
          cells: c.cells.map((c) => c.slice()),
        }));
        const key = JSON.stringify(alternatives);
        if (!debt.some((g) => JSON.stringify(g.alternatives) === key))
          debt = [...debt, { alternatives }];
      }
      debt = debt.map((group) => ({
        alternatives: group.alternatives.map((c) => ({
          ...c,
          cells: translate(c.cells),
        })),
      }));
      return { debt, completed };
    }
    // Normalize completion identity through the exact clear map, not total lines.
    // New rows entering the top have no root-cell identity and cannot substitute
    // for an older reservation merely because their coordinates happen to match.
    function centerGoalKeys(path) {
      let rows = Array.from({ length: 40 }, (_, y) => y);
      const keys = [];
      for (const p of path) {
        for (const goal of p.structuralEvidence?.centerReservation?.completed ||
          []) {
          if (
            goal.cells.every(
              ([, y]) => rows[y] !== null && rows[y] !== undefined,
            )
          )
            keys.push(
              goal.piece +
                ':' +
                centerCellsKey(goal.cells.map(([x, y]) => [x, rows[y]])),
            );
        }
        const cleared = p.event.clearedRows || [];
        rows = [
          ...Array(cleared.length).fill(null),
          ...rows.filter((_, y) => !cleared.includes(y)),
        ];
      }
      return [...new Set(keys)];
    }
    // A finite preparation is the executed placement, not a promise that its
    // hypothetical partner arrives. Normalize identities through actual clears.
    function centerStageKeys(path) {
      let rows = Array.from({ length: 40 }, (_, y) => y);
      const keys = [];
      for (const p of path) {
        const t = p.structuralEvidence,
          c = t?.structure?.center;
        if (
          t?.pairProgress?.step === 1 &&
          Array.isArray(t.pairProgress.completion?.cells) &&
          c &&
          reusableCenter(c) &&
          p.event.cells.every(([, y]) => rows[y] != null)
        ) {
          const partner = t.pairProgress.completion;
          if (partner.cells.every(([, y]) => rows[y] != null))
            keys.push(
              p.event.type +
                ':' +
                centerCellsKey(p.event.cells.map(([x, y]) => [x, rows[y]])) +
                ':' +
                partner.piece +
                ':' +
                centerCellsKey(partner.cells.map(([x, y]) => [x, rows[y]])),
            );
        }
        const cleared = p.event.clearedRows || [];
        rows = [
          ...Array(cleared.length).fill(null),
          ...rows.filter((_, y) => !cleared.includes(y)),
        ];
      }
      return [...new Set(keys)];
    }
    function certifiedCavities(n) {
      // Replanning begins after every lock. Do not issue a first placement with
      // unresolved new sealing debt: a later repair witness is not a persistent
      // commitment in the next observation. This is uncertified, not illegal.
      return (
        !n.centerDebt.length &&
        !n.cavityDebt.length &&
        !n.path[0].structuralEvidence.cavityRepair.cells.length
      );
    }
    function repairedPrefix(state, steps) {
      let before = assess(state.board),
        debt = [],
        centerDebt = [];
      for (let i = 0; i < steps.length; i++) {
        const replay = R.replay(state, steps[i].witness);
        if (!replay.valid || replay.events.length !== 1) return false;
        const after = assess(replay.state.board);
        centerDebt = centerReservationStep(
          state,
          { state: replay.state, event: replay.events[0] },
          centerDebt,
        ).debt;
        debt = cavityRepairDebt(before, after, replay.events[0], debt);
        if (i === 0 && debt.length) return false;
        state = replay.state;
        before = after;
      }
      return debt.length === 0 && centerDebt.length === 0;
    }
    // Resource accounting describes executed locks, not a quota or a ban on Reset
    // fillers. Only a verified route creates a reservation across replanning.
    function policyWitnesses(state) {
      const starts = [{ state, witness: [] }];
      let held = state;
      for (let i = 1; i <= 2; i++) {
        const next = R.move(held, 'HOLD');
        if (next === held || next.topOut) break;
        held = next;
        starts.push({ state: held, witness: Array(i).fill('HOLD') });
      }
      const hasCap = (from) =>
        S.geometry(from.board).right.completions.some((c) => {
          const r = R.replay(from, c.witness);
          return (
            r.valid &&
            r.events.length === 1 &&
            r.events[0].type === 'Z' &&
            !r.events[0].lines &&
            JSON.stringify(r.events[0].cells) === JSON.stringify(c.cells)
          );
        });
      const availableCap = starts.some(
        (a) => a.state.active?.type === 'Z' && hasCap(a.state),
      );
      let availableCleanupPreparation = false;
      if (S.geometry(state.board).right.cycle.prepareColumn !== null)
        for (const a of starts) {
          if (a.state.active?.type !== 'I') continue;
          let cur = a.state,
            witness = a.witness.slice();
          for (let turns = 0; turns < 4 && cur.active.rotation !== 1; turns++) {
            const n = R.move(cur, 'CW');
            if (n === cur) break;
            cur = n;
            witness.push('CW');
          }
          while (cur.active.x !== 7) {
            const move = cur.active.x < 7 ? 'R' : 'L',
              n = R.move(cur, move);
            if (n === cur) break;
            cur = n;
            witness.push(move);
          }
          if (cur.active.rotation !== 1 || cur.active.x !== 7) continue;
          const r = R.replay(state, [...witness, 'HD']);
          if (
            !r.valid ||
            r.events.length !== 1 ||
            S.transition(state, { state: r.state, event: r.events[0] })
              .allocation !== 'quad-preparation'
          )
            continue;
          let z = r.state;
          if (z.active?.type !== 'Z') z = R.move(z, 'HOLD');
          if (z.active?.type === 'Z' && !z.topOut && hasCap(z)) {
            availableCleanupPreparation = true;
            break;
          }
        }
      return { availableCap, availableCleanupPreparation };
    }
    // A finite covered-cell repair carries its ORIGINAL public input and witnesses.
    // Recreate the certificate on every retention; neither a copied flag nor a
    // newly revealed queue can turn a hypothetical movement route into supply.
    function repairStepEvidence(proof, index, initialDebt = []) {
      const record = proof.steps[index],
        entering = index ? proof.steps[index - 1].outstanding : initialDebt;
      return {
        created: record.created,
        outstanding: record.outstanding,
        required: Boolean(entering.length || record.created.length),
        stage: Boolean(index === proof.steps.length - 1 && proof.stage),
      };
    }
    // A retained proof keeps one compact actual root, not the root's history.
    // A hypothetical or implicit unknown root carries no invented actual snapshot.
    // One explicit portable-candidate boundary. Only the two documented finite
    // root records are validated; arbitrary nested objects are not interpreted as
    // executable state. This imports current facts, never certifies future advice.
    function importCandidateResources(advice) {
      try {
        const candidate = clone(advice);
        for (const root of [
          candidate.evidence?.construction,
          candidate.evidence?.coveredRepairPlan,
        ]) {
          if (!root) continue;
          if (Object.hasOwn(root, 'resourceContext')) return null;
          const origin = observe(root.origin),
            input = Provider.prepare(origin, savedResourceOptions(root));
          if (input.status !== 'available') return null;
          if (input.context)
            root.obligationContext = Provider.exportActual(input);
          root.origin = origin;
          root.patternHistory = H.snapshot(origin, root.patternHistory ?? null);
          if (
            H.resolve(origin, root.patternHistory).status === 'invalid-history'
          )
            return null;
        }
        return candidate;
      } catch {
        return null;
      }
    }
    function savedResourceOptions(saved, options = {}) {
      if (Object.hasOwn(saved, 'resourceContext'))
        throw Error('Legacy resource proof is unsupported.');
      const base = {
        ...options,
        resourceInput: undefined,
        resource: undefined,
        resourceContext: undefined,
        obligationContext: undefined,
        patternHistory: saved.patternHistory ?? null,
      };
      return saved.obligationContext !== undefined
        ? { ...base, obligationContext: saved.obligationContext }
        : base;
    }
    function savedResourceSnapshot(raw, options) {
      const input = resourceInput(raw, options);
      return input.context
        ? { obligationContext: Provider.exportActual(input) }
        : {};
    }
    function checkedCoveredRepair(raw, steps, options = {}, saved = null) {
      const validSteps = (value) =>
        Array.isArray(value) &&
        value.length > 0 &&
        value.length <= 7 &&
        value.every(
          (p) =>
            p &&
            Array.isArray(p.witness) &&
            p.witness.length > 0 &&
            p.witness.length <= 256,
        );
      if (!validSteps(steps) || (saved && !validSteps(saved.steps)))
        return null;
      let rawState;
      try {
        rawState = observe(raw);
      } catch {
        return null;
      }
      const state = extendForced(rawState);
      let origin = rawState,
        whole = steps,
        consumed = 0,
        originOptions = options;
      if (saved) {
        if (
          !Number.isInteger(saved.consumed) ||
          saved.consumed < 0 ||
          !Array.isArray(saved.steps) ||
          saved.steps.length > 7 ||
          saved.consumed >= saved.steps.length
        )
          return null;
        try {
          origin = observe(saved.origin);
        } catch {
          return null;
        }
        if (
          R.validate(origin).length ||
          (origin.bag && B.validate(origin.bag).length)
        )
          return null;
        whole = saved.steps;
        consumed = saved.consumed;
        originOptions = savedResourceOptions(saved, options);
        if (steps.length !== whole.length - consumed) return null;
        let current = extendForced(origin);
        for (let i = 0; i < consumed; i++) {
          const r = R.replay(current, whole[i].witness);
          if (
            !r.valid ||
            r.events.length !== 1 ||
            JSON.stringify(r.events[0]) !== JSON.stringify(whole[i].event)
          )
            return null;
          current = r.state;
        }
        // HOLD and mid-piece movement may consume part of this lock's witness.
        // Only its original inventory states can bind; extra preview is a reveal,
        // never an inserted earlier supply or changed board.
        let bound = sameObservedResult(current, state);
        for (const action of whole[consumed].witness) {
          if (action === 'HD') break;
          current = R.move(current, action);
          bound = bound || sameObservedResult(current, state);
        }
        if (!bound) return null;
        current = state;
        for (let i = 0; i < steps.length; i++) {
          const r = R.replay(current, steps[i].witness);
          if (
            !r.valid ||
            r.events.length !== 1 ||
            JSON.stringify(r.events[0]) !==
              JSON.stringify(whole[consumed + i].event)
          )
            return null;
          current = r.state;
        }
      }
      const observed = resourceSummary(origin, originOptions);
      if (
        resourceSupplied(origin, originOptions) &&
        !resourceAvailable(origin, originOptions)
      )
        return null;
      const initialDebt = observed.coveredRepair?.cells || [];
      const proof = A.repairPrefix(extendForced(origin), whole, {
        notches: H.resolve(origin, originOptions.patternHistory),
        initialDebt,
        stages: observed.center?.pending,
      });
      if (!proof.valid) return null;
      const relevant = proof.steps
        .slice(consumed)
        .map((p, i) => repairStepEvidence(proof, consumed + i, initialDebt));
      const needed = relevant.some((p) => p.required);
      if (saved) {
        const resource = ordinaryResourceCheck(origin, whole, originOptions);
        if (
          !resource.valid &&
          (resource.reason !== 'center-partner-blocked-by-T-or-unseen' ||
            !M.pendingLStageEligible(resource.state, resource.resource))
        )
          return null;
      }
      const plan = needed
        ? {
            origin: observe(origin),
            steps: whole.map((p) => ({
              witness: p.witness.slice(),
              event: clone(p.event),
            })),
            consumed,
            patternHistory: clone(originOptions.patternHistory ?? null),
            ...savedResourceSnapshot(origin, originOptions),
          }
        : null;
      return {
        proof,
        plan,
        steps: steps.map((p, i) => ({
          ...p,
          structuralEvidence: {
            ...p.structuralEvidence,
            coveredRepair: relevant[i],
          },
        })),
      };
    }
    function cycleResources(path) {
      const events = path.map((p) => p.event),
        tsds = events.filter(
          (e) => e.type === 'T' && e.spin === 'full' && e.lines === 2,
        ).length;
      const quads = events.filter(
        (e) => e.type === 'I' && e.lines === 4,
      ).length;
      const pocket = path.filter(
        (p) =>
          p.event.type === 'I' &&
          !p.event.lines &&
          p.structuralEvidence?.allocation === 'quad-preparation',
      ).length;
      let outstandingPocket = 0;
      for (const p of path) {
        if (
          p.event.type === 'I' &&
          !p.event.lines &&
          p.structuralEvidence?.allocation === 'quad-preparation'
        )
          outstandingPocket++;
        if (p.event.type === 'I' && p.event.lines === 4)
          outstandingPocket = Math.max(0, outstandingPocket - 1);
      }
      return {
        leftRepairs: leftRepairKeys(path).length,
        leftFoundations: path.filter(
          (p) => p.structuralEvidence?.leftFoundation?.completed,
        ).length,
        centerPreparations: centerStageKeys(path).length,
        centerCompletions: centerGoalKeys(path).length,
        locks: path.length,
        lines: events.reduce((n, e) => n + e.lines, 0),
        materialDelta:
          4 * path.length - 10 * events.reduce((n, e) => n + e.lines, 0),
        tsds,
        quads,
        pocket,
        outstandingPocket,
        tFillers: events.filter((e) => e.type === 'T' && !e.lines).length,
        iFillers: events.filter(
          (e) => e.type === 'I' && !e.lines && e.cells.some(([x]) => x < 7),
        ).length,
      };
    }
    function resourceGoal(path) {
      const r = cycleResources(path);
      return (
        r.tsds +
          r.quads +
          r.pocket +
          r.centerCompletions +
          r.centerPreparations +
          r.leftFoundations +
          r.leftRepairs >
          0 ||
        hangingSGoalKeys(path).length > 0 ||
        path.some((p) => p.structuralEvidence?.coveredRepair?.required)
      );
    }
    // Compare only the resources protected by the outstanding goal. Incidental I
    // use on a T-only route is not an I reservation. Trailing post-goal filler must
    // not make an otherwise equivalent proof appear longer or more wasteful.
    function resourceGoalPrefix(path, goal) {
      const centerGoals = centerGoalKeys(goal),
        primary = cycleResources(goal),
        stageGoals =
          primary.tsds +
          primary.quads +
          primary.pocket +
          primary.centerCompletions
            ? []
            : centerStageKeys(goal),
        hasCenter = (prefix) =>
          centerGoals.every((key) => centerGoalKeys(prefix).includes(key)) &&
          stageGoals.every((key) => centerStageKeys(prefix).includes(key));
      const leftGoals = leftRepairKeys(goal),
        hangingGoals = hangingSGoalKeys(goal),
        repairRequired = goal.some(
          (p) => p.structuralEvidence?.coveredRepair?.required,
        ),
        hasRepair = (prefix) => {
          if (
            !leftGoals.every((key) => leftRepairKeys(prefix).includes(key)) ||
            !hangingGoals.every((key) => hangingSGoalKeys(prefix).includes(key))
          )
            return false;
          if (!repairRequired) return true;
          const end = prefix.at(-1)?.structuralEvidence?.coveredRepair;
          return Boolean(
            prefix.some((p) => p.structuralEvidence?.coveredRepair?.required) &&
            end &&
            (!end.outstanding.length || end.stage),
          );
        };
      const required = cycleResources(goal),
        fulfils = (a) =>
          a.tsds >= required.tsds &&
          a.quads >= required.quads &&
          a.outstandingPocket + Math.max(0, a.quads - required.quads) >=
            required.outstandingPocket;
      let b = required;
      for (let length = 1; length <= goal.length; length++) {
        const prefix = cycleResources(goal.slice(0, length));
        if (
          fulfils(prefix) &&
          hasCenter(goal.slice(0, length)) &&
          hasRepair(goal.slice(0, length))
        ) {
          b = prefix;
          break;
        }
      }
      for (let length = 1; length <= path.length; length++) {
        const a = cycleResources(path.slice(0, length));
        if (
          fulfils(a) &&
          hasCenter(path.slice(0, length)) &&
          hasRepair(path.slice(0, length)) &&
          (!b.tsds || a.tFillers <= b.tFillers) &&
          (!(b.quads + b.outstandingPocket) || a.iFillers <= b.iFillers)
        )
          return length;
      }
      return null;
    }
    // A saved executable score has a timing promise as well as a count. Compare
    // each required TSD/quad separately: a later mixed Center/Pocket goal must not
    // hide delaying an earlier score. This is a replacement rule, not a global
    // preference to score immediately or authority supplied by imported telemetry.
    function scoringSchedule(path) {
      const schedule = { tsds: [], quads: [] };
      path.forEach((p, i) => {
        if (
          p.event.type === 'T' &&
          p.event.spin === 'full' &&
          p.event.lines === 2
        )
          schedule.tsds.push(i + 1);
        if (p.event.type === 'I' && p.event.lines === 4)
          schedule.quads.push(i + 1);
      });
      return schedule;
    }
    function scoringReplacement(candidate, saved, goal) {
      const required = scoringSchedule(goal.path),
        fresh = scoringSchedule(candidate.path),
        delayed = [];
      for (const kind of ['tsds', 'quads'])
        for (let i = 0; i < required[kind].length; i++)
          if (
            fresh[kind][i] === undefined ||
            fresh[kind][i] > required[kind][i]
          )
            delayed.push({
              kind,
              index: i + 1,
              savedLock: required[kind][i],
              freshLock: fresh[kind][i] ?? null,
            });
      if (!delayed.length)
        return {
          allowed: true,
          reason: 'no-protected-score-delay',
          required,
          fresh,
          delayed,
        };
      if (delayed.some((p) => p.freshLock === null))
        return {
          allowed: false,
          reason: 'missing-protected-score',
          required,
          fresh,
          delayed,
        };
      if (candidate.path.length !== saved.path.length)
        return {
          allowed: false,
          reason: 'no-equal-horizon-benefit-proof',
          required,
          fresh,
          delayed,
        };
      const a = candidate.assessment,
        b = saved.assessment,
        mass = (n) =>
          n.state.board.reduce(
            (sum, row) => sum + [...row].filter((c) => c !== '.').length,
            0,
          ),
        am = mass(candidate),
        bm = mass(saved);
      // Reuse the conservative construction dominance precedent. A blended
      // structural estimate, more Center height, or fewer inputs alone is not
      // concrete evidence for delaying the score. Final admission still proves
      // all actual movement, resource, cavity and notch obligations.
      const noRegression =
        a.maxHeight <= b.maxHeight &&
        am <= bm &&
        a.sealed <= b.sealed &&
        a.structure.left.covered <= b.structure.left.covered &&
        (candidate.centerContinuity ?? 0) >= (saved.centerContinuity ?? 0);
      const benefit = noRegression && (a.maxHeight < b.maxHeight || am < bm);
      return {
        allowed: benefit,
        reason: benefit
          ? 'endpoint-dominance'
          : 'delay-without-concrete-benefit',
        required,
        fresh,
        delayed,
        endpoint: {
          fresh: {
            maxHeight: a.maxHeight,
            mass: am,
            sealed: a.sealed,
            leftCovered: a.structure.left.covered,
            centerContinuity: candidate.centerContinuity ?? 0,
          },
          saved: {
            maxHeight: b.maxHeight,
            mass: bm,
            sealed: b.sealed,
            leftCovered: b.structure.left.covered,
            centerContinuity: saved.centerContinuity ?? 0,
          },
        },
      };
    }
    function coversResourceGoal(candidate, committed) {
      // nodeFor rebuilds BOTH fresh and saved nodes from actual current history.
      // A promised SL payment cannot be replaced by an unrelated LO completion.
      // Future interchangeable S identities are not fixed before actual placement.
      return (
        resourceGoalPrefix(candidate.path, committed.path) !== null &&
        (!committed.ordinarySAllocationEnabled ||
          (candidate.slAllocation?.paid.length ?? 0) >=
            (committed.slAllocation?.paid.length ?? 0))
      );
    }
    function sameObservedResult(expected, actual) {
      return (
        expected.rules === actual.rules &&
        JSON.stringify(expected.board) === JSON.stringify(actual.board) &&
        expected.hold === actual.hold &&
        expected.active?.type === actual.active?.type &&
        expected.canHold === actual.canHold &&
        expected.topOut === actual.topOut &&
        expected.queue.every((t, i) => actual.queue[i] === t)
      );
    }
    function committedNode(s, proof, roots, initial, readAssessment = assess) {
      if (!proof?.observation || !proof.advice?.continuation?.length)
        return null;
      let origin;
      try {
        origin = observe(proof.observation);
      } catch {
        return null;
      }
      if (R.validate(origin).length) return null;
      const steps = proof.advice.continuation;
      if (steps.length > 7 || !resourceGoal(steps)) return null;
      initial = {
        ...initial,
        checkedIExitRoute: true,
        protectHangingSGoals: steps.some(
          (p) => p.structuralEvidence?.hangingSAccommodation,
        ),
      };
      const expected = R.replay(origin, steps[0].witness);
      if (!expected.valid || expected.events.length !== 1) return null;
      let first = roots.find(
        (p) =>
          JSON.stringify(p.event) === JSON.stringify(expected.events[0]) &&
          sameObservedResult(expected.state, p.state),
      );
      // A budget-truncated enumeration must not discard an already executable
      // exact witness. Replay is bounded by the saved public prefix, not search.
      if (!first) {
        const r = R.replay(s, steps[0].witness);
        if (
          r.valid &&
          r.events.length === 1 &&
          JSON.stringify(r.events[0]) === JSON.stringify(expected.events[0]) &&
          sameObservedResult(expected.state, r.state)
        )
          first = {
            state: r.state,
            event: r.events[0],
            target: r.events[0].target,
            witness: steps[0].witness,
            hold: steps[0].witness.includes('HOLD'),
          };
      }
      if (!first || !ordinaryRightEligible(first.event)) return null;
      const rootIndex = roots.indexOf(first),
        flags = policyWitnesses(s);
      first = {
        ...first,
        availableCap: first.availableCap || flags.availableCap,
        availableCleanupPreparation:
          first.availableCleanupPreparation ||
          flags.availableCleanupPreparation,
      };
      let n = nodeFor(first, null, initial, rootIndex, readAssessment);
      const matchesS = (saved, actual) =>
        !saved.structuralEvidence?.hangingSAccommodation ||
        JSON.stringify(saved.structuralEvidence.hangingSAccommodation) ===
          JSON.stringify(actual.structuralEvidence?.hangingSAccommodation);
      if (!matchesS(steps[0], n.path[0])) return null;
      for (const step of steps.slice(1)) {
        const r = R.replay(n.state, step.witness);
        if (
          !r.valid ||
          r.events.length !== 1 ||
          JSON.stringify(r.events[0]) !== JSON.stringify(step.event) ||
          !ordinaryRightEligible(r.events[0])
        )
          return null;
        n = nodeFor(
          {
            state: r.state,
            event: r.events[0],
            target: r.events[0].target,
            witness: step.witness,
            hold: step.witness.includes('HOLD'),
            ...policyWitnesses(n.state),
          },
          n,
          initial,
          n.rootIndex,
          readAssessment,
        );
        if (!matchesS(step, n.path.at(-1))) return null;
      }
      const repair = A.repairPrefix(s, n.path, {
        notches: initial.notches,
        initialDebt: initial.coveredRepair?.cells,
        stages: initial.coveredStages,
      });
      if (!repair.valid) return null;
      // Only an already observed obligation promotes an otherwise goal-free saved
      // suffix. A merely proposed future roof is not a mandatory construction.
      if (initial.coveredRepair?.cells.length)
        n.path = n.path.map((p, i) => ({
          ...p,
          structuralEvidence: {
            ...p.structuralEvidence,
            coveredRepair: repairStepEvidence(
              repair,
              i,
              initial.coveredRepair.cells,
            ),
          },
        }));
      return resourceGoal(n.path) &&
        n.path.every((p) => S.canonicalClear(p.event)) &&
        n.cycleDebt === 0 &&
        n.notchValid &&
        certifiedCavities(n) &&
        n.assessment.maxHeight < 20 &&
        n.assessment.regionalSupport
        ? n
        : null;
    }
    // A removed pose label may hide a searched extension of a saved goal. The
    // equal outcomes are only a discovery hint: resume the actual saved node and
    // replay the searched tail, retaining its literal prefix and resource route.
    // Exact-prefix callers keep their existing fast path; this fallback requires
    // a genuine event alias, never just a different movement witness or raw flag.
    function extendSavedOutcome(
      saved,
      candidate,
      initial,
      spend,
      readAssessment = assess,
    ) {
      if (
        !saved?.path.length ||
        candidate.path.length <= saved.path.length ||
        !saved.path.some(
          (p, i) =>
            JSON.stringify(p.event) !== JSON.stringify(candidate.path[i].event),
        ) ||
        !saved.path.every(
          (p, i) =>
            ordinaryPlacementOutcomeKey(p) ===
            ordinaryPlacementOutcomeKey(candidate.path[i]),
        )
      )
        return null;
      let n = saved;
      for (const step of candidate.path.slice(saved.path.length)) {
        if (!spend(step.witness.length)) return null;
        const replay = R.replay(n.state, step.witness);
        if (
          !replay.valid ||
          replay.events.length !== 1 ||
          JSON.stringify(replay.events[0]) !== JSON.stringify(step.event)
        )
          return null;
        const p = {
          state: replay.state,
          event: replay.events[0],
          target: replay.events[0].target,
          witness: step.witness,
          hold: step.witness.includes('HOLD'),
          holdCount: step.witness.filter((a) => a === 'HOLD').length,
          // These two discovery facts depend on the matched physical parent/supply,
          // not the candidate's resource ledger or copied structural proof labels.
          availableCap: step.availableCap,
          availableCleanupPreparation: step.availableCleanupPreparation,
        };
        if (
          ordinaryPlacementOutcomeKey(p) !== ordinaryPlacementOutcomeKey(step)
        )
          return null;
        n = nodeFor(p, n, initial, n.rootIndex, readAssessment);
        if (n.cycleDebt || !n.notchValid) return null;
      }
      return n;
    }
    // A saved Center payment can outlive its branch in the beam. If the two
    // prefixes differ only in one vertical Left I, try the exact scoring tail
    // from the other branch on the saved board. This is a comparison only.
    // Never substitute the other branch's board, entry proof or resource facts.
    function leftIScoringTail(saved, fresh) {
      const length = saved.path.length;
      if (
        !fresh.continuationChecked ||
        fresh.path.length <= length ||
        !cycleResources(saved.path).centerCompletions ||
        resourceGoalPrefix(fresh.path, saved.path) !== length
      )
        return null;
      const column = (event) => {
        const x = event.cells[0][0];
        return event.type === 'I' &&
          !event.lines &&
          x < 4 &&
          event.cells.every(([col]) => col === x)
          ? x
          : null;
      };
      let changed = false;
      for (let i = 0; i < length; i++) {
        const a = saved.path[i],
          b = fresh.path[i];
        if (
          JSON.stringify(a.event) === JSON.stringify(b.event) &&
          JSON.stringify(a.witness) === JSON.stringify(b.witness)
        )
          continue;
        const from = column(a.event),
          to = column(b.event);
        if (
          changed ||
          from === null ||
          to === null ||
          from === to ||
          holdCount(a) !== holdCount(b)
        )
          return null;
        changed = true;
      }
      const tail = fresh.path.slice(length);
      return changed &&
        tail.every(({ event }) => event.cells.every(([x]) => x >= 4)) &&
        tail.some(
          ({ event }) =>
            event.type === 'T' && event.lines === 2 && event.spin === 'full',
        )
        ? tail
        : null;
    }
    function sameConstructionResult(expected, actual) {
      if (
        expected.rules !== actual.rules ||
        JSON.stringify(expected.board) !== JSON.stringify(actual.board) ||
        expected.hold !== actual.hold ||
        expected.canHold !== actual.canHold ||
        expected.topOut !== actual.topOut ||
        (expected.active && expected.active.type !== actual.active?.type) ||
        !expected.queue.every((t, i) => actual.queue[i] === t)
      )
        return false;
      if (expected.bag) {
        if (!actual.bag) return false;
        let bag = expected.bag;
        const revealed = expected.active
          ? actual.queue.slice(expected.queue.length)
          : [...(actual.active ? [actual.active.type] : []), ...actual.queue];
        for (const t of revealed) bag = B.consume(bag, t);
        if (JSON.stringify(bag) !== JSON.stringify(actual.bag)) return false;
      }
      return true;
    }
    // A deliberately narrow Reset-entry policy, not a universal timing rule.
    // Shocky Ch4 motivates rebuilding depleted Center support; page366 is the
    // finite recovery example and page813 is the ordinary-scoring counterexample.
    // The height cutoffs below describe THIS coach's coverage, not community laws.
    function resetCandidate(s, initial) {
      const result = (status, reason) => ({
        policy: 'joint-low-visible-pair-v2',
        status,
        reason,
        ordinaryComparison: initial.maintenanceScope
          ? 'ordinary-geometric-profile'
          : 'ordinary-profile-unsupported',
        source: 'SHOCKY-4',
        claim:
          'Finite recovery preference within coach coverage; not proof that ordinary play is impossible or a complete Reset.',
        resourceRenewal: false,
      });
      if (s.topOut || !s.active)
        return result('out-of-scope', 'A live active piece is required.');
      if (['broken', 'invalid-history'].includes(initial.notches.status))
        return result(
          'out-of-scope',
          'Scoring-notch history is broken or unverified; do not initiate recovery.',
        );
      if (initial.maintenanceScope)
        return result(
          'ordinary-preferred',
          'Ordinary geometric profile is present; this is not proof of an executable maintenance continuation.',
        );
      if (
        initial.left.height > initial.right.height + 2 ||
        initial.center.height > initial.right.height + 2 ||
        Math.abs(initial.left.height - initial.center.height) > 3
      )
        return result(
          'not-ready',
          'Right must have nearly caught both Left and Center, with Left/Center mutually balanced; this is a narrow engineering envelope, not a universal Reset timing rule.',
        );
      if (
        initial.left.height < 2 ||
        initial.center.height >= 3 ||
        initial.notches.status !== 'established'
      )
        return result(
          'out-of-scope',
          'This is not the supported established-stack depleted-Center case.',
        );
      const right = S.geometry(s.board).right;
      if (right.shapeStatus !== 'staggered-scoring-wall')
        return result(
          'out-of-scope',
          'An established staggered scoring wall is required.',
        );
      if (
        right.completions.length ||
        right.cycle.prepareColumn !== null ||
        right.cycle.cleanupColumns.length
      )
        return result(
          'competing-demand',
          'Cap or I cleanup demand must not be displaced by this recovery.',
        );
      const visible = [s.active.type, s.hold, ...s.queue].filter(Boolean);
      if (visible.filter((p) => p === 'T').length < 3)
        return result(
          'visible-supply-unproved',
          'Two repair Ts and a scoring T are not all visible; do not assume future arrivals.',
        );
      return result(
        'candidate',
        'Center is below the supported maintenance profile; a complete visible paired-T recovery must still be proved.',
      );
    }
    function resetSelection(raw, options = {}) {
      try {
        options = prepareResourceOptions(raw, options);
      } catch {
        return {
          policy: 'late-support-arrival-risk-v1',
          status: 'invalid-observation',
          resourceRenewal: false,
        };
      }
      if (resourceSupplied(raw, options))
        return Reset.consider(raw, resourceSummary(raw, options));
      let s;
      try {
        s = observe(raw);
        if (R.validate(s).length || (s.bag && B.validate(s.bag).length))
          throw new Error('invalid');
      } catch {
        return {
          policy: 'joint-low-visible-pair-v2',
          status: 'invalid-observation',
          resourceRenewal: false,
        };
      }
      return resetCandidate(s, {
        ...assess(s.board),
        notches: H.resolve(s, options.patternHistory),
      });
    }
    // Construction history is an executable public proof, never an imported mode.
    // Recreate its complete route and bind the consumed prefix to the current board.
    function verifyConstruction(proof, options = {}) {
      return proof.kind === 'left-scoring-foundation'
        ? Y.scoringValidate(proof.origin, proof.steps, {
            ...options,
            patternHistory: proof.patternHistory,
          })
        : proof.kind === 'left-support'
          ? Y.supportValidate(proof.origin, proof.steps, options)
          : proof.kind === 'left-foundation'
            ? Y.validate(proof.origin, proof.steps, options)
            : X.validateCertificate(proof.origin, proof.steps, {
                ...options,
                kind: proof.kind,
              });
    }
    // A chosen macro retains its proof-specific fields, but never discards work
    // already spent searching and certifying competing continuations.
    function constructionMetrics(candidate, spent, elapsedMs) {
      return { ...spent, ...candidate.metrics, nodes: spent.nodes, elapsedMs };
    }
    // Bind this new exception to the actual originally observed inventory. A
    // later refill cannot be inserted retroactively into a copied proof origin.
    function supportHistoryBinding(
      s,
      proof,
      verified,
      options,
      deadline,
      now,
      maxNodes,
    ) {
      let visited = 0;
      const fail = () => ({ valid: false, visited });
      try {
        const original = resourceInput(
            proof.origin,
            savedResourceOptions(proof),
          ),
          current = resourceInput(s, options);
        if (
          original.status !== 'available' ||
          current.status !== 'available' ||
          !original.context ||
          !current.context
        )
          return fail();
        if (
          proof.kind !== 'left-scoring-foundation' &&
          (original.facts.availability !== 'known' ||
            current.facts.availability !== 'known')
        )
          return fail();
        let native = {
            ...proof,
            obligationContext: Provider.exportActual(original),
          },
          cursor = options.planContinuity;
        if (!cursor && proof.consumed === 0)
          cursor = PC.exportState(
            PC.start(s, current.context.inventory, native),
          );
        const binding = PC.matches(
          cursor,
          native,
          verified.continuation,
          s,
          current.context.inventory,
        );
        if (!binding.valid) return fail();
        if (now() >= deadline || binding.visited > maxNodes) return fail();
        visited = binding.visited;
        return {
          valid: true,
          visited,
          actionsSinceLock: binding.actionsSinceLock,
        };
      } catch {
        return fail();
      }
    }
    function constructionAdvice(
      s,
      proof,
      deadline = Infinity,
      now = () => Date.now(),
      maxNodes = 12000,
      budgetTracker = null,
      historyOptions = {},
    ) {
      if (proof?.kind === 'left-support' && historyOptions.allowHold === false)
        return null;
      if (
        !proof ||
        (proof.kind !== undefined &&
          ![
            'cap-deferral',
            'left-support',
            'left-foundation',
            'left-scoring-foundation',
          ].includes(proof.kind)) ||
        !Number.isInteger(proof.consumed) ||
        proof.consumed < 0 ||
        proof.consumed >= proof.steps?.length
      )
        return null;
      let visited = 0,
        followedActions = [];
      const charge = (n) => {
        visited += n || 0;
        if (budgetTracker) budgetTracker.nodes += n || 0;
      };
      if (!proof.kind && resetSelection(proof.origin).status !== 'candidate')
        return null;
      const verified = verifyConstruction(proof, {
        timeMs: Math.max(0, Math.min(750, deadline - now())),
        deadline,
        now,
        maxNodes,
        allowHold: historyOptions.allowHold,
      });
      charge(verified.visited);
      if (!verified.valid) return null;
      if (
        !A.repairPrefix(
          extendForced(observe(proof.origin)),
          verified.continuation,
          { notches: H.resolve(proof.origin, proof.patternHistory) },
        ).valid
      )
        return null;
      if (
        proof.kind !== undefined &&
        verified.continuation
          .slice(proof.consumed)
          .some((p) => !ordinaryRightEligible(p.event))
      )
        return null;
      if (['left-support', 'left-scoring-foundation'].includes(proof.kind)) {
        const binding = supportHistoryBinding(
          s,
          proof,
          verified,
          historyOptions,
          deadline,
          now,
          Math.max(0, maxNodes - visited),
        );
        charge(binding.visited);
        if (!binding.valid) return null;
        followedActions = binding.actionsSinceLock;
        const replayUnits = verified.continuation.reduce(
          (n, p) => n + p.witness.length,
          0,
        );
        if (now() >= deadline || visited + replayUnits > maxNodes) return null;
        charge(replayUnits);
        const paid = ordinaryResourceCheck(
            proof.origin,
            verified.continuation,
            savedResourceOptions(proof),
          ),
          r = paid.resource;
        if (
          !paid.valid ||
          !r ||
          r.pendingCenter.length ||
          r.hangingS.length ||
          r.centerBlocked ||
          r.tCollision ||
          M.hasSevereS(r)
        )
          return null;
      }

      const replay = (state, witness) => {
        if (proof.kind === 'left-scoring-foundation') {
          if (now() >= deadline || visited + witness.length > maxNodes)
            return { valid: false, events: [] };
          charge(witness.length);
        }
        return R.replay(state, witness);
      };
      let expected = observe(proof.origin);
      for (const step of verified.continuation.slice(0, proof.consumed)) {
        const r = replay(expected, step.witness);
        if (!r.valid) return null;
        expected = r.state;
      }
      if (JSON.stringify(expected.board) !== JSON.stringify(s.board))
        return null;
      let current = s;
      const continuation = [];
      for (const [index, step] of verified.continuation
        .slice(proof.consumed)
        .entries()) {
        const future = replay(expected, step.witness);
        if (!future.valid) return null;
        const expectedAfter = future.state;
        const matches = (r) =>
          r.valid &&
          r.events.length === 1 &&
          JSON.stringify(r.events[0]) === JSON.stringify(step.event) &&
          sameConstructionResult(expectedAfter, r.state);
        let witness = step.witness;
        // Exact followed HOLD cycles can return to the same public pose. Prefer the
        // authenticated action suffix, not a replayable full witness that repeats it.
        if (
          proof.kind === 'left-scoring-foundation' &&
          index === 0 &&
          followedActions.length &&
          followedActions.every((a, i) => step.witness[i] === a)
        )
          witness = step.witness.slice(followedActions.length);
        let r = replay(current, witness);
        if (!matches(r) && index === 0) {
          // The user may already have followed HOLD/movement inputs, or switched
          // active and held pieces. Bind an equivalent actual first-lock witness to
          // the SAME verified event and public result, never just a saved mode flag.
          for (let k = 1; k < step.witness.length; k++) {
            const prefix = replay(expected, step.witness.slice(0, k));
            if (!prefix.valid || !sameObservedResult(prefix.state, current))
              continue;
            const trial = replay(current, step.witness.slice(k));
            if (matches(trial)) {
              witness = step.witness.slice(k);
              r = trial;
              break;
            }
          }
          if (!matches(r) && now() < deadline && visited < maxNodes) {
            const e = R.placements(current, {
              deadline,
              now,
              maxNodes: maxNodes - visited,
              ...(proof.kind === 'left-scoring-foundation'
                ? { allowHold: historyOptions.allowHold }
                : {}),
            });
            charge(e.visited);
            const found = e.placements.find(
              (p) =>
                JSON.stringify(p.event) === JSON.stringify(step.event) &&
                sameConstructionResult(expectedAfter, p.state),
            );
            if (found) {
              witness = found.witness;
              r = { valid: true, state: found.state, events: [found.event] };
            }
          }
        }
        if (!matches(r)) return null;
        current = r.state;
        expected = expectedAfter;
        continuation.push({
          ...step,
          witness,
          target: step.event.target,
          hold: witness.includes('HOLD'),
          holdCount: holdCount({ witness }),
          resultContext: context(current),
        });
      }
      if (
        ['left-support', 'left-scoring-foundation'].includes(proof.kind) &&
        (now() >= deadline || visited > maxNodes)
      )
        return null;
      const first = continuation[0],
        done = verified.continuation.slice(0, proof.consumed);
      const resetOrigin = !proof.kind ? resetSelection(proof.origin) : null;
      const resetDecision =
        resetOrigin?.status === 'candidate'
          ? {
              ...resetOrigin,
              status: proof.consumed ? 'continuing' : 'selected',
              reason:
                'Prefer the checked paired-T recovery to abstention outside the ordinary maintenance profile.',
              certifiedLocks: verified.continuation.length,
              consumedLocks: proof.consumed,
            }
          : null;
      const admittedProof = clone(proof);
      if (proof.kind === undefined) pairedResetProofs.add(admittedProof);
      const presentation = advicePresentation(
        continuation,
        assess(current.board),
        proof,
      );
      if (resetDecision)
        presentation.reason +=
          ' ' +
          (proof.consumed
            ? 'Continue the checked depleted-Center recovery.'
            : 'Use this recovery because Center is below the coach’s ordinary maintenance profile, not because all ordinary play is impossible.');
      const parity = done
        .filter((p) => p.event.type === 'T' && !p.event.lines)
        .reduce(
          (v, p) =>
            v +
            p.event.cells.reduce((n, [x, y]) => n + ((x + y) % 2 ? 1 : -1), 0),
          0,
        );
      return {
        status: 'recommended-with-verified-prefix',
        revision: s.revision,
        context: context(s),
        target: first.target,
        hold: first.hold,
        holdCount: first.holdCount,
        witness: first.witness,
        continuation,
        ...presentation,
        metrics: {
          nodes: visited,
          endpointMass: current.board.reduce(
            (n, row) => n + [...row].filter((c) => c !== '.').length,
            0,
          ),
          depth: continuation.length,
          completeDepth: continuation.length,
          elapsedMs: verified.elapsedMs,
        },
        assessment: assess(current.board),
        evidence: {
          strategy:
            proof.kind === 'cap-deferral'
              ? 'finite-cap-deferral'
              : 'finite-regional-repair',
          ...(resetDecision ? { resetSelection: resetDecision } : {}),
          construction: admittedProof,
          cycleResources: cycleResources(continuation),
          cycleDebt: 0,
          verifiedLocks: continuation.length,
          knownPieceHorizon: s.queue.length + 1,
          constructionStage: {
            parity,
            capDebt:
              verified.cap && proof.consumed <= verified.cap.paidAt
                ? verified.cap.targets
                : [],
            remainingLocks: continuation.length,
            zAllocation:
              'Only the executed public route is reserved; no Extra-Z history is inferred.',
            completion:
              proof.kind === 'left-scoring-foundation'
                ? 'Finite visible I/Z/T score completed; exposed Center geometry and continued play remain uncertain.'
                : proof.kind === 'left-support'
                  ? 'Finite Left support and actual Right-I replacement completed; no score or continued play is promised.'
                  : proof.kind === 'left-foundation'
                    ? 'Finite Left foundation completed; Center partner and future scoring remain unproved.'
                    : 'Finite supported TSD endpoint, not a completed Reset.',
          },
          claim:
            'Finite executable regional repair; continued play is not guaranteed.',
        },
      };
    }
    function continueConstruction(before, after, advice, event, options = {}) {
      const proof = advice?.evidence?.construction;
      if (!proof) return null;
      const verified = verifyConstruction(proof, options);
      if (
        !verified.valid ||
        !Number.isInteger(proof.consumed) ||
        proof.consumed < 0
      )
        return null;
      const expected = verified.continuation.slice(proof.consumed);
      if (
        !expected.length ||
        JSON.stringify(expected.map((p) => p.event)) !==
          JSON.stringify(advice.continuation.map((p) => p.event))
      )
        return null;
      const replayUnits =
        proof.kind === 'left-scoring-foundation' ? advice.witness.length : 0;
      if (
        replayUnits &&
        ((options.now || (() => Date.now()))() >=
          (options.deadline ?? Infinity) ||
          (verified.visited || 0) + replayUnits > (options.maxNodes ?? 12000))
      )
        return null;
      const r = R.replay(observe(before), advice.witness);
      if (
        !r.valid ||
        r.events.length !== 1 ||
        JSON.stringify(expected[0].event) !== JSON.stringify(event) ||
        JSON.stringify(r.events[0]) !== JSON.stringify(event) ||
        (proof.kind !== undefined && !ordinaryRightEligible(r.events[0])) ||
        !sameObservedResult(r.state, observe(after))
      )
        return null;
      const tracker = { nodes: (verified.visited || 0) + replayUnits },
        suffix = constructionAdvice(
          observe(after),
          { ...proof, consumed: proof.consumed + 1 },
          options.deadline,
          options.now,
          Math.max(0, (options.maxNodes ?? 12000) - tracker.nodes),
          tracker,
          options,
        );
      if (suffix) suffix.metrics.nodes = tracker.nodes;
      return suffix;
    }
    function continueCommitment(
      before,
      after,
      advice,
      actualEvent = after?.lastEvent,
      options = {},
    ) {
      try {
        options = prepareResourceOptions(after, options);
      } catch {
        return null;
      }
      if (!resourceAvailable(after, options)) return null;
      if (advice?.evidence?.strategy === 'reset-coach')
        return Reset.continuation(before, after, advice, actualEvent, {
          ...options,
          deadline:
            options.deadline ?? (options.now || (() => Date.now()))() + 150,
          maxNodes: options.maxNodes ?? 12000,
        });
      if (
        advice?.recommendation?.kind === 'risky' ||
        advice?.status === 'recommended-risky-placement'
      )
        return null;
      options = { ...options, [pendingLHint]: advice?.evidence?.pendingLStage };
      if (advice?.evidence?.construction) {
        const now = options.now || (() => Date.now()),
          deadline = options.deadline ?? now() + 150,
          maxNodes = options.maxNodes ?? 12000,
          suffix = continueConstruction(before, after, advice, actualEvent, {
            ...options,
            now,
            deadline,
            maxNodes,
          });
        if (!suffix) return null;
        const resources = checkedResourceEndpoint(
          after,
          suffix.continuation,
          constructionPolicyOptions(suffix, {
            ...options,
            now,
            deadline,
            maxNodes: Math.max(0, maxNodes - suffix.metrics.nodes),
          }),
        );
        suffix.metrics.nodes += resources.visited || 0;
        if (!resources.valid) return null;
        const access = A.prefix(observe(after), suffix.continuation, {
          notches: H.resolve(after, options.patternHistory),
          deadline,
          now,
          maxNodes: Math.max(0, maxNodes - suffix.metrics.nodes),
        });
        suffix.metrics.nodes += access.visited;
        if (access.reachable !== true) return null;
        if (
          ['left-support', 'left-scoring-foundation'].includes(
            advice.evidence.construction.kind,
          ) &&
          (now() >= deadline || suffix.metrics.nodes > maxNodes)
        )
          return null;
        return {
          ...suffix,
          metrics: {
            ...suffix.metrics,
            certifiedHorizon: suffix.continuation.length,
          },
          evidence: {
            ...suffix.evidence,
            resourceObligations: {
              status: 'checked',
              binding: M.rootBinding(resources.resource),
              delayedDPlans: resources.delayedDPlans,
              checkedIExits: resources.checkedIExits,
              ...resourceFacts(resources.resource),
            },
          },
        };
      }
      if (!advice?.continuation?.length || advice.continuation.length < 2)
        return null;
      let origin, s;
      try {
        origin = observe(before);
        s = observe(after);
      } catch {
        return null;
      }
      if (R.validate(origin).length || R.validate(s).length) return null;
      const first = R.replay(origin, advice.continuation[0].witness);
      if (
        !first.valid ||
        first.events.length !== 1 ||
        !actualEvent ||
        JSON.stringify(first.events[0]) !== JSON.stringify(actualEvent) ||
        !S.canonicalClear(actualEvent) ||
        !ordinaryRightEligible(first.events[0]) ||
        !sameObservedResult(first.state, s)
      )
        return null;
      const savedRepair = advice.evidence?.coveredRepairPlan;
      // options belongs to AFTER the lock. Do not validate that history against
      // the old observation when there was no original repair plan to preserve.
      const originalRepair = savedRepair
        ? checkedCoveredRepair(
            origin,
            advice.continuation,
            options,
            savedRepair,
          )
        : null;
      if (savedRepair && !originalRepair) return null;
      // A genuine newly admitted roof carries its original certificate. Legacy
      // or forged advice without it cannot create an unrecorded repair exception.
      if (
        !savedRepair &&
        A.newlyCovered(
          origin.board,
          first.state.board,
          first.events[0],
          S.advanceNotches(origin.board, {
            state: first.state,
            event: first.events[0],
          }).pattern,
        ).length
      )
        return null;
      const afterDebt =
        originalRepair?.proof.steps[originalRepair.plan?.consumed ?? 0]
          ?.outstanding || [];
      const pendingPlan =
        originalRepair?.plan && afterDebt.length
          ? {
              ...originalRepair.plan,
              consumed: originalRepair.plan.consumed + 1,
            }
          : null;
      const steps = advice.continuation.slice(1);
      if (!resourceGoal(steps) && !pendingPlan) return null;
      let current = extendForced(s),
        notches = H.resolve(s, options.patternHistory),
        debt = [],
        centerDebt = centerReservationStep(origin, {
          event: first.events[0],
          state: first.state,
        }).debt,
        prior = assess(s.board);
      let continuation = [];
      if (['broken', 'invalid-history'].includes(notches.status)) return null;
      for (const step of steps) {
        const r = R.replay(current, step.witness);
        if (
          !r.valid ||
          r.events.length !== 1 ||
          JSON.stringify(r.events[0]) !== JSON.stringify(step.event) ||
          !S.canonicalClear(r.events[0]) ||
          !ordinaryRightEligible(r.events[0])
        )
          return null;
        const nextPhase = S.advanceNotches(
          current.board,
          { event: r.events[0], state: r.state },
          notches,
        );
        if (!nextPhase.valid) return null;
        const policy = policyWitnesses(current),
          transition = S.transition(
            current,
            { event: r.events[0], state: r.state, ...policy },
            S.assess(r.state, { notches: nextPhase.pattern }),
            { notches },
          );
        if (transition.cycleViolations.length) return null;
        const centerReservation = centerReservationStep(
          current,
          { event: r.events[0], state: r.state },
          centerDebt,
          notches,
        );
        centerDebt = centerReservation.debt;
        const previousState = current,
          previousNotches = notches,
          check = S.advanceNotches(
            current.board,
            { event: r.events[0], state: r.state },
            notches,
          ),
          a = assess(r.state.board);
        if (!check.valid || a.maxHeight >= 20) return null;
        debt = cavityRepairDebt(prior, a, r.events[0], debt);
        if (!continuation.length && debt.length) return null;
        notches = check.pattern;
        prior = a;
        current = r.state;
        continuation.push({
          ...step,
          resultContext: context(current),
          structuralEvidence: {
            ...S.transition(
              previousState,
              { event: r.events[0], state: r.state },
              S.assess(r.state, { notches }),
              { notches: previousNotches },
            ),
            structure: S.assess(r.state, { notches }),
            centerReservation,
            leftRepair: step.structuralEvidence?.leftRepair ?? null,
            ...(step.structuralEvidence?.hangingSAccommodation
              ? {
                  hangingSAccommodation:
                    step.structuralEvidence.hangingSAccommodation,
                }
              : {}),
          },
        });
      }
      continuation = refreshLeftRepairs(s, continuation, options);
      if (!continuation) return null;
      const bounds = {
          ...options,
          maxNodes: options.maxNodes ?? 12000,
          deadline:
            options.deadline ?? (options.now || (() => Date.now()))() + 150,
        },
        resources = checkedResourceEndpoint(s, continuation, bounds);
      if (!resources.valid) return null;
      if (
        debt.length ||
        centerDebt.length ||
        !prior.regionalSupport ||
        (!resourceGoal(continuation) && !pendingPlan)
      )
        return null;
      const repair = checkedCoveredRepair(
        s,
        continuation,
        options,
        pendingPlan,
      );
      if (!repair) return null;
      const head = continuation[0],
        access = A.prefix(s, continuation, {
          ...bounds,
          notches: H.resolve(s, options.patternHistory),
          maxNodes: Math.max(0, bounds.maxNodes - resources.visited),
        });
      if (access.reachable !== true) return null;
      return {
        ...advice,
        target: head.target,
        witness: head.witness,
        hold: head.witness.includes('HOLD'),
        holdCount: holdCount(head),
        continuation: repair.steps,
        context: context(s),
        revision: s.revision,
        metrics: {
          ...advice.metrics,
          certifiedHorizon: continuation.length,
          revalidationNodes: resources.visited + access.visited,
        },
        ...pendingLPresentation(
          continuation,
          prior,
          null,
          resources.repair,
          resources.delayedDPlans,
        ),
        evidence: {
          ...advice.evidence,
          checkedIAllocation: null,
          pendingLSelection: null,
          coveredRepair: repair.proof,
          coveredRepairPlan: repair.plan,
          pendingLStage: pendingLProof(resources.repair),
          cycleResources: cycleResources(continuation),
          commitmentRetained: true,
          resourceObligations: {
            status: 'checked',
            binding: resourceBinding(s, options),
            delayedDPlans: resources.delayedDPlans,
            checkedIExits: resources.checkedIExits,
            ...resourceFacts(resources.resource),
          },
        },
      };
    }
    function context(s) {
      return JSON.stringify([
        s.rules,
        s.board,
        s.hold,
        s.canHold,
        s.queue,
        s.bag ?? null,
        s.active?.type,
      ]);
    }
    function stateKey(s) {
      return JSON.stringify([
        s.rules,
        s.board,
        s.active,
        s.hold,
        s.canHold,
        s.queue,
        s.bag ?? null,
      ]);
    }
    function nodeKey(n) {
      return (
        stateKey(n.state) +
        ':leftRoutes:' +
        LR.key(n.leftRoutes || []) +
        ':notches:' +
        n.notches.status +
        ':' +
        n.notches.anchorRow +
        ':cavities:' +
        JSON.stringify(
          n.cavityDebt.slice().sort(([ax, ay], [bx, by]) => ax - bx || ay - by),
        ) +
        ':coveredRepair:' +
        JSON.stringify(
          (n.coveredRepairDebt || [])
            .slice()
            .sort(([ax, ay], [bx, by]) => ax - bx || ay - by),
        ) +
        ':center:' +
        JSON.stringify(n.centerDebt) +
        ':centerContinuity:' +
        Boolean(n.centerContinuityDebt) +
        ':rootSeal:' +
        Boolean(n.path[0].structuralEvidence.cavityRepair.cells.length) +
        ':resources:' +
        (n.resources ? M.binding(n.resources) : 'none')
      );
    }
    function extendForced(state) {
      if (!state.bag || state.bag.error) return state;
      const type = B.forcedNext(state.bag);
      return type
        ? {
            ...state,
            queue: [...state.queue, type],
            bag: B.consume(state.bag, type),
          }
        : state;
    }
    // Only an actually verified first-TSD allocation can leave this narrow quality
    // obligation pending. Projected progress is a preference, never an allowance or
    // a replacement for the existing access, cycle, notch and resource certificates.
    function openingQualityOrder(a, b) {
      if (a.openingQualityProgress == null || b.openingQualityProgress == null)
        return 0;
      const center = (b.centerContinuity ?? 0) - (a.centerContinuity ?? 0);
      return center || b.openingQualityProgress - a.openingQualityProgress;
    }
    function compare(a, b) {
      for (let i = 0; i < a.rank.length; i++) {
        if (i === 3) {
          const quality = openingQualityOrder(a, b);
          if (quality) return quality;
        }
        if (a.rank[i] !== b.rank[i]) return b.rank[i] - a.rank[i];
      }
      return a.key.localeCompare(b.key);
    }
    // A three-row motif cannot certify a deeper missing column beneath it.
    // Ordered center partners fit within a tetromino-height (three-step) envelope;
    // taller open deficits remain legal, but require an actually completed repair.
    const reusableCenter = (c) =>
      (!c.foundation || c.foundation.status === 'aligned') &&
      c.status !== 'unrecognized' &&
      c.patternSupport === 'reference-supported' &&
      (!c.profile || Math.max(...c.profile) - Math.min(...c.profile) <= 3);
    // Ordinary Center search uses positive modular-pattern evidence, not merely a
    // score penalty for an arbitrary silhouette. This is a conservative engine
    // admission boundary, not a claim that other legal constructions are impossible.
    // Keep this out of nodeFor/shared roots: independently replayed finite repair
    // producers must retain their non-modular intermediate placements (e.g. OSIO).
    const supportedCenterPattern = (c) =>
      c.patternSupport === 'reference-supported' &&
      c.foundation?.status === 'aligned';
    function ordinaryCenterEligible(before, p, notches) {
      if (!S.leftCenterJAllowed(before, p, notches)) return false;
      if (
        p.event.lines !== 0 ||
        !p.event.cells.every(([x]) => x >= 4 && x <= 6)
      )
        return true;
      const phase = S.advanceNotches(
        before.board,
        p,
        notches ?? S.notchPattern(before.board),
      );
      return (
        phase.valid &&
        supportedCenterPattern(
          S.geometry(p.state.board, { notches: phase.pattern }).center,
        )
      );
    }
    function centerContinuityStep(before, after, event, debt = false) {
      return (
        !reusableCenter(after) &&
        (debt || (event.lines === 0 && reusableCenter(before)))
      );
    }
    function compareConstruction(a, b) {
      for (let i = 0; i < a.rank.length; i++) {
        // Do not trade an established reusable center for unresolved construction
        // merely to improve an endpoint score or cash a nearby double. Temporary
        // departures remain legal and regain this preference after actual repair.
        if (i === 3 && (a.centerContinuity ?? 0) !== (b.centerContinuity ?? 0))
          return (b.centerContinuity ?? 0) - (a.centerContinuity ?? 0);
        if (i === 3) {
          const quality = openingQualityOrder(a, b);
          if (quality) return quality;
        }
        if (a.rank[i] !== b.rank[i]) return b.rank[i] - a.rank[i];
      }
      return a.key.localeCompare(b.key);
    }
    // Keep the legacy comparator (and its deterministic fallback) unchanged.
    // Reorder only slots belonging to the SAME complete continuation equivalence
    // class. A pairwise "same horizon" comparator would not be transitive when a
    // third, unequal-horizon candidate is interleaved by its target key.
    function extraZTieClass(n) {
      const r = n.resources,
        a = n.assessment;
      if (
        !n.extraZPreservable ||
        !r ||
        !['available', 'used'].includes(r.extraZ) ||
        !n.path.length ||
        !n.qualified ||
        !n.notchValid ||
        n.cycleDebt ||
        !certifiedCavities(n) ||
        a.maxHeight >= 20 ||
        !a.regionalSupport ||
        a.right.entry?.status === 'unresolved-budget' ||
        r.violations.length ||
        r.centerBlocked ||
        r.tCollision ||
        r.pendingCenter.length ||
        r.hangingS.length ||
        r.hangingL.length ||
        r.uncertainty?.S.count ||
        r.uncertainty?.L.count
      )
        return null;
      let spendingClass;
      try {
        spendingClass = M.spendNeutralBinding(r);
      } catch {
        return null;
      }
      // Exact existing quality values, horizon, debt and live identity supply must
      // match. Neither a structural-band tie alone nor an unused physical Z is
      // equivalent. No arbitrary ordering is introduced between different classes.
      return JSON.stringify([
        n.path.length,
        n.path.map((_, i) => cycleResources(n.path.slice(0, i + 1))),
        n.rank,
        n.structuralScore,
        n.centerContinuity,
        n.openingQualityProgress,
        n.dependencyDebt,
        n.entryDebt,
        a.maxHeight,
        a.sealed,
        a.covered,
        a.estimate,
        spendingClass,
      ]);
    }
    function orderContinuations(nodes) {
      const ordered = [...nodes].sort(compareConstruction),
        groups = new Map();
      for (let i = 0; i < ordered.length; i++) {
        const key =
          ordered[i].continuationChecked === true
            ? extraZTieClass(ordered[i])
            : null;
        if (key === null) continue;
        if (!groups.has(key)) groups.set(key, []);
        groups.get(key).push(i);
      }
      for (const slots of groups.values()) {
        const members = slots.map((i) => ordered[i]);
        if (
          !members.some((n) => n.resources.extraZ === 'available') ||
          !members.some((n) => n.resources.extraZ === 'used')
        )
          continue;
        const preferred = members
          .filter((n) => n.resources.extraZ === 'available')
          .concat(members.filter((n) => n.resources.extraZ === 'used'));
        slots.forEach((slot, i) => {
          ordered[slot] = preferred[i];
        });
      }
      return ordered;
    }
    // Certify the legacy winner first. A speculative preserving challenger may
    // exhaust a proof budget, but cannot take away an already executable route.
    function preserveExtraZ(baseline, nodes, { protect, certify }) {
      const key = baseline && extraZTieClass(baseline);
      if (key == null || baseline.resources.extraZ !== 'used') return baseline;
      const challengers = nodes
        .filter(
          (n) =>
            n !== baseline &&
            n.resources?.extraZ === 'available' &&
            extraZTieClass(n) === key,
        )
        .sort(compareConstruction);
      if (!challengers.length || !protect(baseline)) return baseline;
      for (const n of challengers) if (certify(n)) return n;
      return baseline;
    }
    // Compare only identities drawn from the literal public observation. Forced
    // bag extensions and empty-HOLD extra draws cannot buy a longer horizon.
    // Certification/replay is separate; this helper never supplies admission.
    function publicDrawHorizon(raw, path, summary) {
      const r = summary.instances;
      if (!r) return null;
      const subject = (p) =>
          p ? { id: p.id, type: p.type, bag: p.bag } : null,
        forcedTail = extendForced(raw).queue.slice(raw.queue.length),
        drawn = [],
        placed = [];
      let active = subject(r.active),
        hold = subject(r.hold),
        queue = r.queue.map(subject);
      const draw = () => {
        const p = queue.shift() ?? null;
        if (p) drawn.push(p.id);
        return p;
      };
      for (const p of path) {
        for (const action of p.witness)
          if (action === 'HOLD') {
            if (!active) return null;
            if (hold) {
              const previous = active;
              active = hold;
              hold = previous;
            } else {
              hold = active;
              active = draw();
            }
          }
        if (
          !active ||
          active.type !== p.event.type ||
          !Number.isInteger(active.id) ||
          active.id <= 0
        )
          return null;
        placed.push(active.id);
        active = draw();
        // A generated node may include a uniquely forced tail; it is not part of
        // this deliberately literal visible comparison, even if no lock used it.
        if (
          (active?.type ?? null) !== (p.state.active?.type ?? null) ||
          (hold?.type ?? null) !== p.state.hold ||
          JSON.stringify([...queue.map((v) => v.type), ...forcedTail]) !==
            JSON.stringify(p.state.queue)
        )
          return null;
      }
      return { draws: drawn.length, drawn, placed, active, hold, queue };
    }
    function exactAllocationPrefix(node, prefix) {
      return (
        node.path.length >= prefix.path.length &&
        prefix.path.every(
          (p, i) =>
            JSON.stringify(p.witness) ===
              JSON.stringify(node.path[i].witness) &&
            JSON.stringify(p.event) === JSON.stringify(node.path[i].event) &&
            stateKey(p.state) === stateKey(node.path[i].state),
        )
      );
    }
    // Deliberately certify only the strongest already compatible reference. A
    // failed/unfinished proof must not silently choose a weaker comparison target.
    function certifyStrongestAllocation(nodes, certify) {
      const strongest = orderContinuations(nodes)[0];
      return strongest && certify(strongest) === true ? strongest : null;
    }
    function supportedSLComparison(
      candidate,
      reference,
      {
        candidateDraw,
        referenceDraw,
        original = reference,
        initialResources = null,
      } = {},
    ) {
      const result = {
        allowed: false,
        reason: 'comparison-unknown',
        candidateHorizon: candidate?.path.length ?? null,
        referenceHorizon: reference?.path.length ?? null,
        candidateDraw: candidateDraw ?? null,
        referenceDraw: referenceDraw ?? null,
      };
      if (!candidate || !reference)
        return { ...result, reason: 'missing-equal-horizon-reference' };
      if (candidate.path.length !== reference.path.length)
        return { ...result, reason: 'unequal-lock-horizon' };
      if (!candidateDraw || !referenceDraw)
        return { ...result, reason: 'unknown-public-draw-horizon' };
      if (
        candidateDraw.draws !== referenceDraw.draws ||
        JSON.stringify(candidateDraw.drawn) !==
          JSON.stringify(referenceDraw.drawn)
      )
        return { ...result, reason: 'unequal-public-draw-horizon' };
      const certified = (n) =>
        n.continuationChecked === true &&
        n.qualified &&
        n.notchValid &&
        !n.cycleDebt &&
        certifiedCavities(n) &&
        n.assessment.maxHeight < 20 &&
        n.assessment.regionalSupport &&
        n.assessment.right.entry?.status !== 'unresolved-budget';
      if (!certified(candidate) || !certified(reference))
        return { ...result, reason: 'uncertified-comparison' };
      const outstanding = (n) =>
        n.resources?.originalOutstanding?.slice() ?? [];
      const facts = (n) => ({
        leftScore: n.assessment.leftContext?.score,
        leftContext: n.assessment.leftContext,
        leftCovered: n.assessment.structure.left.covered,
        leftSealed: n.assessment.leftSealed,
        maxHeight: n.assessment.maxHeight,
        sealed: n.assessment.sealed,
        covered: n.assessment.covered,
        damageSealed: n.assessment.damageSealed,
        damageCovered: n.assessment.damageCovered,
        structuralScore: n.structuralScore,
        structuralRank: n.rank,
        centerContinuity: n.centerContinuity,
        dependencyDebt: n.dependencyDebt,
        entryDebt: n.entryDebt,
        center: n.assessment.structure.center,
        right: n.assessment.structure.right,
        entry: n.assessment.right.entry ?? null,
        intentionalReservoir: n.assessment.intentionalReservoir ?? null,
        originalOutstanding: outstanding(n),
        schedule: scoringSchedule(n.path),
        resources: cycleResources(n.path),
        extraZ: n.resources?.extraZ,
      });
      const a = facts(candidate),
        b = facts(reference);
      Object.assign(result, { candidate: a, reference: b });
      if (!Number.isFinite(a.leftScore) || !Number.isFinite(b.leftScore))
        return { ...result, reason: 'unknown-left-evaluation' };
      const schedule = scoringReplacement(candidate, reference, reference),
        goal = original && coversResourceGoal(candidate, original);
      // Stricter than the general retained-goal delay exception: this optional
      // preference never delays any actual canonical score in its reference.
      if (
        !goal ||
        !schedule.allowed ||
        schedule.delayed.length ||
        a.resources.tsds < b.resources.tsds ||
        a.resources.quads < b.resources.quads
      )
        return { ...result, reason: 'score-or-original-goal-regression' };
      if (
        a.originalOutstanding.some(
          (key) => !b.originalOutstanding.includes(key),
        )
      )
        return { ...result, reason: 'original-resource-obligation-regression' };
      if (
        a.resources.quads + a.resources.outstandingPocket <
        b.resources.quads + b.resources.outstandingPocket
      )
        return { ...result, reason: 'cleanup-progress-regression' };
      if (
        a.leftCovered > b.leftCovered ||
        a.leftSealed > b.leftSealed ||
        a.maxHeight > b.maxHeight ||
        a.sealed > b.sealed ||
        a.damageSealed > b.damageSealed ||
        a.centerContinuity < b.centerContinuity ||
        a.dependencyDebt > b.dependencyDebt ||
        a.entryDebt > b.entryDebt
      )
        return { ...result, reason: 'explicit-safety-quality-regression' };
      if (a.leftScore < b.leftScore)
        return { ...result, reason: 'left-allocation-worse' };
      const earlier = ['tsds', 'quads'].some(
        (kind) =>
          a.schedule[kind].length > b.schedule[kind].length ||
          a.schedule[kind].some(
            (lock, i) =>
              b.schedule[kind][i] !== undefined && lock < b.schedule[kind][i],
          ),
      );
      if (a.leftScore === b.leftScore && !earlier)
        return { ...result, reason: 'no-strict-left-or-score-gain' };
      return {
        ...result,
        allowed: true,
        reason:
          a.leftScore > b.leftScore
            ? 'strict-left-allocation-gain'
            : 'earlier-or-additional-actual-score',
      };
    }
    // Observed identities are replay bindings, not bag guesses or transferable
    // permission. This describes actual supported SL payments and Left S use.
    function placedResource(resource, witness) {
      if (!resource) return null;
      let active = resource.active,
        hold = resource.hold,
        queue = resource.queue.slice();
      for (const action of witness)
        if (action === 'HOLD') {
          if (hold) {
            const prior = active;
            active = hold;
            hold = prior;
          } else {
            hold = active;
            active = queue.shift() ?? null;
          }
        }
      return active;
    }
    function slAllocationStep(
      before,
      p,
      prior,
      next,
      notches,
      inherited = { paid: [], left: [] },
    ) {
      const out = {
          paid: inherited.paid.slice(),
          left: inherited.left.slice(),
        },
        piece = placedResource(prior, p.witness);
      if (!piece || piece.type !== p.event.type || !next) return out;
      if (
        piece.type === 'S' &&
        !p.event.lines &&
        p.event.cells.every(([x]) => x < 4)
      )
        out.left.push({
          sId: piece.id,
          bag: piece.bag,
          confirmedHanging: prior.hangingS.some((h) => h.id === piece.id),
        });
      if (piece.type === 'L' && !p.event.lines) {
        const completions = S.geometry(before.board, { notches }).center
          .completions;
        for (const pending of prior.pendingCenter.filter(
          (c) => c.family === 'SL',
        )) {
          const exact = (c) =>
            c.piece === 'L' &&
            centerCellsKey(c.cells) === centerCellsKey(p.event.cells);
          if (
            pending.alternatives.some(exact) &&
            completions.some(
              (c) =>
                exact(c) &&
                c.patternSupport === 'reference-supported' &&
                c.resultStatus === 'level',
            ) &&
            !next.pendingCenter.some((c) => c.rootId === pending.rootId)
          )
            out.paid.push({
              sId: pending.rootId,
              sBag: pending.bag,
              lId: piece.id,
              lBag: piece.bag,
            });
        }
      }
      return out;
    }
    function ordinarySAllocationComparison(candidate, reference, options = {}) {
      const base = supportedSLComparison(candidate, reference, options),
        a = candidate?.slAllocation,
        b = reference?.slAllocation,
        cd = options.candidateDraw,
        rd = options.referenceDraw;
      // Reuse every score, resource and hard quality veto. Only the existing Left
      // tier/effort preference is superseded by this explicit allocation policy.
      if (
        !base.allowed &&
        !['left-allocation-worse', 'no-strict-left-or-score-gain'].includes(
          base.reason,
        )
      )
        return base;
      const ids = (d) =>
        d &&
        JSON.stringify({
          placed: d.placed.slice().sort((a, b) => a - b),
          active: d.active,
          hold: d.hold,
          queue: d.queue,
        });
      if (!cd || !rd || ids(cd) !== ids(rd))
        return {
          ...base,
          allowed: false,
          reason: 'unequal-observed-allocation-inventory',
        };
      if (
        !a ||
        !b ||
        new Set(a.paid.map((p) => p.sId)).size !== a.paid.length ||
        new Set(a.paid.map((p) => p.lId)).size !== a.paid.length
      )
        return {
          ...base,
          allowed: false,
          reason: 'unknown-or-duplicated-SL-allocation',
        };
      // Merely swapping which of two S pieces goes Left/Center is neutral. Keep
      // existing confirmed Hanging-S accommodation available without a penalty.
      const spared = b.left.filter(
        (p) => !p.confirmedHanging && a.paid.some((q) => q.sId === p.sId),
      );
      const gain =
        a.paid.length > b.paid.length && a.left.length < b.left.length;
      return {
        ...base,
        allowed: gain && spared.length > 0,
        reason:
          gain && spared.length
            ? 'preferred-complete-SL-allocation'
            : 'no-complete-SL-allocation-gain',
        allocation: {
          candidate: a,
          reference: b,
          sparedS: spared.map((p) => p.sId),
        },
        leftTierTradeoff:
          (base.candidate?.leftScore ?? 0) - (base.reference?.leftScore ?? 0),
      };
    }
    // This comparator is local to actual finite tail endpoints. Preserve the
    // existing safety/Center/structural/scoring priorities, then compare realized
    // Left value before input effort. It is not a change to main-beam ranking.
    function compareSLTail(a, b) {
      for (let i = 0; i < 5; i++) {
        if (i === 3) {
          const center = (b.centerContinuity ?? 0) - (a.centerContinuity ?? 0);
          if (center) return center;
          const quality = openingQualityOrder(a, b);
          if (quality) return quality;
        }
        if (a.rank[i] !== b.rank[i]) return b.rank[i] - a.rank[i];
      }
      const left =
        (b.assessment.leftContext?.score ?? -Infinity) -
        (a.assessment.leftContext?.score ?? -Infinity);
      return left || compareConstruction(a, b);
    }
    function qualifiedSLTailOrder(nodes, qualify) {
      for (const node of nodes) if (qualify(node) !== true) return null;
      return nodes.slice().sort(compareSLTail);
    }
    function visibleSLTailComparison(candidate, reference, options = {}) {
      const base = supportedSLComparison(candidate, reference, options),
        cd = options.candidateDraw,
        rd = options.referenceDraw;
      if (!base.allowed) return base;
      if (
        resourceGoalPrefix(candidate.path, candidate.path) !==
        candidate.path.length
      )
        return {
          ...base,
          allowed: false,
          reason: 'tail-not-retained-by-resource-goal',
        };
      const inventory = (d) =>
        d &&
        JSON.stringify({
          placed: d.placed.slice().sort((a, b) => a - b),
          drawn: d.drawn,
          active: d.active,
          hold: d.hold,
          queue: d.queue,
        });
      if (!cd || !rd || inventory(cd) !== inventory(rd))
        return {
          ...base,
          allowed: false,
          reason: 'unequal-observed-tail-inventory',
        };
      const paid = (n) =>
        JSON.stringify(
          (n.slAllocation?.paid ?? [])
            .map((p) => [p.sId, p.lId])
            .sort((a, b) => a[0] - b[0] || a[1] - b[1]),
        );
      if (
        !candidate.slAllocation?.paid.length ||
        paid(candidate) !== paid(reference) ||
        candidate.slAllocation.left.length !==
          reference.slAllocation.left.length
      )
        return {
          ...base,
          allowed: false,
          reason: 'unequal-completed-SL-allocation',
        };
      if (candidate.rank[3] < reference.rank[3])
        return {
          ...base,
          allowed: false,
          reason: 'tail-structural-band-regression',
        };
      if (!(base.candidate.leftScore > base.reference.leftScore))
        return {
          ...base,
          allowed: false,
          reason: 'no-realized-tail-left-gain',
        };
      return {
        ...base,
        allowed: true,
        reason: 'strict-visible-tail-left-gain',
      };
    }
    // Same paid pair, different surrounding allocation. The S must already be an
    // observed root obligation; a new Center S or a guessed future L is no credit.
    function pendingSLAllocationComparison(candidate, reference, options = {}) {
      const base = visibleSLTailComparison(candidate, reference, options);
      if (!base.allowed) return base;
      const root = options.initialResources,
        pending = root?.pendingCenter.filter((p) => p.family === 'SL') ?? [];
      if (
        pending.length !== 1 ||
        root.pendingCenter.length !== 1 ||
        !Number.isInteger(pending[0].rootId) ||
        pending[0].rootId <= 0 ||
        pending[0].lost
      )
        return {
          ...base,
          allowed: false,
          reason: 'unknown-original-pending-SL',
        };
      const visible = new Set(
        [root.active, root.hold, ...root.queue]
          .filter((p) => p?.type === 'L' && Number.isInteger(p.id) && p.id > 0)
          .map((p) => p.id),
      );
      const paid = candidate.slAllocation.paid.filter(
        (p) => p.sId === pending[0].rootId && visible.has(p.lId),
      );
      if (
        paid.length !== 1 ||
        candidate.slAllocation.paid.length !== 1 ||
        candidate.slAllocation.left.length ||
        candidate.path.at(-1).event.type !== 'L' ||
        options.candidateDraw.placed.at(-1) !== paid[0].lId ||
        candidate.resources.pendingCenter.length
      )
        return {
          ...base,
          allowed: false,
          reason: 'missing-actual-last-L-payment',
        };
      const noNewObligation = (n) =>
        !n.resources.introducedUnclassified?.length &&
        ['S', 'L'].every((kind) =>
          (n.resources.uncertainty?.[kind]?.aggregate ?? []).every(
            (count, i) =>
              count <= (root.uncertainty?.[kind]?.aggregate[i] ?? 0),
          ),
        ) &&
        ['hangingS', 'hangingL', 'unclassifiedS', 'unclassifiedL'].every(
          (key) =>
            (n.resources[key] ?? []).every((p) =>
              (root[key] ?? []).some(
                (q) => JSON.stringify(p) === JSON.stringify(q),
              ),
            ),
        );
      if (!noNewObligation(candidate) || !noNewObligation(reference))
        return {
          ...base,
          allowed: false,
          reason: 'new-pending-SL-resource-obligation',
        };
      try {
        if (
          M.allocationBinding(candidate.resources) !==
          M.allocationBinding(reference.resources)
        )
          return {
            ...base,
            allowed: false,
            reason: 'unequal-pending-SL-resource-binding',
          };
      } catch {
        return {
          ...base,
          allowed: false,
          reason: 'untrusted-pending-SL-resource-view',
        };
      }
      return {
        ...base,
        allowed: true,
        reason: 'strict-pending-SL-surrounding-gain',
        paid: clone(paid[0]),
      };
    }
    function nodeFor(
      p,
      parent,
      initial,
      rootIndex,
      readAssessment = assess,
      rejectKnownInvalid = false,
    ) {
      const assessment = readAssessment(p.state.board),
        path = [...(parent?.path ?? []), p];
      const before = parent?.state ?? initial.state,
        priorNotches = parent?.notches ?? initial.notches;
      const notchCheck = S.advanceNotches(before.board, p, priorNotches);
      const structure = S.assess(p.state, { notches: notchCheck.pattern });
      const transition = S.transition(before, p, structure, {
        notches: priorNotches,
      });
      if (!ordinaryRightEligible(p.event))
        transition.cycleViolations.push('ordinary-right-requires-Z-T-I');
      // The ordinary callers discard these nodes unconditionally. Stop before
      // projecting resources or annotating a shared placement. Finite preparation
      // and repair producers retain their existing construction/evidence path.
      if (
        rejectKnownInvalid &&
        (!notchCheck.valid ||
          transition.cycleViolations.length ||
          parent?.cycleDebt)
      )
        return null;
      const dPending = L.isD(p.state.board); // Geometry is known; no creation history is inferred.

      transition.futureNotches = notchCheck;
      // Eligible crossings still carry their outstanding dependencies. The Right
      // role gate has no repair/benefit exception for an S/J/L/O crossing.
      const dependencyDebt = Math.max(
        0,
        (parent?.dependencyDebt ?? 0) + transition.dependencyDebt,
      );
      const priorAssessment = parent?.assessment ?? initial;
      const cavityDebt = cavityRepairDebt(
        priorAssessment,
        assessment,
        p.event,
        parent?.cavityDebt,
      );
      const coveredRepairDebt = A.repairStep(
        before.board,
        p.state.board,
        p.event,
        parent?.coveredRepairDebt ?? initial.coveredRepair?.cells ?? [],
        notchCheck.pattern,
      );
      const centerReservation = centerReservationStep(
          before,
          p,
          parent?.centerDebt,
          priorNotches,
        ),
        centerDebt = centerReservation.debt;
      const resources = initial.resources
        ? M.step(before, p, parent?.resources ?? initial.resources)
        : null;
      const slAllocation = slAllocationStep(
        before,
        p,
        parent?.resources ?? initial.resources,
        resources,
        priorNotches,
        parent?.slAllocation,
      );
      // A prepared scoring cavity is an access obligation, not just an endpoint
      // bonus. Losing its geometry without clearing is a repair commitment; a later
      // checked rebuilding prefix can restore it. Geometry alone is not entry proof.
      const losesEntry =
        priorAssessment.right.slots.length > 0 &&
        !assessment.right.slots.length &&
        p.event.lines === 0;
      const scoredCycle =
        (p.event.spin === 'full' && p.event.lines === 2) || p.event.lines === 4;
      const entryDebt =
        assessment.right.slots.length || scoredCycle
          ? 0
          : Math.max(parent?.entryDebt ?? 0, losesEntry ? 1 : 0);
      assessment.structure = structure;
      assessment.obligations = structure.obligations.concat(
        assessment.obligations.filter((o) => o.kind === 'T-slot'),
      );
      const damage = Math.max(0, assessment.leftSealed - initial.leftSealed);
      const safe = assessment.maxHeight < 20 && !p.event.topOut;
      const headroomRisk = Math.max(0, assessment.maxHeight - 14) ** 2;
      // Phase follows the projected ledger after this actual lock. The root's
      // replay-validated authority constrains unknown history, not early→late flow.
      const coach = coaches.project(
        resources,
        parent?.assessment.coachPhase ??
          coaches.forResources(initial.resources).phase,
      );
      const leftContext = coach.evaluateLeft(p.state, {
        heights: assessment.heights.slice(0, 4),
        covered: structure.left.covered,
        resources,
        centerDebt,
        center: structure.center,
        right: structure.right,
      });
      assessment.coachPhase = coach.phase;
      const structuralScore =
        structure.supportEstimate +
        assessment.estimate -
        damage * 4 -
        dependencyDebt * 3 -
        headroomRisk -
        entryDebt * 12;
      assessment.leftContext = leftContext;
      assessment.structure.headroomRisk = headroomRisk;
      const tsds = path.filter(
        (v) => v.event.spin === 'full' && v.event.lines === 2,
      ).length;
      const sGoal = initial.protectHangingSGoals
        ? hangingSAccommodationStep(p, parent?.resources ?? initial.resources)
        : null;
      p.structuralEvidence = {
        ...transition,
        ...(sGoal ? { hangingSAccommodation: sGoal } : {}),
        leftRepair: leftRepairStep(
          before,
          p,
          parent?.resources ?? initial.resources,
        ),
        centerPartnerDeficitBefore: (parent?.assessment ?? initial).center
          .partnerDeficit,
        centerPartnerDeficitAfter: assessment.center.partnerDeficit,
        placedPiece: p.event.type,
        structure,
        dependencyDebt,
        entryDebt,
        nonclearScoringGeometryLost: losesEntry,
        centerReservation,
        cavityRepair: {
          status: cavityDebt.length
            ? 'requires-executed-repair'
            : 'no-outstanding-new-internal-cavity',
          cells: cavityDebt,
        },
      };
      // General source/queue preferences only break ties after the numeric
      // priorities, including executed TSD and verified entry. The
      // replay-bound pending-opening quality preference is compared separately,
      // after safety/cycle/Center continuity and before optional structural growth.
      // Contextual Left quality precedes total lines, but cannot
      // override safety, regional/cycle support, structural bands or verified TSD/access.
      // Nearby structural estimates are deliberately comparable. The finite
      // executable TSD then breaks ties; it cannot buy a poorer structural band.
      const cycleDebt =
        (parent?.cycleDebt ?? 0) +
        transition.cycleViolations.length +
        (notchCheck.valid ? 0 : 1) +
        (resources?.violations.length || 0);
      // Experiment: neutralize strategic effort, retaining the rank schema and
      // shortest executable witnesses. Extra-Z equivalence uses this same neutral
      // slot; opening and independent fallback/foundation costs are unchanged.
      const rank = [
        safe ? 1 : 0,
        assessment.regionalSupport ? 1 : 0,
        cycleDebt ? -cycleDebt : 0,
        Math.floor(structuralScore / 4),
        tsds * 2,
        leftContext.score,
        0,
        path.reduce((n, v) => n + v.event.lines, 0),
      ];
      const priorCenter = (
        parent?.assessment.structure ??
        S.geometry(before.board, { notches: priorNotches })
      ).center;
      const centerDisrupted =
        p.event.lines === 0 &&
        reusableCenter(priorCenter) &&
        !reusableCenter(structure.center);
      const centerContinuityDebt = centerContinuityStep(
        priorCenter,
        structure.center,
        p.event,
        parent?.centerContinuityDebt,
      );
      const centerContinuity = centerContinuityDebt ? -1 : 0;
      assessment.structure.centerContinuity = {
        disruptedWithoutClear: centerDisrupted,
        unresolved: centerContinuityDebt,
        endpointReusable: reusableCenter(structure.center),
        preference: centerContinuity,
      };
      // Keep unclassified dispositions unresolved: dropping an identity from the
      // live list is not evidence that it was accommodated. No projected endpoint
      // updates the real replay ledger or manufactures Extra-Z eligibility.
      const openingQualityProgress =
        initial.openingQualityPending && resources
          ? -(
              resources.hangingS.length +
              resources.pendingCenter.length +
              resources.hangingL.length +
              resources.uncertainty.S.count +
              resources.uncertainty.L.count
            )
          : null;
      if (openingQualityProgress !== null)
        assessment.structure.openingQuality = {
          status: 'pending-observed-quality',
          projectedUnresolved: -openingQualityProgress,
          baselineGranted: false,
        };
      const leftRoutes = initial.leftRoutes
        ? LR.advance(
            initial.leftRoutes,
            parent?.leftRoutes ?? initial.leftRoutes.progress,
            before,
            p,
            placedResource(parent?.resources ?? initial.resources, p.witness),
          )
        : [];
      return {
        leftRoutes,
        dPending,
        resources,
        slAllocation,
        ordinarySAllocationEnabled: initial.ordinarySAllocationEnabled === true,
        extraZPreservable: initial.extraZPreservable === true,
        openingQualityProgress,
        centerContinuity,
        centerContinuityDebt,
        state: p.state,
        path,
        notches: notchCheck.pattern,
        notchValid: notchCheck.valid,
        assessment,
        rank,
        structuralScore,
        dependencyDebt,
        entryDebt,
        cycleDebt,
        cavityDebt,
        coveredRepairDebt,
        centerDebt,
        baseEstimateRank: rank[4],
        qualified: !assessment.right.slots.length,
        rootIndex,
        key: JSON.stringify(path[0].target) + ':' + holdCount(path[0]),
      };
    }
    // Scheduling only: histories with the same current position and live resource
    // constraints should not crowd out other positions in the bounded ordinary beam.
    // Never use this key for deduplication, certificate reuse, or resource equality.
    // Full latent histories and exact bindings remain on every selected node.
    // Only complete observed histories after actual maintenance handoff use this
    // scheduling rule; opening probes and partial-history searches retain theirs.
    function historyDiversityEnabled(resources) {
      return Boolean(resources && M.historyDiversityEnabled(resources));
    }
    function diversityKey(n) {
      return (
        nodeKey({ ...n, resources: null }) +
        ':resources:' +
        (n.resources ? M.diversityBinding(n.resources) : 'none')
      );
    }
    function diversify(
      nodes,
      width,
      spreadHistory = false,
      routeFirst = false,
    ) {
      const sorted = [...nodes].sort(
          (a, b) =>
            (routeFirst && LR.compare(a.leftRoutes, b.leftRoutes)) ||
            compare(a, b),
        ),
        chosen = [],
        roots = new Set(),
        groups = new Set(),
        surfaces = new Set(),
        surfaceKeys = new Map();
      const surface = (n) => {
        if (!surfaceKeys.has(n)) surfaceKeys.set(n, diversityKey(n));
        return surfaceKeys.get(n);
      };
      const add = (n) => {
        if (chosen.includes(n)) return false;
        chosen.push(n);
        roots.add(n.rootIndex);
        if (spreadHistory) surfaces.add(surface(n));
        return chosen.length === width;
      };
      if (routeFirst) {
        const signatures = new Set();
        for (const n of sorted) {
          const keys = LR.signatures(n.leftRoutes);
          if (keys.some((k) => !signatures.has(k))) {
            keys.forEach((k) => signatures.add(k));
            if (add(n)) return chosen;
          }
        }
      }
      for (const n of sorted) {
        const first = n.path[0],
          g = [
            first.target.type,
            holdCount(first),
            n.assessment.right.slots.length > 0,
          ].join(':');
        if (!groups.has(g) && (!spreadHistory || !surfaces.has(surface(n)))) {
          groups.add(g);
          if (add(n)) return chosen;
        }
      }
      for (const n of sorted)
        if (
          !roots.has(n.rootIndex) &&
          (!spreadHistory || !surfaces.has(surface(n)))
        ) {
          if (add(n)) return chosen;
        }
      if (spreadHistory)
        for (const n of sorted)
          if (!surfaces.has(surface(n))) {
            if (add(n)) return chosen;
          }
      const exact = new Set(chosen.map((n) => nodeKey(n)));
      for (const n of sorted) {
        const key = nodeKey(n);
        if (!exact.has(key)) {
          exact.add(key);
          if (add(n)) return chosen;
        }
      }
      return chosen;
    }
    // For play confined to Left, three solid rows on both sides of the
    // floor require a vertical I. A later clear or crossing can change that.
    // Count only current cells, with the Left boundary at column four.
    function leftIJobs(board) {
      let count = 0;
      for (let x = 0; x < 4; x++) {
        const top = board.findIndex((row) => row[x] !== '.');
        const end = top < 0 ? board.length : top;
        if (
          end >= 3 &&
          board
            .slice(end - 3, end)
            .every(
              (row) =>
                (!x || row[x - 1] !== '.') && (x === 3 || row[x + 1] !== '.'),
            )
        )
          count++;
      }
      return count;
    }

    // Use the public preview even if the search can infer another piece.
    function supportSContext(raw, s, options, summary) {
      const heldL = s.hold === 'L' && s.active?.type === 'S';
      if (
        (!heldL && !(s.active?.type === 'L' && s.hold === 'S')) ||
        options.openingPhase !== false ||
        options.previous ||
        options.commitment ||
        options.constructionPrevious ||
        !s.canHold
      )
        return null;

      const { state, inventory } = options.obligationContext || {};
      if (
        state?.account?.reset?.status !== 'inactive' ||
        !state.account.allocationVerified ||
        state.center?.pending?.length !== 0 ||
        state.center.debt?.length !== 0 ||
        state.leftGoals?.length !== 0 ||
        state.safety?.coveredCells?.length !== 0 ||
        state.dPending ||
        !Number.isInteger(inventory?.active?.bag) ||
        inventory.active.bag !== inventory.hold?.bag ||
        leftIJobs(s.board)
      )
        return null;

      const shown = observe(raw);
      if (!shown.queue.includes('S')) return null;
      const plan = Reset.consider(shown, summary);
      if (
        plan.status !== 'ordinary-rebuild-preferred' ||
        !plan.supportCells?.left.length
      )
        return null;

      return {
        heldL,
        owed: (heldL ? inventory.active : inventory.hold).id,
        missing: plan.supportCells.left,
      };
    }

    // Preserve one existing slot for a matching Left S after L restores
    // support. Neither this substitution nor its diagnostic certifies a
    // recommendation. Normal admission still has to check the continuation.
    function retainSupportS({ heldL, owed, missing }, frontier, next, layer) {
      const left = (p) => p.event.cells.every(([x]) => x < 4);
      const due = (n) => n.resources.hangingS.some((s) => s.id === owed);
      const prefix = (n) =>
        JSON.stringify(n.path.slice(0, -1).map((p) => [p.event, holdCount(p)]));
      for (const [slot, n] of layer.entries()) {
        const first = n.path[0],
          last = n.path.at(-1);
        if (
          first.event.type !== 'L' ||
          !left(first) ||
          first.event.lines ||
          holdCount(first) !== Number(heldL) ||
          last.event.type !== 'S' ||
          last.event.lines ||
          holdCount(last) !== Number(heldL) ||
          !last.event.cells.every(([x]) => x >= 4 && x < 7) ||
          !n.resources.pendingCenter.length ||
          !due(n) ||
          n.path
            .slice(1, -1)
            .some((p) => p.event.lines || p.event.cells.some(([x]) => x < 7)) ||
          !missing.every(([x, y]) =>
            first.event.cells.some(([a, b]) => a === x && b === y),
          )
        )
          continue;

        const root = frontier.find((t) => t.rootIndex === n.rootIndex);
        if (!root || !due(root)) continue;
        const repair = root.resourceRepair,
          landing = repair?.path?.[0];
        // With L in Hold the S can be paid immediately. With L active the
        // later S may use the same landing, but the held S remains owed.
        if (heldL) {
          if (n.path.length !== 2 || root.resources.hold?.id !== owed) continue;
        } else if (
          !root.continuationChecked ||
          repair?.status !== 'visible-left-S-repair' ||
          !repair.valid ||
          landing?.event.type !== 'S' ||
          !holdCount(landing) ||
          !left(landing) ||
          n.resources.hold?.id !== owed
        )
          continue;

        const before = prefix(n);
        const choices = next.filter((t) => {
          const p = t.path.at(-1);
          if (
            t.rootIndex !== n.rootIndex ||
            !t.qualified ||
            !t.notchValid ||
            t.cycleDebt ||
            !t.assessment.regionalSupport ||
            p.event.type !== 'S' ||
            p.event.lines ||
            holdCount(p) !== holdCount(last) ||
            !left(p) ||
            prefix(t) !== before ||
            t.resources.pendingCenter.length ||
            t.resources.violations.length ||
            t.resources.hasUnclassified ||
            t.coveredRepairDebt.length ||
            !certifiedCavities(t) ||
            leftIJobs(t.state.board) ||
            t.assessment.covered >= n.assessment.covered ||
            t.assessment.sealed > n.assessment.sealed ||
            layer.includes(t)
          )
            return false;
          if (heldL)
            return !t.resources.hangingS.length && !t.resources.hangingL.length;
          return (
            due(t) &&
            t.resources.hold?.id === owed &&
            JSON.stringify(p.event) === JSON.stringify(landing.event) &&
            t.assessment.maxHeight <= n.assessment.maxHeight
          );
        });
        if (choices.length !== 1) continue;
        layer[slot] = choices[0];
        return {
          root: n.rootIndex,
          depth: n.path.length,
          owed,
          paidInBranch: heldL,
        };
      }
      return null;
    }

    // At a true target-key tie, a held O can leave the later visible I a
    // choice of columns. Compare searched continuations on the same horizon.
    // Keep only the saved scoring prefix, never a speculative I instruction.
    function heldOChoice(
      raw,
      options,
      summary,
      commitment,
      fresh,
      saved,
      extensions,
    ) {
      const current = options.obligationContext?.state;
      if (
        raw.hold !== 'O' ||
        !raw.canHold ||
        !extensions?.length ||
        options.openingPhase !== false ||
        options.previous ||
        options.constructionPrevious ||
        options[resetScoringExtension] ||
        current?.account?.reset?.status !== 'inactive' ||
        !current.account.allocationVerified ||
        current.leftGoals.length ||
        current.center.pending.length ||
        current.center.debt.length ||
        current.dPending ||
        current.safety.coveredCells.length ||
        !fresh.continuationChecked ||
        saved.path.length <= commitment.path.length ||
        !commitment.path.some((p) => p.event.lines) ||
        commitment.path[0].event.type !== 'O' ||
        holdCount(commitment.path[0]) !== 1 ||
        fresh.key.localeCompare(saved.key) >= 0 ||
        compareConstruction({ ...fresh, key: saved.key }, saved) !== 0 ||
        fresh.structuralScore !== saved.structuralScore ||
        fresh.assessment.maxHeight !== saved.assessment.maxHeight
      )
        return null;

      const first = (n) => n.path[0].event;
      const last = (n) => n.path.at(-1).event;
      const column = (e) => {
        const x = e.cells[0][0];
        return e.type === 'I' &&
          !e.lines &&
          x < 4 &&
          e.cells.every(([c]) => c === x)
          ? x
          : null;
      };
      const forced = leftWellColumn(fresh.path.at(-2).state.board, last(fresh)),
        primary = column(last(saved));
      if (
        forced === null ||
        primary === null ||
        !first(fresh).cells.every(([x]) => x < 4) ||
        !first(saved).cells.every(([x]) => x < 4) ||
        centerCellsKey(first(fresh).cells) ===
          centerCellsKey(first(saved).cells) ||
        !fresh.path.slice(0, -1).some((p) => column(p.event) !== null) ||
        !saved.path.slice(0, -1).some((p) => column(p.event) !== null)
      )
        return null;

      // Solid Left, no clear, a vertical I. Other columns retain their
      // heights, so this bound does not depend on which nodes survived.
      const solid = (b) =>
        [0, 1, 2, 3].every((x) => {
          const top = b.findIndex((row) => row[x] !== '.');
          return top < 0 || b.slice(top).every((row) => row[x] !== '.');
        });
      const peak = saved.assessment.maxHeight;
      if (
        !solid(raw.board) ||
        leftIJobs(raw.board) ||
        !solid(fresh.path.at(-2).state.board) ||
        fresh.assessment.heights
          .slice(0, 4)
          .some((h, x) => x !== forced && h + last(fresh).cells.length <= peak)
      )
        return null;

      // Use actual public identities, Hold order and every non-Left or
      // scoring event. Changing a partner or a score cannot qualify.
      const same = (a, b) => JSON.stringify(a) === JSON.stringify(b);
      const role = (p) =>
        p.structuralEvidence?.allocation === 'left-filler' &&
        !p.event.lines &&
        p.event.cells.every(([x]) => x < 4)
          ? p.event.type
          : p.event;
      const literal = observe(raw);
      const accounted = (n) => {
        const r = n.resources,
          cycle = cycleResources(n.path);
        return (
          r &&
          n.qualified &&
          n.notchValid &&
          certifiedCavities(n) &&
          !n.cycleDebt &&
          !n.coveredRepairDebt.length &&
          n.assessment.regionalSupport &&
          n.assessment.right.entry?.status !== 'unresolved-budget' &&
          !r.centerBlocked &&
          !r.tCollision &&
          !r.pendingCenter.length &&
          !r.violations.length &&
          !r.hangingS.length &&
          !r.hangingL.length &&
          !r.unclassifiedS.length &&
          !r.unclassifiedL.length &&
          !cycle.outstandingPocket &&
          !cycle.leftRepairs &&
          !cycle.leftFoundations
        );
      };
      const draw = publicDrawHorizon(literal, saved.path, summary);
      const comparable = (n) =>
        accounted(n) &&
        n.assessment.maxHeight <= peak &&
        n.assessment.covered === saved.assessment.covered &&
        n.assessment.sealed === saved.assessment.sealed &&
        same(publicDrawHorizon(literal, n.path, summary), draw) &&
        M.allocationBinding(n.resources) ===
          M.allocationBinding(saved.resources) &&
        (n.slAllocation?.paid?.length ?? 0) ===
          (saved.slAllocation?.paid?.length ?? 0) &&
        same(cycleResources(n.path), cycleResources(saved.path)) &&
        n.path.every(
          (p, i) =>
            holdCount(p) === holdCount(saved.path[i]) &&
            same(role(p), role(saved.path[i])),
        );
      if (
        !draw ||
        !accounted(commitment) ||
        !accounted(saved) ||
        !comparable(fresh) ||
        !solid(fresh.state.board) ||
        leftIJobs(fresh.state.board) ||
        saved.path.some(
          (p) => !solid(p.state.board) || leftIJobs(p.state.board),
        )
      )
        return null;
      const alternative = extensions.find(
        (n) =>
          n !== saved &&
          column(last(n)) !== null &&
          column(last(n)) !== primary &&
          solid(n.state.board) &&
          !leftIJobs(n.state.board) &&
          n.path
            .slice(0, -1)
            .every((p, i) => same(p.event, saved.path[i].event)) &&
          comparable(n),
      );
      if (!alternative) return null;
      return {
        alternative,
        choice: {
          forced: forced + 1,
          columns: [primary + 1, column(last(alternative)) + 1],
          peak,
        },
      };
    }

    function centerPairContext(raw, s, options) {
      const current = options.obligationContext?.state;
      if (
        s.active?.type !== 'T' ||
        s.hold !== 'L' ||
        !s.canHold ||
        options.openingPhase !== false ||
        options.commitment ||
        options.previous ||
        options.constructionPrevious ||
        current?.account?.reset?.status !== 'inactive' ||
        !current.account.allocationVerified ||
        current.center?.pending?.length !== 0 ||
        current.center.debt?.length !== 0 ||
        current.safety?.coveredCells?.length !== 0 ||
        current.leftGoals?.length !== 0 ||
        current.dPending ||
        leftIJobs(s.board)
      )
        return null;
      // Count the actual preview, even if inference extended the search state.
      const shown = observe(raw).queue;
      if (
        shown[0] !== 'O' ||
        shown[1] !== 'J' ||
        !shown.includes('S') ||
        !shown.includes('Z')
      )
        return null;
      return { supply: shown.filter((t) => t === 'I').length, needed: 0 };
    }

    // Use one existing root slot to keep the L/O pairing alive when an
    // alternative Left L would outspend the visible I supply. Neither the
    // floor count nor the S fit certifies a route. Admission still does.
    function retainCenterPair(layer, next, depth, route, admitted) {
      const left = ({ event }) => event.cells.every(([x]) => x < 4);
      const center = ({ event }) => event.cells.every(([x]) => x >= 4 && x < 7);
      const sound = (n) =>
        n.assessment.regionalSupport &&
        certifiedCavities(n) &&
        !n.cycleDebt &&
        !n.coveredRepairDebt.length &&
        !n.resources.pendingCenter.length &&
        !n.resources.violations.length &&
        n.path.every((p) => !p.event.lines);
      // Allow only the estimated structural band to differ.
      const sibling = (a, b) =>
        a.rootIndex === b.rootIndex &&
        a.rank.every((v, i) => i === 3 || v === b.rank[i]) &&
        !layer.includes(a);
      const noWorse = (a, b) =>
        a.assessment.maxHeight <= b.assessment.maxHeight &&
        a.assessment.covered <= b.assessment.covered &&
        a.assessment.sealed <= b.assessment.sealed;
      if (depth === 2) {
        for (const n of layer) {
          const first = n.path[0];
          if (first.event.type === 'L' && left(first) && !first.event.lines)
            route.needed = Math.max(route.needed, leftIJobs(first.state.board));
        }
        if (route.needed <= route.supply) return;
        for (const [i, n] of layer.entries()) {
          const [l, o] = n.path;
          if (
            l.event.type !== 'L' ||
            !center(l) ||
            o.event.type !== 'O' ||
            !left(o) ||
            l.event.lines ||
            o.event.lines
          )
            continue;
          const pairs = next.filter(
            (t) =>
              sibling(t, n) &&
              t.path[1].event.type === 'O' &&
              center(t.path[1]) &&
              t.state.hold === 'T' &&
              t.state.active?.type === 'J' &&
              sound(t) &&
              centerGoalKeys(t.path).length === 1,
          );
          if (pairs.length !== 1) continue;
          layer[i] = pairs[0];
          route.root = n.rootIndex;
          return;
        }
        return;
      }
      if (depth === 3) {
        // A vertical S can stand on a one-step descent. A flat S can
        // bridge a level pair and a third column one row higher.
        const flush = (n) => {
          const h = n.assessment.heights;
          return (
            [0, 1, 2].some((x) => h[x] === h[x + 1] + 1) ||
            [0, 1].some((x) => h[x] === h[x + 1] && h[x + 1] + 1 === h[x + 2])
          );
        };
        const setup = (n) =>
          n.rootIndex === route.root &&
          n.path[1].event.type === 'O' &&
          center(n.path[1]) &&
          n.path[2].event.type === 'J' &&
          left(n.path[2]) &&
          n.resources.hangingS.some((t) => t.known) &&
          sound(n) &&
          !leftIJobs(n.state.board);
        const i = layer.findIndex((n) => setup(n) && !flush(n));
        if (i < 0) return;
        const old = layer[i];
        const fits = next.filter(
          (n) =>
            sibling(n, old) &&
            n.path[1] === old.path[1] &&
            setup(n) &&
            flush(n) &&
            noWorse(n, old),
        );
        if (fits.length === 1) {
          layer[i] = fits[0];
          route.flush = true;
        }
        return;
      }
      // Carry an already admitted double in place of its exact sibling
      // ending in a non-scoring S. A different prefix keeps its own slot.
      if (
        !route.flush ||
        !admitted ||
        admitted.rootIndex !== route.root ||
        admitted.path.length !== depth ||
        !admitted.continuationChecked ||
        layer.includes(admitted)
      )
        return;
      const last = admitted.path.at(-1).event;
      if (last.type !== 'T' || last.spin !== 'full' || last.lines !== 2) return;
      const i = layer.findIndex(
        (n) =>
          n.rootIndex === route.root &&
          n.path.at(-1).event.type === 'S' &&
          !n.path.at(-1).event.lines &&
          n.path.slice(0, -1).every((p, j) => p === admitted.path[j]) &&
          noWorse(admitted, n),
      );
      if (i >= 0) {
        layer[i] = admitted;
        route.protectedScore = depth;
      }
    }

    // An exact level-two Center is a construction state, not generic maintenance
    // readiness. Require a checked one-lock return to the existing strict shape
    // contract, even when retaining an already bound longer S/L continuation.
    function levelBaseReentry(s, initial, base, options, readAssessment, raw) {
      if (
        options.disableConstruction ||
        options.constructionPrevious ||
        initial.maintenanceScope ||
        initial.left.height < 2
      )
        return null;
      const level = S.centerLevelBase(s.board, initial.notches),
        right = S.geometry(s.board, { notches: initial.notches }).right;
      if (
        level.status !== 'phase-aligned-level-base' ||
        level.level !== 2 ||
        right.shapeStatus !== 'cleared-base'
      )
        return null;
      // A saved one-lock re-entry remains a Center resource goal through movement
      // and HOLD. Other pending goals cannot be displaced by this shorter proof.
      const saved = options.commitment,
        path = saved?.advice?.continuation,
        pair =
          Array.isArray(path) &&
          path.length > 1 &&
          path.length <= 7 &&
          saved.advice.evidence?.strategy === 'canonical-right-ST' &&
          s.active?.type === 'S' &&
          s.hold === 'L' &&
          s.canHold &&
          options.allowHold !== false &&
          path[0]?.event?.type === 'S' &&
          path[0].holdCount === 0 &&
          path[1]?.event?.type === 'L' &&
          path[1].holdCount === 1;
      if (saved && path?.length !== 1 && !pair) return null;
      const now = options.now,
        deadline = options.deadline,
        limit = options.maxNodes ?? 45000;
      const metrics = {
        attempted: 1,
        examined: 0,
        verified: 0,
        selected: false,
        candidateScanComplete: false,
      };
      base.metrics.levelBaseReentry = metrics;
      const root = R.placements(s, {
        allowHold: options.allowHold !== false,
        deadline,
        now,
        maxNodes: Math.max(0, limit - base.metrics.nodes),
      });
      base.metrics.nodes += root.visited;
      base.metrics.roots = root.placements.length;
      const unavailable = () => ({
        ...base,
        status:
          root.complete && metrics.candidateScanComplete
            ? 'unsupported-position'
            : 'budget-exhausted',
        reason:
          'No checked one-placement return from this level-two Center base was found. Other continuations may exist.',
        assessment: initial,
      });
      if (!root.complete) return unavailable();
      // A floor-based Right may not expose a geometric capDemand yet. Do not
      // spend or postpone an actually playable Z cap to broaden this S-only fix.
      // Availability comes from these real roots, including empty/double HOLD.
      if (
        root.placements.some(
          (p) =>
            p.event.type === 'Z' &&
            !p.event.lines &&
            p.event.cells.every(([x]) => x >= 7) &&
            S.advanceNotches(s.board, p, initial.notches).valid &&
            S.transition(s, p, undefined, { notches: initial.notches })
              .allocation === 'right-cap-preparation',
        )
      ) {
        metrics.blockedByAvailableCap = true;
        return {
          ...base,
          status: 'no-supported-continuation-found',
          reason:
            'An executable Z cap takes priority over optional Center re-entry. No supported one-lock continuation was certified.',
          assessment: initial,
        };
      }
      const candidates = [];
      for (const [index, p] of root.placements.entries()) {
        if (now() >= deadline) break;
        metrics.examined++;
        if (
          p.event.lines ||
          !S.canonicalClear(p.event) ||
          p.event.type !== 'S' ||
          !p.event.cells.every(([x]) => x >= 4 && x < 7)
        )
          continue;
        const n = nodeFor({ ...p }, null, initial, index, readAssessment);
        if (
          n.cycleDebt ||
          !n.notchValid ||
          !certifiedCavities(n) ||
          n.assessment.maxHeight >= 20 ||
          !n.assessment.regionalSupport ||
          !reusableCenter(n.assessment.structure.center) ||
          n.assessment.right.slots.length
        )
          continue;
        // Existing imported Left damage remains in the assessment. A reserved
        // notch is not access debt, but any other newly roofed cell blocks this
        // deliberately narrow admission rather than borrowing an unproved repair.
        if (A.newlyCovered(s.board, p.state.board, p.event, n.notches).length)
          continue;
        candidates.push(n);
        metrics.verified++;
      }
      metrics.candidateScanComplete =
        metrics.examined === root.placements.length;
      if (pair) {
        // The current S must independently qualify. Retain the entire goal or
        // abstain; a shorter one-lock certificate would discard the suffix.
        const stage = candidates.find(
          (n) =>
            n.path[0].structuralEvidence.allocation ===
              'center-partner-preparation' &&
            JSON.stringify(n.path[0].event) === JSON.stringify(path[0].event),
        );
        if (!stage || !metrics.candidateScanComplete) return unavailable();
        // Bind to the six actual previews and replay literally. The projected
        // planning state may already include a forced end-of-bag piece.
        const checked = boundBaseAdvice(
          observe(raw),
          options,
          base,
          stage.notches,
        );
        if (!checked) {
          const failed = unavailable();
          if (base.metrics.nodes >= limit || now() >= deadline)
            failed.status = 'budget-exhausted';
          failed.reason =
            'Could not verify the entire saved Center continuation from this level-two base.';
          return failed;
        }
        metrics.selected = true;
        return checked;
      }
      let best = candidates.sort(compareConstruction)[0];
      if (saved) {
        const committed = committedNode(
          s,
          saved,
          root.placements,
          initial,
          readAssessment,
        );
        best =
          committed &&
          candidates.find(
            (n) =>
              JSON.stringify(n.path[0].event) ===
                JSON.stringify(committed.path[0].event) &&
              sameObservedResult(committed.state, n.state),
          );
      }
      if (!best) return unavailable();
      const first = best.path[0],
        proof = {
          status: 'checked-one-lock-return',
          level: level.level,
          anchorRow: level.anchorRow,
          existingLeftCovered: best.assessment.structure.left.covered,
        };
      first.structuralEvidence.levelBaseReentry = proof;
      metrics.selected = true;
      base.metrics.depth = 1;
      base.metrics.completeDepth = metrics.candidateScanComplete ? 1 : 0;
      return {
        ...base,
        status: 'recommended-with-verified-prefix',
        target: first.target,
        hold: first.hold,
        holdCount: holdCount(first),
        witness: first.witness,
        ...advicePresentation(best.path, best.assessment),
        continuation: [
          {
            target: first.target,
            hold: first.hold,
            holdCount: holdCount(first),
            witness: first.witness,
            event: first.event,
            resultContext: context(first.state),
            structuralEvidence: first.structuralEvidence,
          },
        ],
        assessment: best.assessment,
        evidence: {
          strategy: 'canonical-right-ST',
          levelBaseReentry: proof,
          cycleResources: cycleResources(best.path),
          commitmentRetained: Boolean(saved),
          futureNotches: best.notches,
          cycleDebt: 0,
          cavityRepair: {
            status: 'verified-prefix-repaired',
            outstandingCells: [],
          },
          verifiedLocks: 1,
          tsdAt: null,
          knownPieceHorizon: s.queue.length + 1,
          rootEnumerationComplete: true,
          budgetExhausted: !metrics.candidateScanComplete || now() >= deadline,
          informationBoundary: !best.state.active,
          initialSealed: initial.sealed,
          endpointSealed: best.assessment.sealed,
          regionalSupport: true,
          channel: best.assessment.channel,
          endpointTEntry: 'not-established',
          unresolvedObligations: best.assessment.obligations,
          structure: best.assessment.structure,
          claim:
            'One executable return to a recognized Center pattern; existing damage and future scoring remain unresolved.',
        },
      };
    }
    // Only the independently checked level return above can supply the
    // post-S notches. Other sparse bases retain the normal height threshold.
    function retainBaseRepair(s, options, postS) {
      try {
        const saved = options.commitment,
          initial = assess(s.board);
        if (
          initial.maintenanceScope ||
          initial.left.height < 2 ||
          (!postS && initial.center.height < 3) ||
          !initial.channel.openBelowStack ||
          (options.maxNodes ?? 45000) <= 0 ||
          options.now() >= options.deadline ||
          !saved?.observation ||
          !resourceKnown(s, options) ||
          JSON.stringify(observe(saved.observation)) !== JSON.stringify(s) ||
          !saved.advice?.evidence?.resourceObligations?.binding ||
          saved.advice.evidence.resourceObligations.binding !==
            resourceBinding(s, options) ||
          saved.advice.evidence.construction ||
          saved.advice.evidence.opening ||
          saved.advice.evidence.strategy === 'reset-coach' ||
          !saved.advice.continuation?.length ||
          saved.advice.continuation.length > 7 ||
          !resourceGoal(saved.advice.continuation)
        )
          return null;
        function validPath(path) {
          if (!Array.isArray(path) || !path.length || path.length > 7)
            return false;
          // Literal replay uses only the observed queue: no forced or guessed refill.
          let current = s;
          for (const step of path) {
            const replay = R.replay(current, step.witness);
            if (
              !replay.valid ||
              replay.events.length !== 1 ||
              JSON.stringify(replay.events[0]) !== JSON.stringify(step.event) ||
              !assess(replay.state.board).regionalSupport
            )
              return false;
            if (postS) {
              if (
                step.witness.filter((a) => a === 'HOLD').length !==
                  step.holdCount ||
                JSON.stringify(step.target) !==
                  JSON.stringify(step.event.target)
              )
                return false;
              if (step === path[1]) {
                const p = { event: replay.events[0], state: replay.state };
                if (
                  S.transition(current, p, undefined, { notches: postS })
                    .allocation !== 'center-completion' ||
                  A.newlyCovered(current.board, p.state.board, p.event, postS)
                    .length
                )
                  return false;
              }
            }
            current = replay.state;
          }
          const endpoint = ordinaryResourceCheck(s, path, options);
          if (!endpoint.valid) return false;
          const r = endpoint.resource,
            state = r.route?.projection?.state;
          if (
            !state ||
            r.pendingCenter.length ||
            r.hangingS.length ||
            r.hangingL.length ||
            r.hasUnclassified ||
            r.violations.length ||
            state.center.debt.length ||
            state.safety.coveredCells.length ||
            state.dPending ||
            state.leftGoals.length
          )
            return false;
          return true;
        }
        if (!validPath(saved.advice.continuation)) return null;
        const checked = revalidate(s, saved.advice, options);
        if (
          !checked ||
          checked.metrics.nodes > (options.maxNodes ?? 45000) ||
          options.now() >= options.deadline ||
          JSON.stringify(
            checked.continuation.map((p) => [p.event, holdCount(p)]),
          ) !==
            JSON.stringify(
              saved.advice.continuation.map((p) => [p.event, holdCount(p)]),
            ) ||
          !validPath(checked.continuation)
        )
          return null;
        // Keep refreshed certificate facts, not execution claims from its old search.
        const evidence = { ...checked.evidence };
        for (const key of [
          'rootEnumerationComplete',
          'budgetExhausted',
          'searchIncomplete',
          'informationBoundary',
          'knownPieceHorizon',
          'initialSealed',
          'gapAccess',
        ])
          delete evidence[key];
        const tsd = checked.continuation.findIndex(
          (step) => step.event.spin === 'full' && step.event.lines === 2,
        );
        return {
          ...checked,
          evidence: {
            ...evidence,
            verifiedLocks: checked.continuation.length,
            tsdAt: tsd < 0 ? null : tsd + 1,
            commitmentRetained: true,
            baseRepairRetained: true,
          },
        };
      } catch {
        return null;
      }
    }
    function boundBaseAdvice(s, options, base, postS = null) {
      const tracker = { nodes: 0 },
        repair = retainBaseRepair(
          s,
          {
            ...options,
            budgetTracker: tracker,
            maxNodes: Math.max(
              0,
              (options.maxNodes ?? 45000) - base.metrics.nodes,
            ),
          },
          postS,
        );
      base.metrics.nodes += tracker.nodes;
      base.metrics.retainedBaseRepairNodes = tracker.nodes;
      if (repair)
        return {
          ...repair,
          metrics: {
            ...base.metrics,
            // Only these counters are refreshed by ordinary revalidation.
            revalidationNodes: repair.metrics.revalidationNodes,
            gapAccessNodes: repair.metrics.gapAccessNodes,
            certifiedHorizon: repair.continuation.length,
            nodes: base.metrics.nodes,
            retainedBaseRepairNodes: tracker.nodes,
          },
          evidence: {
            ...base.evidence,
            ...repair.evidence,
            resetSelection: base.evidence.resetSelection,
          },
        };
      return null;
    }
    function planCore(raw, options = {}) {
      let trace = options.searchTrace;
      const started = Date.now(),
        now = options.now ?? (() => Date.now()),
        deadline =
          options.deadline ??
          (options.timeMs === undefined ? Infinity : now() + options.timeMs);
      let s;
      try {
        s = observe(raw);
      } catch (e) {
        return {
          status: 'invalid-input',
          revision: raw?.revision ?? 0,
          target: null,
          reason:
            'This snapshot could not be read. Check its format and try again.',
          errors: [e.message],
        };
      }
      const errors = R.validate(s);
      if (s.bag) errors.push(...B.validate(s.bag));
      const base = {
        revision: s.revision,
        target: null,
        hold: false,
        holdCount: 0,
        witness: [],
        continuation: [],
        reason: '',
        metrics: {
          nodes: 0,
          roots: 0,
          rootExpanded: 0,
          depth: 0,
          completeDepth: 0,
          elapsedMs: 0,
        },
        context: context(s),
      };
      if (errors.length)
        return {
          ...base,
          status: errors.includes('unsupported-profile')
            ? 'unsupported-profile'
            : 'invalid-input',
          reason:
            'Unsupported or invalid snapshot: ' +
            errors.map((e) => e.replaceAll('-', ' ')).join('; ') +
            '.',
          errors,
        };
      if (s.topOut)
        return {
          ...base,
          status: 'no-supported-continuation-found',
          reason: 'This position has topped out. Reset to continue.',
        };
      if (!s.active)
        return {
          ...base,
          status: 'insufficient-known-pieces',
          reason:
            'This snapshot has no active piece. Import another position or reset.',
        };
      const observedPattern = H.resolve(s, options.patternHistory);
      if (['invalid-history', 'broken'].includes(observedPattern.status))
        return {
          ...base,
          status: 'no-supported-continuation-found',
          reason:
            observedPattern.status === 'broken'
              ? 'A recognized T-slot opening in column 7 is filled. The coach does not support repairing this pattern yet.'
              : 'The recorded scoring-pattern evidence could not be verified. Reset or import a fresh snapshot before continuing.',
        };
      if (
        !options.disableOpening &&
        (options.openingPhase || s.board.every((r) => r === '..........'))
      ) {
        const opening =
            typeof module === 'object' && module.exports
              ? require('./st-opening.js')
              : globalThis.STOpening,
          result = opening.plan(s, { ...options, deadline });
        if (
          result?.target &&
          result.phase === 'maintenance' &&
          result.evidence?.openingHandoff
        )
          options[openingHandoffBoundary]?.(result);
        return result;
      }
      if (!resourceAvailable(s, options))
        return {
          ...base,
          ...unavailableResources(s, resourceInput(s, options).reason),
        };
      // Actual repair obligations come from authenticated history, not a pinned
      // old witness. Fresh alternatives must certify those same current cells.
      const summary = resourceSummary(s, options),
        rootResource = resourceRoot(s, options);
      options = { ...options, resource: rootResource };
      s = M.position(rootResource);
      const readAssessment = createAssessmentReader(),
        initial = readAssessment(s.board);
      initial.state = s;
      initial.notches = H.resolve(s, options.patternHistory);
      initial.coveredRepair = summary.coveredRepair;
      initial.coveredStages = summary.center?.pending;
      initial.resources = rootResource;
      initial.ordinarySAllocationEnabled = !options.disableOrdinarySAllocation;
      initial.extraZPreservable =
        resourceKnown(raw, options) &&
        summary.extraZ?.status === 'available' &&
        Boolean(summary.extraZ.baseline);
      initial.openingQualityPending = Provider.eligibility(
        resourceInput(raw, options),
      ).qualityPending;
      if (!options.disableContourRoutes && !options.constructionPrevious) {
        initial.leftRoutes = LR.prepare(observe(raw), {
          coach: 'midgame',
          resources: rootResource,
          center: initial.structure?.center,
          right: initial.structure?.right,
          allowHold: options.allowHold !== false,
        });
        recordLookup(raw, initial.leftRoutes);
        base.metrics.contourRoutes = {
          ...initial.leftRoutes.stats,
          attempted: false,
          selected: false,
          nodes: 0,
          fallbackReserved: true,
        };
      }
      if (
        !options.disableConstruction &&
        options.constructionPrevious?.evidence?.construction
      ) {
        const tracker = { nodes: 0 },
          retained = revalidate(
            ['left-support', 'left-scoring-foundation'].includes(
              options.constructionPrevious.evidence.construction.kind,
            )
              ? observe(raw)
              : s,
            options.constructionPrevious,
            {
              ...options,
              deadline,
              budgetTracker: tracker,
              maxNodes: Math.min(
                8000,
                Math.max(0, (options.maxNodes ?? 45000) - base.metrics.nodes),
              ),
            },
          );
        base.metrics.nodes += tracker.nodes;
        if (retained) {
          retained.metrics.nodes = base.metrics.nodes;
          return retained;
        }
      }

      if (
        !options.disableConstruction &&
        options.commitment?.advice?.evidence?.construction
      ) {
        const proof = options.commitment.advice.evidence.construction,
          tracker = { nodes: 0 },
          saved = constructionAdvice(
            ['left-support', 'left-scoring-foundation'].includes(proof.kind)
              ? observe(raw)
              : s,
            proof,
            deadline,
            now,
            Math.max(0, (options.maxNodes ?? 45000) - base.metrics.nodes),
            tracker,
            options,
          );
        base.metrics.nodes += tracker.nodes;
        if (saved) {
          // Consider ordinary scoring at the SAME executed horizon. A replacement
          // must re-certify the original public construction and dominate its endpoint,
          // rather than silently abandoning a pending parity/center/Z obligation.
          if (
            !['left-support', 'left-scoring-foundation'].includes(proof.kind) &&
            initial.maintenanceScope &&
            saved.continuation.length <= s.queue.length + 1 &&
            deadline - now() > 100
          ) {
            const ordinary = plan(s, {
              ...options,
              disableConstruction: true,
              deadline,
              commitment: null,
              constructionPrevious: null,
              depth: saved.continuation.length,
              maxNodes: Math.max(
                0,
                (options.maxNodes ?? 45000) - base.metrics.nodes,
              ),
            });
            base.metrics.nodes += ordinary.metrics?.nodes || 0;
            if (
              ordinary.target &&
              ordinary.continuation.length === saved.continuation.length
            ) {
              const candidateProof = {
                  ...proof,
                  steps: [
                    ...proof.steps.slice(0, proof.consumed),
                    ...ordinary.continuation.map((p) => ({
                      witness: p.witness,
                    })),
                  ],
                },
                tracker = { nodes: 0 },
                replacement = constructionAdvice(
                  s,
                  candidateProof,
                  deadline,
                  now,
                  Math.max(0, (options.maxNodes ?? 45000) - base.metrics.nodes),
                  tracker,
                );
              base.metrics.nodes += tracker.nodes;
              if (replacement) {
                const a = replacement.assessment,
                  b = saved.assessment,
                  ma = replacement.metrics.endpointMass,
                  mb = saved.metrics.endpointMass;
                if (
                  a.maxHeight <= b.maxHeight &&
                  ma <= mb &&
                  (a.maxHeight < b.maxHeight || ma < mb)
                ) {
                  replacement.metrics.nodes = base.metrics.nodes;
                  return replacement;
                }
              }
            }
          }
          saved.metrics.elapsedMs = now() - started;
          saved.metrics.nodes = base.metrics.nodes;
          return saved;
        }
      }
      if (
        initial.notches.status === 'broken' ||
        initial.notches.status === 'invalid-history'
      )
        return {
          ...base,
          status: 'no-supported-continuation-found',
          reason:
            'A recognized T-slot opening in column 7 is filled. The coach does not support repairing this pattern yet.',
          assessment: initial,
        };
      const resetDecision = resetCandidate(s, initial);
      base.evidence = { resetSelection: resetDecision };
      const reentry = levelBaseReentry(
        s,
        initial,
        base,
        { ...options, now, deadline },
        readAssessment,
        raw,
      );
      if (reentry) {
        reentry.evidence = {
          ...reentry.evidence,
          resetSelection: {
            ...resetDecision,
            status: reentry.target
              ? 'ordinary-rebuild-preferred'
              : 'uncertified',
            reason: reentry.target
              ? 'A checked one-lock Center rebuild takes precedence over paired-T recovery.'
              : 'The one-lock Center rebuild was not certified; this does not authorize paired-T recovery.',
          },
        };
        reentry.metrics.elapsedMs = Date.now() - started;
        return reentry;
      }
      if (
        !options.disableConstruction &&
        !options[supportedMaintenanceOnly] &&
        resetDecision.status === 'candidate' &&
        X
      ) {
        const repair = X.search(s, {
          timeMs: Math.max(0, Math.min(680, deadline - now() - 70)),
          maxNodes: Math.max(
            0,
            (options.maxNodes ?? 45000) - base.metrics.nodes,
          ),
        });
        base.metrics.nodes += repair.search?.visited || 0;
        if (repair.valid) {
          const tracker = { nodes: 0 },
            advice = constructionAdvice(
              s,
              {
                origin: observe(s),
                steps: repair.continuation.map((p) => ({ witness: p.witness })),
                consumed: 0,
              },
              deadline,
              now,
              Math.max(0, (options.maxNodes ?? 45000) - base.metrics.nodes),
              tracker,
            );
          base.metrics.nodes += tracker.nodes;
          if (advice) {
            advice.metrics.search = repair.search;
            advice.metrics.nodes = base.metrics.nodes;
            advice.metrics.elapsedMs = now() - started;
            return advice;
          }
        }
      }
      if (resetDecision.status === 'candidate')
        base.evidence.resetSelection = {
          ...resetDecision,
          status: options.disableConstruction ? 'disabled' : 'uncertified',
          reason: options.disableConstruction
            ? 'Construction search is disabled; no Reset entry was selected.'
            : 'No complete recovery was certified within the available search budget; a route may still exist.',
        };
      if (!initial.maintenanceScope) {
        const repair = boundBaseAdvice(s, { ...options, now, deadline }, base);
        base.metrics.elapsedMs = Date.now() - started;
        if (repair) {
          repair.metrics.elapsedMs = base.metrics.elapsedMs;
          return repair;
        }
      }
      if (!initial.maintenanceScope)
        return {
          ...base,
          status: 'unsupported-position',
          reason:
            initial.left.height < 2 || initial.center.height < 3
              ? 'The stack is too low for the coach’s supported maintenance patterns. Rebuild manually or choose another position.'
              : 'This position is outside the supported right-side ST patterns. The coach expects established left and center stacks with a lower channel in column 8.',
          assessment: initial,
        };
      // No fixed three-lock cutoff: the finite public inventory (including HOLD
      // and an already deduced forced tail) bounds ordinary search. Explicit depth
      // overrides remain useful for constrained probes; node/time caps still apply.
      const limit = options.maxNodes ?? 45000,
        maxDepth = options.depth ?? s.queue.length + 1 + (s.hold ? 1 : 0),
        width = options.width ?? 8,
        expandedRoots = new Set(),
        accessCache = new Map();
      let stopped = false;
      base.metrics.accessNodes = 0;
      let searchDeadline = deadline,
        searchLimit = limit,
        routeFirst = false;
      // Bounded observational receipt: never sample a clock or decide policy here.
      const recordStop = (branch, details) => {
        const receipt = {
            branch,
            nodes: base.metrics.nodes,
            searchLimit,
            searchDeadline,
            ...details,
          },
          stops =
            base.metrics.searchStops ||
            (base.metrics.searchStops = { count: 0, first: null, last: null });
        for (const key of Object.keys(receipt))
          if (receipt[key] === Infinity) receipt[key] = null;
        stops.count++;
        stops.first ??= receipt;
        stops.last = receipt;
      };
      const usage = options.usageTelemetry
        ? {
            schemaVersion: 1,
            scope: 'maintenance',
            families: {
              cleanupBeforeCap: {
                attempted: 0,
                examined: 0,
                nonISkipped: 0,
                iColumnSkipped: 0,
                iTransitionChecked: 0,
                verified: 0,
                unknown: 0,
              },
              earlyCapFallback: {
                scanEligible: 0,
                attempted: 0,
                verified: 0,
                selected: 0,
                nodes: 0,
              },
              visibleCyclePreparation: {
                eligible: 0,
                attempted: 0,
                verified: 0,
                selected: 0,
                nodes: 0,
                unknown: 0,
              },
            },
            costsMs: {
              cleanupBeforeCap: 0,
              earlyCapFallback: 0,
              visibleCyclePreparation: 0,
            },
            selected: null,
          }
        : null;
      if (usage) base.metrics.usage = usage;
      // Profiling uses a real clock, never the caller's injected deadline clock.
      // Inclusive family boundaries overlap; they are not additive rule costs.
      const usageNow = () =>
        typeof performance === 'object' && performance.now
          ? performance.now()
          : Date.now();
      const optimistic = (n) => ({
        ...n,
        rank: n.rank.map((v, i) => {
          if (n.qualified) return v;
          const cavity = n.assessment.structure.right.reservoir;
          if (i === 3 && cavity)
            return Math.floor(
              (n.structuralScore + cavity.cells.length * 3) / 4,
            );
          return i === 4 ? v + 1 : v;
        }),
      });
      const qualify = (nodes, nodeLimit = searchLimit) => {
        // Geometry is only an upper bound. Resolve the most promising candidates
        // lazily; inaccessible cavities must never earn a T-slot reward.
        const pending = nodes.slice(),
          selected = [];
        const order = (a, b) =>
          (routeFirst && LR.compare(a.leftRoutes, b.leftRoutes)) ||
          compare(optimistic(a), optimistic(b));
        const verify = (n) => {
          if (n.qualified) return;
          const key = n.state.board
            .map((row) => row.replace(/[IJLOSTZX#]/g, '#'))
            .join('');
          let access = accessCache.get(key);
          if (!access) {
            access = R.tDoubleAccess(n.state.board, {
              maxNodes: Math.max(0, nodeLimit - base.metrics.nodes),
              deadline: searchDeadline,
              now,
            });
            base.metrics.accessNodes += access.visited;
            base.metrics.nodes += access.visited;
            if (access.complete) accessCache.set(key, access);
            else {
              stopped = true;
              recordStop('entry-qualification', {
                visited: access.visited,
                stop: access.stop ?? {
                  reason: access.reason ?? 'nested-incomplete-unclassified',
                },
              });
            }
          }
          n.qualified = true;
          n.assessment.right.entry = {
            status:
              access.reachable === true
                ? 'reachable-if-T-available'
                : access.reachable === false
                  ? 'unreachable'
                  : 'unresolved-budget',
            witness: access.witness || null,
            target: access.event?.target || null,
          };
          // A failed entry proof is structural repair work, not merely a lost
          // tactical tie-break. Otherwise inaccessible cavities can look renewable.
          if (access.reachable === false) {
            n.structuralScore -= 16;
            n.rank[3] = Math.floor(n.structuralScore / 4);
            n.assessment.structure.blockedEntryRepair = 16;
          }
          // Refund damage only for the exact recognized reservoir cells, after a
          // counterfactual T has a real input witness and its clear reopens the shaft.
          // T arrival is a separate obligation: this establishes geometry, not supply.
          const cavity = n.assessment.structure.right.reservoir;
          if (cavity && access.reachable === true) {
            const replay = R.replay(
              R.createState({
                board: n.state.board,
                active: 'T',
                canHold: false,
              }),
              access.witness,
            );
            const event = replay.events[0],
              post = replay.valid ? assess(replay.state.board) : null;
            const keys = new Set(
              n.assessment.sealedCells.map(([x, y]) => x + ',' + y),
            );
            const reopened =
              post &&
              event?.spin === 'full' &&
              event.lines === 2 &&
              event.clearedRows.includes(cavity.roofRow) &&
              cavity.cells.every(
                ([x, y]) =>
                  keys.has(x + ',' + y) &&
                  replay.state.board[y][x] === '.' &&
                  !post.sealedCells.some(([a, b]) => a === x && b === y),
              );
            if (reopened) {
              const count = cavity.cells.length,
                credit = count * 3;
              n.assessment.structure.right = {
                ...n.assessment.structure.right,
                reservoir: {
                  ...cavity,
                  status: 'verified-clear-reopens-reservoir',
                  witness: access.witness.slice(),
                  clearRows: event.clearedRows.slice(),
                },
              };
              n.assessment.intentionalReservoir = {
                cells: cavity.cells.map((c) => c.slice()),
                sealedExempt: count,
                coveredExempt: count,
                credit,
                proof:
                  'reachable counterfactual T-double reopens these cells; arrival not established',
              };
              n.assessment.damageSealed = n.assessment.sealed - count;
              n.assessment.damageCovered = n.assessment.covered - count;
              n.assessment.estimate += credit;
              n.structuralScore += credit;
              n.rank[3] = Math.floor(n.structuralScore / 4);
            }
          }
          n.rank[4] = n.baseEstimateRank + (access.reachable === true ? 1 : 0);
          n.assessment.obligations = n.assessment.obligations.map((o) =>
            o.kind !== 'T-slot'
              ? o
              : {
                  ...o,
                  status:
                    access.reachable === true &&
                    o.at[0] === access.event.target.x &&
                    o.at[1] === access.event.target.y
                      ? 'entry-verified-arrival-unresolved'
                      : access.reachable === false
                        ? 'entry-blocked'
                        : 'unresolved',
                  note: 'Counterfactual T entry is checked separately from whether a T arrives in time.',
                },
          );
        };
        // Evaluate the best member of each distinct root construction family too.
        const groups = new Map();
        for (const n of pending) {
          const f = n.path[0],
            g = [
              f.target.type,
              holdCount(f),
              n.assessment.right.slots.length > 0,
            ].join(':');
          if (!groups.has(g)) groups.set(g, []);
          groups.get(g).push(n);
        }
        // Qualify a representative for every distinct recorded stage before the
        // general width cutoff; beam preservation cannot recover a pruned proof.
        if (routeFirst)
          for (const n of pending)
            for (const signature of LR.signatures(n.leftRoutes)) {
              const key = 'route:' + signature;
              if (!groups.has(key)) groups.set(key, []);
              groups.get(key).push(n);
            }
        for (const group of groups.values()) {
          group.sort(order);
          while (group[0] && !group[0].qualified && !stopped) {
            verify(group[0]);
            group.sort(order);
          }
          if (stopped) break;
        }
        while (pending.length && selected.length < width * 2 && !stopped) {
          pending.sort(order);
          const n = pending[0];
          if (!n.qualified) {
            verify(n);
            continue;
          }
          selected.push(pending.shift());
        }
        // On interruption, retain already evaluated evidence. An unknown geometric
        // candidate has no reward, and incomplete work remains explicitly reported.
        for (const n of nodes)
          if (n.qualified && !selected.includes(n)) selected.push(n);
        if (!selected.length && nodes.length)
          selected.push([...nodes].sort(compare)[0]);
        return selected;
      };
      s = extendForced(s);
      if (trace) trace = trace.start('ordinary', observe(s));
      // Keep broad/interleaved routes on shared full-query discovery: the ordinary
      // fallback reuses those complete results. Direct targeting is a narrow lane
      // for an immediately available one-piece lookup, not a replacement for that
      // query-planning contract.
      const rootRoutePieces = [initial.state.active?.type];
      if (options.allowHold !== false) {
        let q = initial.state;
        for (let i = 0; i < 2; i++) {
          const next = R.move(q, 'HOLD');
          if (next === q || next.topOut) break;
          rootRoutePieces.push(next.active?.type);
          q = next;
        }
      }
      const narrowLookup =
        initial.leftRoutes?.routes.length &&
        initial.leftRoutes.routes.every((r) => r.pieces.length === 1) &&
        initial.leftRoutes.routes.some((r) =>
          rootRoutePieces.includes(r.pieces[0]),
        );
      const enumerate = (state, routeProgress = null, notches) => {
        const remaining = searchLimit - base.metrics.nodes;
        if (remaining <= 0) {
          stopped = true;
          recordStop('enumeration-precheck', {
            reason: 'nodes',
            remaining,
            sampledNow: null,
          });
          return { placements: [], complete: false };
        }
        const sampledNow = now();
        if (sampledNow >= searchDeadline) {
          stopped = true;
          recordStop('enumeration-precheck', {
            reason: 'deadline',
            remaining,
            sampledNow,
          });
          return { placements: [], complete: false };
        }
        let r;

        if (
          routeProgress &&
          narrowLookup &&
          !routeProgress.some((p) => p.complete) &&
          options.targetKnownLandings !== false
        ) {
          const targets = LR.landingTargets(
            state,
            (p) =>
              ordinaryRightEligible(p.event) &&
              S.canonicalClear(p.event) &&
              LR.permits(initial.leftRoutes, routeProgress, state, p),
            {
              allowHold: options.allowHold !== false,
              maxNodes: remaining,
              deadline: searchDeadline,
              now,
              centerTemplates: true,
              notches,
            },
          );
          const center = targets.targets.filter((t) => t.centerTemplate),
            other = targets.targets.filter((t) => !t.centerTemplate);
          const direct = targets.complete
            ? R.targetedPlacements(state, center, {
                allowHold: options.allowHold !== false,
                directOnly: true,
                maxNodes: Math.max(0, remaining - targets.visited),
                deadline: searchDeadline,
                now,
              })
            : { placements: [], visited: 0, complete: false };
          // A failed template is not an unreachable placement. Fall back to the FULL
          // ordinary query, with its separate cache, rather than searching center spins
          // or caching this restricted inventory as complete whole-board enumeration.
          const rest = direct.complete
            ? R.targetedPlacements(state, other, {
                allowHold: options.allowHold !== false,
                maxNodes: Math.max(
                  0,
                  remaining - targets.visited - direct.visited,
                ),
                deadline: searchDeadline,
                now,
              })
            : R.placements(state, {
                allowHold: options.allowHold !== false,
                maxNodes: Math.max(
                  0,
                  remaining - targets.visited - direct.visited,
                ),
                deadline: searchDeadline,
                now,
              });
          const reached = {
            ...rest,
            placements: direct.complete
              ? [...direct.placements, ...rest.placements]
              : rest.placements,
            visited: direct.visited + rest.visited,
            directCount: (direct.directCount || 0) + (rest.directCount || 0),
            fallbackNodes: rest.fallbackNodes || 0,
          };
          const cm =
            base.metrics.centerTemplates ||
            (base.metrics.centerTemplates = {
              queries: 0,
              targets: 0,
              direct: 0,
              fallbacks: 0,
            });
          cm.queries++;
          cm.targets += center.length;
          cm.direct += direct.directCount || 0;
          cm.fallbacks += Number(!direct.complete);
          r = { ...reached, visited: targets.visited + reached.visited };
          const m =
            base.metrics.targetedLandings ||
            (base.metrics.targetedLandings = {
              queries: 0,
              targets: 0,
              geometryNodes: 0,
              direct: 0,
              fallbackNodes: 0,
            });
          m.queries++;
          m.targets += targets.targets.length;
          m.geometryNodes += targets.visited;
          m.direct += reached.directCount || 0;
          m.fallbackNodes += reached.fallbackNodes || 0;
        } else
          r = R.placements(state, {
            allowHold: options.allowHold !== false,
            maxNodes: remaining,
            deadline: searchDeadline,
            now,
          });
        base.metrics.nodes += r.visited;
        if (!r.complete) {
          stopped = true;
          recordStop(state === s ? 'root-enumeration' : 'beam-enumeration', {
            visited: r.visited,
            remaining,
            placements: r.placements.length,
            stop: r.stop ?? {
              reason: r.stopReason ?? 'nested-incomplete-unclassified',
            },
          });
        }
        r.placements = r.placements.filter((p) =>
          ordinaryRightEligible(p.event),
        );
        const priorGeometry = S.geometry(state.board),
          caps = priorGeometry.right.completions;
        const sameCells = (a, b) =>
          a.length === b.length &&
          a.every(([x, y]) => b.some(([u, v]) => x === u && y === v));
        const availableCap = r.placements.some(
          (p) =>
            p.event.type === 'Z' &&
            caps.some((c) => sameCells(p.event.cells, c.cells)),
        );
        for (const p of r.placements) p.availableCap = availableCap;
        // The cap must not seal a currently executable outer-I cleanup preparation.
        // Establish both placements from actual supply; a geometric I silhouette or
        // a hypothetical future Z is insufficient to constrain another root move.
        const cleanupStarted = usage ? usageNow() : 0;
        if (usage) usage.families.cleanupBeforeCap.attempted++;
        const cleanupBeforeCap = r.placements.some((first) => {
          if (usage) usage.families.cleanupBeforeCap.examined++;
          // Only an actual I lock can prepare cleanup. Test the emitted event, not
          // preview membership: empty HOLD may expose a currently executable I.
          // The current preparation column is also a necessary condition, not a
          // substitute for full scoring precedence and post-placement qualification.
          if (first.event.type !== 'I') {
            if (usage) usage.families.cleanupBeforeCap.nonISkipped++;
            return false;
          }
          if (
            priorGeometry.right.cycle.prepareColumn === null ||
            !first.event.cells.every(
              ([x]) => x === priorGeometry.right.cycle.prepareColumn,
            )
          ) {
            if (usage) usage.families.cleanupBeforeCap.iColumnSkipped++;
            return false;
          }
          if (usage) usage.families.cleanupBeforeCap.iTransitionChecked++;
          if (
            S.transition(state, first).allocation !== 'quad-preparation' ||
            S.geometry(first.state.board).right.cycle.phase !==
              'cap-rebuild-with-cleanup-prepared'
          )
            return false;
          let after = first.state,
            prefix = [];
          if (after.active?.type !== 'Z') {
            if (options.allowHold === false || after.hold !== 'Z') return false;
            const held = R.move(after, 'HOLD');
            if (held === after || held.topOut) return false;
            after = held;
            prefix = ['HOLD'];
          }
          return S.geometry(after.board).right.completions.some((cap) => {
            const r = R.replay(first.state, [...prefix, ...cap.witness]);
            return (
              r.valid &&
              r.events.length === 1 &&
              r.events[0].type === 'Z' &&
              !r.events[0].lines &&
              !r.state.topOut
            );
          });
        });
        if (usage) {
          usage.families.cleanupBeforeCap.verified += Number(cleanupBeforeCap);
          usage.families.cleanupBeforeCap.unknown += Number(
            !r.complete && !cleanupBeforeCap,
          );
          usage.costsMs.cleanupBeforeCap += usageNow() - cleanupStarted;
        }
        for (const p of r.placements)
          p.availableCleanupPreparation = cleanupBeforeCap;
        r.placements = ordinaryPlacementOutcomes(r.placements);
        return r;
      };
      let preparation = null,
        preparationUnresolved = false,
        cleanupCommitment = null,
        preparationKind = 'visible-I-Z-held-T';
      const fallbackMetrics = {
        attempted: 0,
        verified: 0,
        selected: false,
        nodes: 0,
      };
      const root = enumerate(s);
      base.metrics.roots = root.placements.length;
      if (options[riskRootCollector]?.key === stateKey(s)) {
        options[riskRootCollector].placements = root.placements;
        options[riskRootCollector].complete = root.complete;
        if (
          options[riskRootCollector].checkCenterJ &&
          root.complete &&
          s.active?.type === 'J' &&
          resourceKnown(raw, options) &&
          summary.reset?.status === 'inactive' &&
          !summary.coveredRepair?.cells?.length &&
          !summary.center?.debt?.length &&
          rootResource.pendingCenter.length === 1
        )
          checkCenterJPayment(
            raw,
            options,
            base,
            rootResource,
            observedPattern,
          );
      }
      const commitment = committedNode(
        s,
        options.commitment,
        root.placements,
        initial,
        readAssessment,
      );
      // A clean Left O can still leave a vertical-I-only floor. If no I is
      // shown and a Center L can start the held pair, leave the public beam
      // enough room to compare the cap, T and any pending partner first.
      const savePairBeam = () => {
        if (
          s.active?.type !== 'L' ||
          s.hold !== 'O' ||
          !s.canHold ||
          !root.complete ||
          !initial.leftRoutes?.routes.length ||
          !options[contourRouteAdmission] ||
          options.allowHold === false ||
          options.openingPhase !== false ||
          commitment ||
          options.commitment ||
          options.previous ||
          options.constructionPrevious ||
          summary.reset?.status !== 'inactive' ||
          !options.obligationContext?.state?.account?.allocationVerified ||
          options.obligationContext.state.dPending ||
          options.obligationContext.state.leftGoals.length ||
          options.obligationContext.state.center.debt.length ||
          rootResource.pendingCenter.length ||
          initial.coveredRepair?.cells?.length ||
          leftIJobs(s.board) ||
          options.disableTimelyScoring ||
          options[resetScoringExtension]
        )
          return false;
        const shown = observe(raw).queue;
        if (
          shown.includes('I') ||
          !shown.includes('T') ||
          !shown.includes('Z') ||
          !S.geometry(s.board).right.completions.length
        )
          return false;
        const left = root.placements.filter(
          (p) =>
            p.event.type === 'O' &&
            !p.event.lines &&
            p.event.cells.every(([x]) => x < 4) &&
            !A.covered(p.state.board).some(([x]) => x < 4),
        );
        return (
          left.length > 0 &&
          left.every((p) => leftIJobs(p.state.board) > 0) &&
          root.placements.some(
            (p) =>
              p.event.type === 'L' &&
              !p.event.lines &&
              p.event.cells.every(([x]) => x >= 4 && x < 7) &&
              S.transition(s, p).allocation === 'center-partner-preparation',
          )
        );
      };
      const pairBeam = savePairBeam();
      if (pairBeam) base.metrics.leftOPairBeam = true;
      // A contour search only admits completed Left routes. Keep a
      // reference to a settled double payment it explored on the way.
      // A reference is neither an admission nor a new route.
      let settledPairs = null;
      const routed = pairBeam ? null : tryContourRoutes();

      if (routed)
        return s.hold === 'S'
          ? serviceImmediately(routed)
          : compareWellPair(routed);
      // Move an optional Center L/O pair to Left only when the very next
      // public I pays the new well in the same place as on the saved line.
      function serviceImmediately(saved) {
        const { continuation: path, evidence: proof } = saved,
          ledger = options.obligationContext?.state;
        const left = (e) => e.cells.every(([x]) => x < 4),
          mid = (e) => e.cells.every(([x]) => x >= 4 && x < 7);
        const first = path[0].event;
        if (
          !s.canHold ||
          s.hold !== 'S' ||
          s.active.type !== 'L' ||
          s.queue[0] !== 'I' ||
          options.allowHold === false ||
          options.openingPhase !== false ||
          options.commitment ||
          options.previous ||
          options.constructionPrevious ||
          options.disableConstruction ||
          !ledger?.account?.allocationVerified ||
          summary.reset?.status !== 'inactive' ||
          summary.center?.debt?.length ||
          ledger.leftGoals?.length ||
          ledger.dPending ||
          rootResource.pendingCenter.length ||
          initial.coveredRepair?.cells?.length ||
          preparation ||
          preparationUnresolved ||
          cleanupCommitment ||
          !proof.contourRoute ||
          proof.budgetExhausted ||
          proof.searchIncomplete ||
          proof.pendingLStage ||
          proof.verifiedLocks !== path.length ||
          path.length > maxDepth ||
          path.length !== proof.knownPieceHorizon ||
          leftIJobs(s.board) ||
          proof.cycleResources?.centerCompletions !== 1 ||
          proof.cycleResources?.iFillers !== 1 ||
          proof.cycleResources.leftRepairs ||
          proof.cycleResources.leftFoundations ||
          !mid(first) ||
          first.type !== 'L' ||
          holdCount(path[0]) ||
          path[1].event.type !== 'I' ||
          !left(path[1].event) ||
          holdCount(path[1]) ||
          !path.some((p) => p.event.type === 'O' && mid(p.event)) ||
          !path.every(
            (p, i) =>
              !p.event.lines &&
              (i === path.length - 1
                ? p.event.type === 'Z' && p.event.cells.every(([x]) => x >= 8)
                : mid(p.event) || left(p.event)),
          )
        )
          return saved;
        const h = assess(s.board).heights;
        if (
          Math.min(...h.slice(4, 7)) <= Math.max(...h.slice(0, 4)) ||
          new Set(h.slice(4, 7)).size !== 1
        )
          return saved;
        const spent = () =>
          stopped ||
          base.metrics.nodes >= searchLimit ||
          now() >= searchDeadline;
        if (spent()) return saved;
        const mark = (base.metrics.immediateI = {
          before: base.metrics.nodes,
          selected: false,
        });
        function search() {
          let lane = [null];
          for (const [i, step] of path.entries()) {
            const pool = [];
            for (const n of lane) {
              if (spent()) return;
              const moves = n ? enumerate(n.state, null, n.notches) : root;
              if (!moves.complete || spent()) return;
              for (const [j, p] of moves.placements.entries()) {
                const e = p.event,
                  b = step.event;
                if (
                  e.type !== b.type ||
                  e.lines ||
                  holdCount(p) !== holdCount(step)
                )
                  continue;
                if (i === 1 || i === path.length - 1) {
                  if (JSON.stringify(e) !== JSON.stringify(b)) continue;
                  if (i === 1 && leftWellColumn(n.state.board, e) === null)
                    continue;
                } else if (!left(e)) continue;
                const v = candidateNode({ ...p }, n, n?.rootIndex ?? j);
                if (
                  v &&
                  !v.coveredRepairDebt.length &&
                  !v.resources.violations.length &&
                  leftIJobs(v.state.board) === (i === 0 ? 1 : 0) &&
                  v.assessment.maxHeight < saved.assessment.maxHeight
                )
                  pool.push(v);
              }
            }
            lane = qualify(pool)
              .filter(
                (n) =>
                  n.qualified &&
                  n.assessment.regionalSupport &&
                  n.assessment.right.entry?.status !== 'unresolved-budget' &&
                  certifiedCavities(n),
              )
              .sort(compareConstruction)
              .slice(0, width);

            if (!lane.length || spent()) return;
          }
          for (const n of lane) {
            if (
              n.state.hold !== 'T' ||
              n.assessment.maxHeight >= saved.assessment.maxHeight ||
              n.assessment.sealed > saved.assessment.sealed ||
              n.rank.slice(0, 3).some((v, i) => v < proof.structuralRank[i]) ||
              n.rank[3] <= proof.structuralRank[3] ||
              cycleResources(n.path).centerCompletions !== 0
            )
              continue;
            const checked = options[contourRouteAdmission](
              describeNode(cloneNode(n), false),
              searchLimit,
              searchDeadline,
            );
            base.metrics.nodes = checked.metrics?.nodes ?? base.metrics.nodes;
            if (spent()) return;
            const e = checked.evidence,
              r = e?.resourceObligations;

            if (
              checked.target &&
              e.verifiedLocks === path.length &&
              e.cycleResources.iFillers === 1 &&
              e.gapAccess?.reachable &&
              e.channel?.openBelowStack &&
              e.endpointTEntry === 'reachable-if-T-available' &&
              e.dependencyDebt <= proof.dependencyDebt &&
              !e.pendingLStage &&
              r?.status === 'checked' &&
              [
                'extraZ',
                'pendingCenter',
                'hangingS',
                'hangingL',
                'unclassifiedS',
                'unclassifiedL',
              ].every(
                (k) =>
                  JSON.stringify(r[k]) ===
                  JSON.stringify(proof.resourceObligations[k]),
              )
            )
              return checked;
          }
        }
        const alternative = search(),
          incomplete = spent();
        const chosen = (!incomplete && alternative) || saved,
          routes = saved.metrics.contourRoutes;
        routes.selected = chosen === saved;
        Object.assign(mark, {
          after: base.metrics.nodes,
          incomplete,
          selected: chosen !== saved,
        });
        chosen.metrics = {
          ...chosen.metrics,
          nodes: base.metrics.nodes,
          accessNodes: base.metrics.accessNodes,
          ...(base.metrics.searchStops
            ? { searchStops: base.metrics.searchStops }
            : {}),
          immediateI: mark,
          depth: chosen.continuation.length,
          completeDepth:
            chosen === saved ? saved.metrics.completeDepth : path.length,
          completedBeamDepth: saved.metrics.completedBeamDepth,
          elapsedMs: Date.now() - started,
          contourRoutes: routes,
        };
        chosen.evidence.budgetExhausted = chosen.evidence.searchIncomplete =
          incomplete;
        return chosen;
      }

      // Save a fully checked one-lock cap before optional multi-lock preparation.
      // This is a backup, never an early return or authority to skip a saved goal.
      // Actual root enumeration establishes any competing executable cleanup I.
      let earlyCapFallback = null;
      if (
        root.complete &&
        !options.commitment &&
        !options.constructionPrevious
      ) {
        const fallbackStarted = usage ? usageNow() : 0;
        if (usage) usage.families.earlyCapFallback.scanEligible = 1;
        const startNodes = base.metrics.nodes,
          caps = S.geometry(s.board).right.completions;
        const sameCells = (a, b) =>
          a.length === b.length &&
          a.every(([x, y]) => b.some(([u, v]) => x === u && y === v));
        for (const [index, p] of root.placements.entries()) {
          if (now() >= deadline || base.metrics.nodes >= limit) break;
          if (
            p.event.type !== 'Z' ||
            p.event.lines ||
            !p.event.cells.every(([x]) => x >= 7) ||
            !caps.some((c) => sameCells(c.cells, p.event.cells))
          )
            continue;
          fallbackMetrics.attempted++;
          const n = nodeFor({ ...p }, null, initial, index, readAssessment);
          if (
            n.path[0].structuralEvidence.allocation !==
              'right-cap-preparation' ||
            n.cycleDebt ||
            !n.notchValid ||
            !certifiedCavities(n) ||
            n.assessment.maxHeight >= 20 ||
            !n.assessment.regionalSupport
          )
            continue;
          qualify([n]);
          if (
            !n.qualified ||
            n.assessment.right.entry?.status === 'unresolved-budget'
          )
            continue;
          const proof = A.prefix(s, n.path, {
            notches: initial.notches,
            deadline,
            now,
            maxNodes: Math.max(0, limit - base.metrics.nodes),
          });
          base.metrics.nodes += proof.visited;
          base.metrics.gapAccessNodes =
            (base.metrics.gapAccessNodes || 0) + proof.visited;
          if (proof.reachable !== true) continue;
          n.path[0].gapAccess = proof;
          earlyCapFallback = n;
          fallbackMetrics.verified = 1;
          break;
        }
        fallbackMetrics.nodes = base.metrics.nodes - startNodes;
        if (usage) {
          Object.assign(usage.families.earlyCapFallback, {
            attempted: fallbackMetrics.attempted,
            verified: fallbackMetrics.verified,
            nodes: fallbackMetrics.nodes,
          });
          usage.costsMs.earlyCapFallback += usageNow() - fallbackStarted;
        }
      }
      base.metrics.earlyCapFallback = fallbackMetrics;
      let foundationStage = null;
      if (!options.disableConstruction && !options.commitment && Y) {
        const stage = Y.search(initial.state, root.placements, {
          rootComplete: root.complete,
          deadline: Number.isFinite(deadline)
            ? Math.min(deadline - 25, now() + 100)
            : Infinity,
          now,
          maxNodes: Math.min(12000, Math.max(0, limit - base.metrics.nodes)),
        });
        base.metrics.nodes += stage.visited;
        if (stage.candidate) {
          const tracker = { nodes: 0 };
          foundationStage = constructionAdvice(
            s,
            stage.candidate,
            deadline,
            now,
            Math.max(0, limit - base.metrics.nodes),
            tracker,
          );
          base.metrics.nodes += tracker.nodes;
        }
        base.metrics.leftFoundationCandidate = Boolean(foundationStage);
      }
      // Reuse the already enumerated first moves. This short construction macro
      // proves an optional Z allocation followed by the ACTUAL other Z's exact cap
      // and an available T double. It cannot borrow an unseen future Z or T.
      const capStages = [],
        capDeadline = Math.min(deadline - 25, now() + 120);
      if (
        !options.disableConstruction &&
        X &&
        S.geometry(s.board).right.completions.length &&
        [s.active.type, s.hold, ...s.queue].filter((t) => t === 'Z').length >= 2
      ) {
        const capRoots = root.placements
          .filter(
            (p) =>
              p.event.type === 'Z' &&
              !p.event.lines &&
              p.event.cells.every(([x]) => x < 7),
          )
          .sort(
            (a, b) =>
              S.geometry(b.state.board).supportEstimate -
              S.geometry(a.state.board).supportEstimate,
          );
        for (const first of capRoots) {
          if (
            now() >= capDeadline ||
            base.metrics.nodes >= limit ||
            capStages.length >= 3
          )
            break;
          if (
            first.event.type !== 'Z' ||
            first.event.lines ||
            first.event.cells.some(([x]) => x >= 7)
          )
            continue;
          for (const hold of [[], ['HOLD'], ['HOLD', 'HOLD']]) {
            if (now() >= capDeadline || capStages.length >= 3) break;
            const ready = R.replay(first.state, hold);
            if (!ready.valid || ready.state.active?.type !== 'Z') continue;
            for (const cap of S.geometry(first.state.board).right.completions) {
              const second = R.replay(first.state, [...hold, ...cap.witness]);
              if (!second.valid || second.events.length !== 1) continue;
              for (const tHold of [[], ['HOLD'], ['HOLD', 'HOLD']]) {
                if (now() >= capDeadline || capStages.length >= 3) break;
                const t = R.replay(second.state, tHold);
                if (!t.valid || t.state.active?.type !== 'T') continue;
                const access = R.tDoubleAccess(t.state.board, {
                  maxNodes: Math.max(0, limit - base.metrics.nodes),
                  deadline: capDeadline,
                  now,
                });
                base.metrics.nodes += access.visited;
                base.metrics.accessNodes += access.visited;
                if (!access.complete || !access.reachable) continue;
                const proof = {
                  kind: 'cap-deferral',
                  origin: observe(s),
                  steps: [
                    { witness: first.witness },
                    { witness: [...hold, ...cap.witness] },
                    { witness: [...tHold, ...access.witness] },
                  ],
                  consumed: 0,
                };
                const tracker = { nodes: 0 },
                  candidate = constructionAdvice(
                    s,
                    proof,
                    capDeadline,
                    now,
                    Math.max(0, limit - base.metrics.nodes),
                    tracker,
                  );
                base.metrics.nodes += tracker.nodes;
                if (candidate) capStages.push(candidate);
              }
            }
          }
        }
      }

      if (capStages.length) searchDeadline = deadline - 25;
      // Extend a checked resource proof only with actual visible partner locks.
      // Completion targets are concrete cells; a missing route is uncertified.
      const finishCenterDebt = (start) => {
        let n = start;
        while (
          n.centerDebt.length &&
          n.path.length < Math.min(7, s.queue.length + 1)
        ) {
          if (now() >= deadline || base.metrics.nodes >= limit) return null;
          const choices = [];
          for (const c of S.geometry(n.state.board, { notches: n.notches })
            .center.completions) {
            if (
              !n.centerDebt.some((g) =>
                g.alternatives.some(
                  (a) =>
                    a.piece === c.piece &&
                    centerCellsKey(a.cells) === centerCellsKey(c.cells),
                ),
              )
            )
              continue;
            for (const prefix of [[], ['HOLD'], ['HOLD', 'HOLD']]) {
              const ready = R.replay(n.state, prefix);
              if (!ready.valid || ready.state.active?.type !== c.piece)
                continue;
              const witness = [...prefix, ...c.witness],
                r = R.replay(n.state, witness);
              if (
                !r.valid ||
                r.events.length !== 1 ||
                !S.canonicalClear(r.events[0])
              )
                continue;
              const child = nodeFor(
                {
                  state: r.state,
                  event: r.events[0],
                  target: r.events[0].target,
                  witness,
                  hold: prefix.length > 0,
                  ...policyWitnesses(n.state),
                },
                n,
                initial,
                n.rootIndex,
                readAssessment,
              );
              if (
                child.cycleDebt === 0 &&
                child.notchValid &&
                child.assessment.maxHeight < 20 &&
                child.centerDebt.length < n.centerDebt.length
              )
                choices.push(child);
            }
          }
          n = choices.sort(compare)[0];
          if (!n) return null;
        }
        return n.centerDebt.length ? null : n;
      };
      let admittedNode = null;
      const remember = (n) => {
        if (
          !n ||
          (options.commitment && n !== commitment) ||
          options.constructionPrevious ||
          (cleanupCommitment && n !== cleanupCommitment) ||
          !options.admitMaintenance
        )
          return;
        if (
          n.assessment.maxHeight >= 20 ||
          !n.assessment.regionalSupport ||
          now() >= deadline ||
          base.metrics.nodes >= limit
        )
          return;
        if (admittedNode && n.path.length < admittedNode.path.length) return;
        if (
          admittedNode &&
          n.path.length === admittedNode.path.length &&
          (n === admittedNode || orderContinuations([admittedNode, n])[0] !== n)
        )
          return;
        const checked = options.admitMaintenance(
          describeNode(cloneNode(n), n === commitment),
        );
        base.metrics.nodes = checked.metrics?.nodes ?? base.metrics.nodes;
        base.metrics.admissionAttempts =
          (base.metrics.admissionAttempts || 0) + 1;
        if (checked.target) {
          admittedNode = n;
          base.metrics.firstCertified ??= {
            nodes: base.metrics.nodes,
            ...(options.usageTelemetry ? { elapsedMs: now() - started } : {}),
            locks: n.path.length,
          };
        } else
          base.metrics.admissionFailures =
            (base.metrics.admissionFailures || 0) + 1;
      };
      remember(commitment);
      // A narrow constructive obligation, not a blanket ban on pre-cap T filler.
      // Prove the available I -> Z -> saved T route before beam pruning can discard
      // its unfinished cap. Every action uses the real observation and visible queue.
      // An interrupted proof earns no credit; conflicting T advice is withheld.
      // A completed failed proof does not reserve the T.
      if (
        maxDepth >= 3 &&
        options.allowHold !== false &&
        s.active.type === 'T' &&
        s.hold === 'I' &&
        S.geometry(s.board).right.cycle.prepareColumn !== null
      ) {
        preparationUnresolved = !root.complete;
        for (let i = 0; i < root.placements.length && !preparation; i++) {
          const first = root.placements[i];
          if (
            first.event.type !== 'I' ||
            first.event.lines ||
            first.state.hold !== 'T' ||
            first.state.active?.type !== 'Z' ||
            S.geometry(first.state.board).right.cycle.phase !==
              'cap-rebuild-with-cleanup-prepared'
          )
            continue;
          if (S.transition(s, first).allocation !== 'quad-preparation')
            continue;
          for (const cap of S.geometry(first.state.board).right.completions) {
            if (now() >= deadline || base.metrics.nodes >= limit) {
              preparationUnresolved = true;
              break;
            }
            const z = R.replay(first.state, cap.witness);
            if (
              !z.valid ||
              z.events.length !== 1 ||
              z.events[0].type !== 'Z' ||
              z.events[0].lines ||
              z.state.topOut
            )
              continue;
            const held = R.move(z.state, 'HOLD');
            if (held === z.state || held.topOut || held.active?.type !== 'T')
              continue;
            const access = R.tDoubleAccess(held.board, {
              maxNodes: Math.max(0, limit - base.metrics.nodes),
              deadline: searchDeadline,
              now,
            });
            base.metrics.nodes += access.visited;
            base.metrics.accessNodes += access.visited;
            if (!access.complete) {
              preparationUnresolved = true;
              continue;
            }
            if (!access.reachable) continue;
            const witness = ['HOLD', ...access.witness],
              t = R.replay(z.state, witness);
            if (
              !t.valid ||
              t.events.length !== 1 ||
              !S.canonicalClear(t.events[0]) ||
              t.events[0].lines !== 2 ||
              t.state.topOut
            )
              continue;
            const second = {
              target: z.events[0].target,
              hold: false,
              holdCount: 0,
              witness: cap.witness.slice(),
              state: z.state,
              event: z.events[0],
              availableCap: true,
            };
            const third = {
              target: t.events[0].target,
              hold: true,
              holdCount: 1,
              witness,
              state: t.state,
              event: t.events[0],
            };
            let n = nodeFor(first, null, initial, i, readAssessment);
            n = nodeFor(second, n, initial, i, readAssessment);
            n = nodeFor(third, n, initial, i, readAssessment);
            n = finishCenterDebt(n);
            if (
              n &&
              n.cycleDebt === 0 &&
              certifiedCavities(n) &&
              n.assessment.regionalSupport &&
              n.assessment.maxHeight < 20
            )
              preparation = n;
          }
        }
      }
      // Extend cap preparation through a bounded prefix of the visible queue. This
      // is a constructive search, not a global T penalty: only a replayed Z cap and
      // the actual saved T double create an obligation. The small beam may miss a
      // route; a failed search is never evidence that no route exists.
      // Reserve an available I across an actual upcoming double when that clear
      // opens the Pocket. This proof uses the real held I, not a later copy in bag.
      if (
        maxDepth >= 3 &&
        options.allowHold !== false &&
        (s.active.type === 'I' || s.hold === 'I')
      ) {
        const candidates = root.placements
          .filter(
            (p) =>
              p.event.type !== 'I' &&
              p.state.hold === 'I' &&
              p.state.active?.type === 'T' &&
              S.canonicalClear(p.event),
          )
          .map((p, i) => nodeFor(p, null, initial, i, readAssessment))
          .filter(
            (n) =>
              n.cycleDebt === 0 &&
              certifiedCavities(n) &&
              n.assessment.maxHeight < 20,
          )
          .sort(compare)
          .slice(0, 4);
        for (const n of candidates) {
          if (now() >= deadline || base.metrics.nodes >= limit) break;
          const access = R.tDoubleAccess(n.state.board, {
            maxNodes: Math.max(0, limit - base.metrics.nodes),
            deadline: searchDeadline,
            now,
          });
          base.metrics.nodes += access.visited;
          base.metrics.accessNodes += access.visited;
          if (!access.complete || !access.reachable) continue;
          const t = R.replay(n.state, access.witness);
          if (
            !t.valid ||
            t.events.length !== 1 ||
            t.events[0].type !== 'T' ||
            t.events[0].lines !== 2 ||
            t.events[0].spin !== 'full'
          )
            continue;
          const scored = nodeFor(
            {
              state: t.state,
              event: t.events[0],
              target: t.events[0].target,
              witness: access.witness,
              hold: false,
            },
            n,
            initial,
            n.rootIndex,
            readAssessment,
          );
          let active = R.move(t.state, 'HOLD'),
            witness = ['HOLD'];
          if (
            active === t.state ||
            active.topOut ||
            active.active?.type !== 'I'
          )
            continue;
          let next = R.move(active, 'CW');
          if (next === active) continue;
          active = next;
          witness.push('CW');
          while (active.active.x !== 7) {
            const a = active.active.x < 7 ? 'R' : 'L';
            next = R.move(active, a);
            if (next === active) break;
            active = next;
            witness.push(a);
          }
          if (active.active.x !== 7) continue;
          const r = R.replay(t.state, [...witness, 'HD']);
          if (!r.valid || r.events.length !== 1) continue;
          const end = nodeFor(
            {
              state: r.state,
              event: r.events[0],
              target: r.events[0].target,
              witness: [...witness, 'HD'],
              hold: true,
            },
            scored,
            initial,
            n.rootIndex,
            readAssessment,
          );
          if (
            end.cycleDebt === 0 &&
            end.notchValid &&
            certifiedCavities(end) &&
            end.assessment.maxHeight < 20 &&
            end.assessment.regionalSupport &&
            end.path.at(-1).structuralEvidence.allocation ===
              'quad-preparation' &&
            (!cleanupCommitment || compare(end, cleanupCommitment) < 0)
          )
            cleanupCommitment = end;
        }
      }
      remember(cleanupCommitment);
      const visible = [s.active.type, ...s.queue],
        tIndex = s.hold === 'T' ? -1 : visible.indexOf('T'),
        zIndex = s.hold === 'Z' ? -1 : visible.indexOf('Z');
      const capPending =
        S.geometry(s.board).right.cycle.phase.startsWith('cap-rebuild') ||
        S.geometry(s.board).right.cycle.phase === 'post-clear-rebuild';
      if (
        !preparation &&
        !preparationUnresolved &&
        maxDepth >= 3 &&
        options.allowHold !== false &&
        capPending &&
        (tIndex >= 0 || s.hold === 'T') &&
        (zIndex > tIndex || s.hold === 'Z') &&
        zIndex <= 5 &&
        (zIndex <= 3 || tIndex === 0 || s.hold === 'T' || s.hold === 'Z') &&
        s.active.type !== 'Z'
      ) {
        const preparationStarted = usage ? usageNow() : 0,
          preparationStartNodes = base.metrics.nodes;
        if (usage) {
          usage.families.visibleCyclePreparation.eligible = 1;
          usage.families.visibleCyclePreparation.attempted = 1;
        }
        const admissible = (n) =>
          n.cycleDebt === 0 && n.notchValid && n.assessment.maxHeight < 20;
        let candidates = root.placements
          .filter((p) => p.event.type !== 'T' && S.canonicalClear(p.event))
          .map((p, i) => nodeFor(p, null, initial, i, readAssessment))
          .filter(admissible);
        const rootBands = new Map(
          candidates.map((n) => [n.rootIndex, n.rank[3]]),
        );
        // Among witnessed cap/T routes retain stronger immediate supported structure
        // before comparing endpoint estimates. This is not a center-piece override.
        const compareProof = (a, b) =>
          rootBands.get(b.rootIndex) - rootBands.get(a.rootIndex) ||
          compare(a, b);
        let beam = diversify(candidates, 4),
          proofStopped = !root.complete;
        const maxProofLocks = Math.min(7, s.queue.length + 1);
        for (
          let depth = 1;
          depth < maxProofLocks && beam.length && !preparation && !proofStopped;
          depth++
        ) {
          const next = [];
          for (const n of beam) {
            if (now() >= deadline || base.metrics.nodes >= limit) {
              proofStopped = true;
              break;
            }
            // A previously held Z may already have formed the cap in this prefix.
            // Recognize the actual T now available, rather than requiring Z in active.
            if (n.state.active?.type === 'T' || n.state.hold === 'T') {
              const prefix = n.state.active?.type === 'T' ? [] : ['HOLD'],
                ready = prefix.length ? R.move(n.state, 'HOLD') : n.state;
              if (ready !== n.state || !prefix.length) {
                const access = R.tDoubleAccess(ready.board, {
                  maxNodes: Math.max(0, limit - base.metrics.nodes),
                  deadline: searchDeadline,
                  now,
                });
                base.metrics.nodes += access.visited;
                base.metrics.accessNodes += access.visited;
                if (!access.complete) proofStopped = true;
                if (access.reachable) {
                  const witness = [...prefix, ...access.witness],
                    t = R.replay(n.state, witness);
                  if (
                    t.valid &&
                    t.events.length === 1 &&
                    t.events[0].type === 'T' &&
                    t.events[0].lines === 2 &&
                    t.events[0].spin === 'full'
                  ) {
                    let terminal = nodeFor(
                      {
                        state: t.state,
                        event: t.events[0],
                        target: t.events[0].target,
                        witness,
                        hold: prefix.length > 0,
                      },
                      n,
                      initial,
                      n.rootIndex,
                      readAssessment,
                    );
                    terminal = finishCenterDebt(terminal);
                    if (
                      terminal &&
                      admissible(terminal) &&
                      certifiedCavities(terminal) &&
                      terminal.assessment.regionalSupport &&
                      (!preparation || compareProof(terminal, preparation) < 0)
                    ) {
                      preparation = terminal;
                      preparationKind = 'visible-cycle-T-conservation';
                    }
                  }
                }
              }
            }
            // A cap is accepted only when the immediately subsequent held T is real.
            if (n.state.active?.type === 'Z' && n.state.hold === 'T')
              for (const cap of S.geometry(n.state.board).right.completions) {
                const z = R.replay(n.state, cap.witness);
                if (
                  !z.valid ||
                  z.events.length !== 1 ||
                  z.events[0].type !== 'Z' ||
                  z.events[0].lines ||
                  z.state.topOut
                )
                  continue;
                // Active Z plus occupied held T excludes an executable I, even with unlimited swaps.
                const second = {
                  target: z.events[0].target,
                  hold: false,
                  holdCount: 0,
                  witness: cap.witness.slice(),
                  state: z.state,
                  event: z.events[0],
                  availableCleanupPreparation: false,
                };
                const capNode = nodeFor(
                  second,
                  n,
                  initial,
                  n.rootIndex,
                  readAssessment,
                );
                if (!admissible(capNode) || depth + 2 > maxProofLocks) continue;
                const held = R.move(z.state, 'HOLD');
                if (
                  held === z.state ||
                  held.topOut ||
                  held.active?.type !== 'T'
                )
                  continue;
                const access = R.tDoubleAccess(held.board, {
                  maxNodes: Math.max(0, limit - base.metrics.nodes),
                  deadline: searchDeadline,
                  now,
                });
                base.metrics.nodes += access.visited;
                base.metrics.accessNodes += access.visited;
                if (!access.complete) {
                  proofStopped = true;
                  break;
                }
                if (!access.reachable) continue;
                const witness = ['HOLD', ...access.witness],
                  t = R.replay(z.state, witness);
                if (
                  !t.valid ||
                  t.events.length !== 1 ||
                  !S.canonicalClear(t.events[0]) ||
                  t.events[0].lines !== 2 ||
                  t.state.topOut
                )
                  continue;
                let terminal = nodeFor(
                  {
                    target: t.events[0].target,
                    hold: true,
                    holdCount: 1,
                    witness,
                    state: t.state,
                    event: t.events[0],
                  },
                  capNode,
                  initial,
                  n.rootIndex,
                  readAssessment,
                );
                terminal = finishCenterDebt(terminal);
                if (
                  terminal &&
                  admissible(terminal) &&
                  certifiedCavities(terminal) &&
                  terminal.assessment.regionalSupport &&
                  (!preparation || compareProof(terminal, preparation) < 0)
                ) {
                  preparation = terminal;
                  preparationKind = 'visible-prefix-Z-saved-T';
                }
              }
            if (preparation || proofStopped) continue;
            if (!n.state.active || depth + 2 >= maxProofLocks) continue;
            const e = enumerate(n.state);
            if (!e.complete) proofStopped = true;
            for (const p of e.placements) {
              if (p.event.type === 'T' || !S.canonicalClear(p.event)) continue;
              const child = nodeFor(p, n, initial, n.rootIndex, readAssessment);
              if (admissible(child)) next.push(child);
            }
          }
          const unique = new Map();
          for (const n of next) {
            const key = nodeKey(n),
              prior = unique.get(key);
            if (!prior || compare(n, prior) < 0) unique.set(key, n);
          }
          beam = diversify([...unique.values()], 4);
        }
        preparationUnresolved = proofStopped && !preparation;
        if (usage) {
          Object.assign(usage.families.visibleCyclePreparation, {
            verified: Number(Boolean(preparation)),
            unknown: Number(preparationUnresolved),
            nodes: base.metrics.nodes - preparationStartNodes,
          });
          usage.costsMs.visibleCyclePreparation +=
            usageNow() - preparationStarted;
        }
      }
      // An unsafe preparation is not an incumbent: let ordinary alternatives be
      // considered instead of selecting it only to reject it at final admission.
      if (
        preparation &&
        !A.repairPrefix(s, preparation.path, {
          notches: initial.notches,
          initialDebt: initial.coveredRepair?.cells,
          stages: initial.coveredStages,
        }).valid
      )
        preparation = null;
      function spendsReservedT(p, parent = null) {
        return (
          (preparation || preparationUnresolved) &&
          p.event.type === 'T' &&
          p.event.lines === 0 &&
          !parent?.path.some(
            (step) =>
              step.event.type === 'T' &&
              step.event.lines === 2 &&
              step.event.spin === 'full',
          )
        );
      }
      // After a clear, an observed S may still own its exact L landing
      // even when the translated level base lacks a reference motif. Reuse
      // that payment at the actual root, with the held O and a visible J
      // available for the next pair. Never infer a job from the shape.
      function retainedCenterPayment(p) {
        if (
          p.event.type !== 'L' ||
          p.event.lines ||
          s.active?.type !== 'L' ||
          s.hold !== 'O' ||
          !s.canHold ||
          options.allowHold === false ||
          options.openingPhase !== false ||
          options.commitment ||
          options.previous ||
          options.constructionPrevious ||
          !resourceKnown(raw, options) ||
          summary.reset?.status !== 'inactive' ||
          summary.coveredRepair?.cells?.length ||
          summary.center?.debt?.length ||
          rootResource.pendingCenter.length !== 1 ||
          !options.obligationContext?.inventory?.queue?.some(
            (t) => t.type === 'J',
          )
        )
          return false;
        const next = M.step(s, p, rootResource);
        return (
          !next.violations.length &&
          !next.pendingCenter.length &&
          paysRetainedSL(s, p.event, rootResource, next)
        );
      }
      function candidateNode(p, parent, index) {
        const reason = !S.canonicalClear(p.event)
          ? 'noncanonical-clear'
          : routeFirst && p.event.type === 'T' && p.event.lines === 0
            ? 'reserved-T'
            : spendsReservedT(p, parent)
              ? 'reserved-T'
              : !ordinaryCenterEligible(
                    parent?.state ?? s,
                    p,
                    parent?.notches ?? initial.notches,
                  ) &&
                  (parent || !retainedCenterPayment(p))
                ? 'center-policy'
                : null;
        if (reason) {
          if (trace)
            trace.candidate(
              'ordinary',
              { state: p.state, path: [...(parent?.path || []), p] },
              'policy-rejected',
              { reason },
            );
          return null;
        }
        const n = nodeFor(
          p,
          parent,
          initial,
          typeof index === 'function' ? index() : index,
          readAssessment,
          true,
        );
        if (!n || !n.notchValid || n.cycleDebt) {
          if (trace)
            trace.candidate(
              'ordinary',
              { state: p.state, path: [...(parent?.path || []), p] },
              'policy-rejected',
              { reason: 'notch-or-cycle-policy' },
            );
          return null;
        }
        if (trace) trace.candidate('ordinary', n, 'evaluated');
        return n;
      }
      let rootCandidateIndex = 0;
      const rawFrontier = trace
        ? root.placements
            .map((p) => candidateNode(p, null, () => rootCandidateIndex++))
            .filter(Boolean)
        : root.placements
            .filter(
              (p) =>
                S.canonicalClear(p.event) &&
                !spendsReservedT(p) &&
                (ordinaryCenterEligible(s, p, initial.notches) ||
                  retainedCenterPayment(p)),
            )
            .map((p, i) => nodeFor(p, null, initial, i, readAssessment, true))
            .filter((n) => n && n.notchValid && n.cycleDebt === 0);
      // Do not truncate the recorded lane. Only after its last admission can
      // we tell whether using the held O and a J on Left actually bought a
      // score, serviced a goal, or still relies on a hypothetical I fill.
      function compareWellPair(saved) {
        const { continuation: path, evidence: proof } = saved;
        const ledger = options.obligationContext?.state;
        const horizon = proof.knownPieceHorizon;
        const left = (e) => e.cells.every(([x]) => x < 4);
        const center = (e) => e.cells.every(([x]) => x >= 4 && x < 7);
        if (
          s.hold !== 'O' ||
          !s.canHold ||
          options.allowHold === false ||
          options.openingPhase !== false ||
          options.commitment ||
          options.previous ||
          options.constructionPrevious ||
          options.disableConstruction ||
          !ledger?.account?.allocationVerified ||
          summary.reset?.status !== 'inactive' ||
          summary.center?.debt?.length ||
          rootResource.pendingCenter.length ||
          initial.coveredRepair?.cells?.length ||
          ledger.leftGoals?.length ||
          ledger.dPending ||
          preparation ||
          preparationUnresolved ||
          cleanupCommitment ||
          !proof.contourRoute ||
          proof.budgetExhausted ||
          proof.searchIncomplete ||
          proof.verifiedLocks !== path.length ||
          horizon > maxDepth ||
          horizon <= path.length ||
          path[0].event.type !== 'O' ||
          !path.some((p) => p.event.type === 'J') ||
          !path.every(
            ({ event: e, structuralEvidence: f }) =>
              !e.lines &&
              e.type !== 'I' &&
              left(e) &&
              f.allocation === 'left-filler',
          )
        )
          return saved;

        const well = proof.unresolvedObligations.find(
          (o) =>
            o.kind === 'left-surface' &&
            o.status === 'known-piece-identity' &&
            o.alternatives.length === 1 &&
            o.alternatives[0] === 'I',
        );
        if (!well) return saved;
        const h = saved.assessment.heights;
        const columns = well.completions
          .map((c) => c.cells[0][0])
          .filter(
            (x) =>
              x < 4 && Math.min(x ? h[x - 1] : Infinity, h[x + 1]) - h[x] >= 3,
          );
        const spent = () =>
          stopped ||
          base.metrics.nodes >= searchLimit ||
          now() >= searchDeadline;
        if (!columns.length || spent()) return saved;

        // Preserve distinct hold and payment choices, using only what remains
        // of the same request. The well must be real on the alternative board.
        const before = base.metrics.nodes;
        const progress = (n) => n.path.filter((p) => center(p.event)).length;
        const paid = (n) => n.path.some((p) => p.event.type === 'I');
        function append(n, p) {
          const e = p.event,
            stage = progress(n);
          if (e.lines || e.type === 'T') return null;
          if (
            e.type === 'I' &&
            (paid(n) || !columns.includes(leftWellColumn(n.state.board, e)))
          )
            return null;
          if (center(e) ? e.type !== 'OJ'[stage] : !left(e) || e.type === 'O')
            return null;
          // Still need the missing Center placements and one actual Left I.
          const debt =
            2 - stage - Number(center(e)) + Number(!paid(n) && e.type !== 'I');
          if (n.path.length + 1 + debt > horizon) return null;
          return candidateNode(p, n, n.rootIndex);
        }
        function search() {
          let pool = root.placements
            .map((p, i) =>
              !holdCount(p) &&
              !p.event.lines &&
              !['T', 'I', 'O'].includes(p.event.type) &&
              left(p.event)
                ? candidateNode({ ...p }, null, i)
                : null,
            )
            .filter(Boolean);
          for (let depth = 1; pool.length && !spent(); depth++) {
            const lane = qualify(pool)
              .filter(
                (n) =>
                  n.qualified &&
                  certifiedCavities(n) &&
                  !n.coveredRepairDebt.length &&
                  n.assessment.regionalSupport &&
                  n.assessment.maxHeight < 20 &&
                  n.assessment.right.entry?.status !== 'unresolved-budget',
              )
              .sort(compareConstruction);
            const retained = new Set();
            pool = [];
            for (const n of lane) {
              if (spent()) return null;
              if (depth === horizon) {
                if (
                  cycleResources(n.path).centerCompletions !== 1 ||
                  leftRepairKeys(n.path).length ||
                  n.assessment.maxHeight > saved.assessment.maxHeight ||
                  n.assessment.sealed > saved.assessment.sealed ||
                  n.rank
                    .slice(0, 3)
                    .some((v, i) => v < proof.structuralRank[i]) ||
                  n.rank[3] <= proof.structuralRank[3]
                )
                  continue;
                const checked = options[contourRouteAdmission](
                  describeNode(cloneNode(n), false),
                  searchLimit,
                  searchDeadline,
                );
                base.metrics.nodes =
                  checked.metrics?.nodes ?? base.metrics.nodes;
                if (spent()) return null;
                const e = checked.evidence,
                  r = e?.resourceObligations;
                if (
                  checked.target &&
                  e.verifiedLocks === horizon &&
                  e.cycleResources.iFillers === 1 &&
                  e.gapAccess?.reachable &&
                  e.channel?.openBelowStack &&
                  e.endpointTEntry === 'reachable-if-T-available' &&
                  !e.dependencyDebt &&
                  !e.pendingLStage &&
                  r?.status === 'checked' &&
                  [
                    'pendingCenter',
                    'hangingS',
                    'hangingL',
                    'unclassifiedS',
                    'unclassifiedL',
                  ].every((k) => r[k]?.length === 0)
                )
                  return checked;
                continue;
              }
              const key = [n.state.hold, progress(n), paid(n)].join(':');
              if (!n.state.active || retained.has(key)) continue;
              if (retained.size >= width) break;
              retained.add(key);
              const moves = enumerate(n.state, null, n.notches);
              if (!moves.complete || stopped) return null;
              for (const p of moves.placements) {
                const child = append(n, p);
                if (child) pool.push(child);
              }
            }
          }
          return null;
        }

        const alternative = search(),
          incomplete = spent();
        // Preserve the identity of the admitted object, including on interruption.
        const chosen = (!incomplete && alternative) || saved;
        const routes = saved.metrics.contourRoutes;
        routes.selected = chosen === saved;
        routes.wellPair = {
          nodes: base.metrics.nodes - before,
          incomplete,
          selected: chosen !== saved,
        };
        chosen.metrics = {
          ...chosen.metrics,
          nodes: base.metrics.nodes,
          accessNodes: base.metrics.accessNodes,
          ...(base.metrics.searchStops
            ? { searchStops: base.metrics.searchStops }
            : {}),
          depth: chosen.continuation.length,
          completeDepth:
            chosen === saved ? saved.metrics.completeDepth : horizon,
          completedBeamDepth: saved.metrics.completedBeamDepth,
          elapsedMs: Date.now() - started,
          contourRoutes: routes,
        };
        chosen.evidence.budgetExhausted = chosen.evidence.searchIncomplete =
          incomplete;
        return chosen;
      }

      // Both comparisons require an unencumbered held L and a known allocation.
      // A saved scoring commitment is handled separately at replacement time.
      function freeHeldL() {
        const ledger = options.obligationContext?.state;
        return (
          s.hold === 'L' &&
          s.canHold &&
          options.allowHold !== false &&
          options.openingPhase === false &&
          !options.previous &&
          !options.constructionPrevious &&
          !options.disableConstruction &&
          !options[resetScoringExtension] &&
          ledger?.account?.allocationVerified &&
          !ledger.dPending &&
          !ledger.leftGoals?.length &&
          summary.reset?.status === 'inactive' &&
          !summary.center?.debt?.length &&
          !ledger.center?.debt?.length &&
          !preparation &&
          !preparationUnresolved &&
          !cleanupCommitment &&
          !initial.coveredRepair?.cells?.length &&
          !rootResource.pendingCenter.length &&
          !rootResource.hangingS.length &&
          !rootResource.hangingL.length &&
          Number.isInteger(rootResource.active.bag) &&
          rootResource.active.bag === rootResource.hold?.bag &&
          !leftIJobs(s.board)
        );
      }
      function paymentRoom() {
        return (
          !stopped && base.metrics.nodes < searchLimit && now() < searchDeadline
        );
      }
      function clearPayment(n) {
        return (
          n &&
          n.notchValid &&
          !n.cycleDebt &&
          !n.coveredRepairDebt.length &&
          !n.resources.violations.length &&
          !n.path.at(-1).structuralEvidence.newlyCovered &&
          !leftIJobs(n.state.board) &&
          n.assessment.maxHeight < 20 &&
          n.assessment.regionalSupport
        );
      }

      // When the two L pieces can exchange jobs, use the earlier S on Left
      // before spending the later L. Preserve both O roles and the Right setup.
      function earlierLeftS(route, reply, metrics) {
        const old = route.path,
          proof = reply.evidence;
        if (
          s.active?.type !== 'O' ||
          options.commitment ||
          !freeHeldL() ||
          !root.complete ||
          metrics.incomplete ||
          old.length < 6 ||
          proof.verifiedLocks !== old.length ||
          proof.knownPieceHorizon !== old.length ||
          !proof.cycleResources.outstandingPocket ||
          route.state.hold !== 'T' ||
          route.state.active ||
          !paymentRoom()
        )
          return;
        const fixes = route.assessment.structure.left.completions;
        if (
          !fixes.length ||
          fixes.some((c) => c.piece !== 'T' && c.piece !== 'Z')
        )
          return;
        const left = (p) => p.event.cells.every(([x]) => x < 4);
        if (
          old.some((p) => p.event.lines || p.structuralEvidence.newlyCovered) ||
          old[0].event.type !== 'L' ||
          old[1].event.type !== 'O' ||
          old[0].structuralEvidence.allocation !==
            'center-partner-preparation' ||
          old[1].structuralEvidence.allocation !== 'center-completion' ||
          !old.slice(2, 6).every(left) ||
          old[2].event.type !== 'O' ||
          old[3].event.type !== 'L' ||
          old[4].event.type !== 'S' ||
          old[5].event.type !== 'S' ||
          old.slice(6).some((p) => p.event.cells.some(([x]) => x < 7))
        )
          return;
        const draw = publicDrawHorizon(raw, old, summary);
        if (!draw || route.resources.hangingS.length) return;
        let r = rootResource;
        for (let i = 0; i < 4; i++)
          r = M.step(i ? old[i - 1].state : s, old[i], r);
        if (
          !draw.placed
            .slice(4, 6)
            .every((id) => r.hangingS.some((t) => t.id === id))
        )
          return;

        // The two O pieces cannot be interchanged by type. Check every
        // identity after Hold, including the held T at the end.
        const order = [0, 4, 2, 3, 1, 5],
          ids = draw.placed.map((id, i) => draw.placed[order[i] ?? i]);
        const same = (u, v) => JSON.stringify(u) === JSON.stringify(v);
        function compare() {
          let layer = [null];
          for (let i = 0; i < old.length; i++) {
            const next = [];
            for (const parent of layer) {
              if (!paymentRoom()) return;
              const moves = parent
                ? enumerate(parent.state, null, parent.notches)
                : root;
              if (!moves.complete || !paymentRoom()) return;
              for (const [k, p] of moves.placements.entries()) {
                if (
                  p.event.lines ||
                  p.event.type !== old[order[i] ?? i].event.type
                )
                  continue;
                if (i === 3 || i === 4) {
                  if (!same(p.event, old[i - 3].event)) continue;
                } else if (
                  i < 6
                    ? !left(p)
                    : !same(p.event, old[i].event) ||
                      !same(p.witness, old[i].witness)
                )
                  continue;
                const n = candidateNode(
                  { ...p },
                  parent,
                  parent?.rootIndex ?? k,
                );
                if (
                  !clearPayment(n) ||
                  n.dependencyDebt ||
                  n.resources.hangingS.length > (i === 1 ? 0 : 1)
                )
                  continue;
                const h = publicDrawHorizon(raw, n.path, summary);
                if (h && same(h.placed, ids.slice(0, i + 1))) next.push(n);
              }
            }
            layer = qualify(next)
              .filter(
                (n) =>
                  n.qualified &&
                  certifiedCavities(n) &&
                  n.assessment.right.entry?.status !== 'unresolved-budget',
              )
              .sort(compareConstruction)
              .slice(0, width);
            if (!layer.length || !paymentRoom()) return;
          }
          for (const n of layer) {
            if (
              !n.assessment.structure.left.completions.some((c) =>
                ['L', 'J', 'O', 'S'].includes(c.piece),
              ) ||
              n.assessment.maxHeight > route.assessment.maxHeight ||
              n.assessment.sealed > route.assessment.sealed ||
              !same(publicDrawHorizon(raw, n.path, summary), {
                ...draw,
                placed: ids,
              })
            )
              continue;
            if (!paymentRoom()) return;
            const checked = options[contourRouteAdmission](
              describeNode(cloneNode(n), false),
              searchLimit,
              searchDeadline,
            );
            base.metrics.nodes = checked.metrics?.nodes ?? base.metrics.nodes;
            const e = checked.evidence,
              r = e?.resourceObligations;
            if (
              checked.target &&
              paymentRoom() &&
              e.verifiedLocks === old.length &&
              e.gapAccess?.reachable &&
              e.channel?.openBelowStack &&
              !e.dependencyDebt &&
              !e.pendingLStage &&
              same(e.cycleResources, proof.cycleResources) &&
              r?.status === 'checked' &&
              [
                'pendingCenter',
                'hangingS',
                'hangingL',
                'unclassifiedS',
                'unclassifiedL',
              ].every((k) => r[k]?.length === 0)
            )
              return checked;
          }
        }
        const before = base.metrics.nodes,
          alternative = compare();
        metrics.incomplete = !paymentRoom();
        metrics.sExposure = {
          nodes: base.metrics.nodes - before,
          selected: !!alternative && !metrics.incomplete,
          incomplete: metrics.incomplete,
        };
        if (metrics.sExposure.selected) return alternative;
      }

      // Recorded routes are a search lane, not a score bonus or admission waiver.
      // Half the remaining nodes/time stays available to the ordinary beam when
      // a lookup cannot be realized. Completed routes still pass every final check.
      function tryContourRoutes() {
        // A known Left contour can finish without spending the active cleanup
        // I. A Center pair can also finish here without advancing that contour.
        // Compare only if both real boards admit the same immediate Tetris.
        function comparePaidPair(left, lane) {
          if (
            stopped ||
            maxDepth < 3 ||
            options.openingPhase !== false ||
            options.previous ||
            options.commitment ||
            options.constructionPrevious ||
            summary.reset?.status !== 'inactive' ||
            initial.coveredRepair?.cells?.length ||
            preparation ||
            preparationUnresolved ||
            cleanupCommitment ||
            !s.hold ||
            left.state.active?.type !== 'I' ||
            left.coveredRepairDebt.length ||
            leftRepairKeys(left.path).length ||
            !left.path.every(
              ({ event }) => !event.lines && event.cells.every(([x]) => x < 4),
            )
          )
            return null;
          const columns = S.geometry(left.state.board, {
            notches: left.notches,
          }).right.cycle.cleanupColumns;
          if (!columns.length) return null;

          const eligible = (n) =>
            n &&
            n.qualified &&
            n.notchValid &&
            !n.cycleDebt &&
            certifiedCavities(n) &&
            !n.coveredRepairDebt.length &&
            n.assessment.maxHeight < 20 &&
            n.assessment.regionalSupport &&
            n.assessment.right.entry?.status !== 'unresolved-budget';
          const pair = lane
            .filter(
              (n) =>
                eligible(n) &&
                n.path[0].event.type === left.path[0].event.type &&
                holdCount(n.path[0]) === holdCount(left.path[0]) &&
                n.state.active?.type === 'I' &&
                n.state.streamCursor === left.state.streamCursor &&
                n.state.queue.join('') === left.state.queue.join('') &&
                n.path.every(
                  ({ event }) =>
                    !event.lines && event.cells.every(([x]) => x >= 4 && x < 7),
                ) &&
                S.CENTER_PAIRS[n.path[0].event.type] === n.path[1].event.type &&
                centerGoalKeys(n.path).length === 1 &&
                compareConstruction(n, left) < 0,
            )
            .sort(compareConstruction)[0];
          if (!pair) return null;
          const before = base.metrics.nodes;
          function withQuad(n) {
            if (
              stopped ||
              now() >= searchDeadline ||
              base.metrics.nodes >= searchLimit
            )
              return null;
            const moves = enumerate(n.state, null, n.notches);
            if (!moves.complete || stopped) return null;
            const landing = moves.placements.find(
              (p) =>
                !holdCount(p) &&
                p.event.type === 'I' &&
                p.event.lines === 4 &&
                p.event.cells.every(([x]) => columns.includes(x)),
            );
            if (!landing) return null;
            const child = candidateNode(landing, n, n.rootIndex);
            if (!child) return null;
            qualify([child]);
            if (
              stopped ||
              !eligible(child) ||
              now() >= searchDeadline ||
              base.metrics.nodes >= searchLimit
            )
              return null;
            const checked = options[contourRouteAdmission](
              describeNode(cloneNode(child), false),
              searchLimit,
              searchDeadline,
            );
            base.metrics.nodes = checked.metrics?.nodes ?? base.metrics.nodes;
            return checked.target &&
              checked.continuation?.length === 3 &&
              checked.evidence.resourceObligations?.status === 'checked' &&
              now() < searchDeadline &&
              base.metrics.nodes < searchLimit
              ? { child, checked, landing }
              : null;
          }

          const original = withQuad(left);
          const other = original && withQuad(pair);
          if (
            !other ||
            JSON.stringify(original.landing.event) !==
              JSON.stringify(other.landing.event) ||
            JSON.stringify(original.landing.witness) !==
              JSON.stringify(other.landing.witness) ||
            compareConstruction(other.child, original.child) >= 0
          )
            return null;
          return {
            suggestion: other.checked,
            work: base.metrics.nodes - before,
          };
        }

        const routeMetrics = base.metrics.contourRoutes;
        if (
          initial.leftRoutes?.routes.length &&
          !commitment &&
          root.complete &&
          options[contourRouteAdmission] &&
          maxDepth > 0
        ) {
          const began = now(),
            beforeNodes = base.metrics.nodes,
            priorDeadline = searchDeadline,
            priorStopped = stopped;
          const allowance = Math.floor(Math.max(0, limit - beforeNodes) / 2);
          const guideDeadline = Number.isFinite(priorDeadline)
            ? began + Math.max(0, priorDeadline - began) / 2
            : Infinity;
          searchLimit = beforeNodes + allowance;
          searchDeadline = guideDeadline;
          routeFirst = true;
          stopped = false;
          Object.assign(routeMetrics, {
            attempted: true,
            nodeAllowance: allowance,
            deadline: Number.isFinite(guideDeadline) ? guideDeadline : null,
            expanded: 0,
            completed: 0,
            admissionAttempts: 0,
          });
          // Once a Left contour is complete, a Right cap can leave a spare I
          // ahead of a public S/L. Keep one route to a closed Center pair.
          const sparePair = (() => {
            const state = options.obligationContext?.state;
            if (
              maxDepth < 5 ||
              s.hold !== 'Z' ||
              !s.canHold ||
              options.allowHold === false ||
              options.openingPhase !== false ||
              options.previous ||
              options.commitment ||
              options.constructionPrevious ||
              options.disableTimelyScoring ||
              preparation ||
              preparationUnresolved ||
              cleanupCommitment ||
              !state?.account?.allocationVerified ||
              state.dPending ||
              state.leftGoals.length ||
              state.center.debt.length ||
              initial.coveredRepair?.cells?.length ||
              rootResource.pendingCenter.length ||
              summary.reset?.status !== 'inactive' ||
              leftIJobs(s.board)
            )
              return false;
            const shown = raw.queue;
            if (
              shown.includes('T') ||
              shown.filter((t) => t === 'I').length < 2 ||
              !shown.includes('L') ||
              !shown.includes('S')
            )
              return false;
            const h = initial.heights;
            return (
              h[4] === h[5] &&
              h[5] === h[6] &&
              Math.min(...h.slice(0, 4)) > h[4]
            );
          })();
          let offered;
          function pairedStep(n) {
            const p = n.path.at(-1),
              ev = p.event;
            if (
              ev.lines ||
              n.coveredRepairDebt.length ||
              n.cycleDebt ||
              !n.notchValid ||
              n.resources.violations.length ||
              !n.leftRoutes.some((r) => r.complete)
            )
              return false;
            if (n.path.length === 3) {
              const [first, cap] = n.path;
              return (
                ev.type === 'I' &&
                ev.cells.every(([x]) => x === ev.cells[0][0] && x < 4) &&
                !n.resources.pendingCenter.length &&
                n.state.active?.type === 'S' &&
                n.state.hold === 'L' &&
                !leftIJobs(n.state.board) &&
                first.event.cells.every(([x]) => x < 4) &&
                first.structuralEvidence?.allocation === 'left-filler' &&
                cap.structuralEvidence?.allocation ===
                  'right-cap-preparation' &&
                !cap.event.lines &&
                !first.event.lines &&
                !S.geometry(cap.state.board).right.cycle.cleanupColumns.length
              );
            }
            if (
              !offered ||
              n.path.at(-2) !== offered.path.at(-1) ||
              !ev.cells.every(([x]) => x >= 4 && x < 7)
            )
              return false;
            return n.path.length === 4
              ? ev.type === 'S' &&
                  n.resources.pendingCenter.length === 1 &&
                  n.resources.pendingCenter[0].family === 'SL'
              : ev.type === 'L' &&
                  p.structuralEvidence?.allocation === 'center-completion' &&
                  !n.resources.pendingCenter.length;
          }
          let lane = root.placements
              .map((p, i) => candidateNode({ ...p }, null, i))
              .filter((n) => n?.leftRoutes.length),
            selected = null,
            selectedRoute = null,
            comparison = null;
          try {
            for (
              let depth = 1;
              depth <= maxDepth &&
              lane.length &&
              now() < searchDeadline &&
              base.metrics.nodes < searchLimit;
              depth++
            ) {
              const pair =
                sparePair && depth >= 3 && depth <= 5
                  ? lane.filter(pairedStep).sort(compareConstruction)[0]
                  : null;
              lane = qualify(lane);
              // The beam cut may have excluded the I before checking T entry.
              // Charge the same qualification here before it can take a slot.
              if (pair && !stopped && !lane.includes(pair)) {
                qualify([pair]);
                if (pair.qualified) lane.push(pair);
              }
              offered =
                pair &&
                lane.includes(pair) &&
                pair.qualified &&
                pair.assessment.right.entry?.status !== 'unresolved-budget'
                  ? pair
                  : null;
              if (!stopped) routeMetrics.completedDepth = depth;
              if (
                depth === 4 &&
                !stopped &&
                !selected &&
                s.active?.type === 'T' &&
                s.hold === 'S' &&
                s.canHold &&
                raw.queue[3] === 'S' &&
                raw.queue.includes('Z') &&
                !raw.queue.includes('I') &&
                !leftIJobs(s.board)
              ) {
                const paired = lane.filter(
                  (n) =>
                    n.qualified &&
                    n.notchValid &&
                    !n.cycleDebt &&
                    n.assessment.regionalSupport &&
                    n.assessment.maxHeight < 18 &&
                    !n.coveredRepairDebt.length &&
                    certifiedCavities(n) &&
                    !n.resources.pendingCenter.length &&
                    !n.resources.violations.length &&
                    n.state.hold === 'T' &&
                    n.state.active?.type === 'S' &&
                    n.path.every(
                      (p, i) =>
                        !p.event.lines &&
                        !p.structuralEvidence.newlyCovered &&
                        p.event.cells.every(([x]) => x >= 4 && x < 7) &&
                        p.structuralEvidence.allocation ===
                          (i % 2
                            ? 'center-completion'
                            : 'center-partner-preparation'),
                    ),
                );
                if (paired.length === 1) settledPairs = paired[0].path;
              }
              const endpoints = lane
                .filter(
                  (n) =>
                    n.leftRoutes.some((p) => p.complete) &&
                    n.qualified &&
                    n.assessment.right.entry?.status !== 'unresolved-budget' &&
                    n.notchValid &&
                    !n.cycleDebt &&
                    certifiedCavities(n) &&
                    n.assessment.maxHeight < 20 &&
                    n.assessment.regionalSupport &&
                    (!cleanupCommitment ||
                      coversResourceGoal(n, cleanupCommitment)) &&
                    (!preparation || coversResourceGoal(n, preparation)),
                )
                .sort(compareConstruction);
              // Compare equal horizons only. Both routes have exactly the same contour
              // lock and cap. A verified payment may precede a still open L preparation.
              if (depth === 5 && offered && endpoints.includes(offered)) {
                const position = endpoints.indexOf(offered);
                const index = endpoints.findIndex(
                  (n) =>
                    n.path[0] === offered.path[0] &&
                    n.path[1] === offered.path[1] &&
                    n.path[2].event.type === 'L' &&
                    n.path[2].structuralEvidence?.allocation ===
                      'center-partner-preparation' &&
                    n.path
                      .slice(3)
                      .every(
                        (p) =>
                          p.structuralEvidence?.allocation === 'left-filler' &&
                          !p.event.lines,
                      ) &&
                    n.path.slice(3).some((p) => p.event.type === 'S') &&
                    n.resources.pendingCenter.length === 1 &&
                    !n.coveredRepairDebt.length,
                );
                if (
                  index >= 0 &&
                  index < position &&
                  !endpoints
                    .slice(index, position)
                    .some((n) => n.path.some((p) => p.event.lines))
                ) {
                  endpoints.splice(position, 1);
                  endpoints.splice(index, 0, offered);
                  routeMetrics.levelPairTried = true;
                }
              }
              routeMetrics.completed += endpoints.length;
              for (const n of endpoints) {
                if (
                  now() >= searchDeadline ||
                  base.metrics.nodes >= searchLimit
                )
                  break;
                routeMetrics.admissionAttempts++;
                const candidate = describeNode(cloneNode(n), false);
                candidate.evidence.contourRoute = {
                  root: initial.leftRoutes.query.contour,
                  completed: n.leftRoutes
                    .filter((p) => p.complete)
                    .map((p) =>
                      initial.leftRoutes.routes.find((r) => r.id === p.routeId),
                    ),
                  claim:
                    'Recorded contour sequence replayed with ordinary placement, resource and access checks.',
                };
                const checked = options[contourRouteAdmission](
                  candidate,
                  searchLimit,
                  searchDeadline,
                );
                base.metrics.nodes =
                  checked.metrics?.nodes ?? base.metrics.nodes;
                if (
                  checked.target &&
                  now() < searchDeadline &&
                  base.metrics.nodes <= searchLimit
                ) {
                  selected = checked;
                  selectedRoute = n;
                  routeMetrics.selected = true;
                  routeMetrics.locks = n.path.length;
                  selected.metrics.depth = n.path.length;
                  selected.metrics.completeDepth = stopped ? 0 : depth;
                  // A real admitted route is now the fallback. Use the remaining shared
                  // allowance to extend it, rather than impose an artificial half horizon.
                  routeMetrics.discoveryNodeAllowance = allowance;
                  routeMetrics.nodeAllowance = limit - beforeNodes;
                  routeMetrics.certifiedFallback = true;
                  searchLimit = limit;
                  searchDeadline = priorDeadline;
                  if (depth === 2) {
                    const paid = comparePaidPair(n, lane);
                    if (paid) comparison = { fallback: selected, ...paid };
                  }
                  break;
                }
              }
              // Keep extending a certified route through the requested public horizon.
              // A shorter admitted prefix survives an interrupted deeper layer.
              if (stopped || depth === maxDepth) break;
              const next = new Map();
              const retained = diversify(lane, width, false, true);
              // Use a duplicate cap slot. Keep all distinct first moves and the width.
              if (offered && depth < 5 && !retained.includes(offered)) {
                const slot = retained.findLastIndex(
                  (n, i) =>
                    n.path[1] === offered.path[1] &&
                    retained.some(
                      (k, j) =>
                        j < i &&
                        k.path[0] === n.path[0] &&
                        k.path[1] === n.path[1],
                    ) &&
                    !n.path.some((x) => x.event.lines),
                );
                if (slot >= 0) retained[slot] = offered;
              }
              if (trace) {
                trace.record('layer', 'contour-route', () => ({
                  depth,
                  complete: !stopped,
                  width,
                  candidates: lane.length,
                  retained: retained.length,
                }));
                for (const n of lane)
                  trace.candidate(
                    'contour-route',
                    n,
                    retained.includes(n) ? 'beam-retained' : 'beam-pruned',
                    { depth, routeProgress: n.leftRoutes },
                  );
              }
              for (const n of retained) {
                if (!n.state.active) continue;
                routeMetrics.expanded++;
                const enumerated = enumerate(n.state, n.leftRoutes, n.notches);
                for (const p of enumerated.placements) {
                  const child = candidateNode(p, n, n.rootIndex);
                  if (!child?.leftRoutes.length) continue;
                  const key = nodeKey(child),
                    prior = next.get(key);
                  if (
                    !prior ||
                    LR.compare(child.leftRoutes, prior.leftRoutes) < 0 ||
                    (LR.compare(child.leftRoutes, prior.leftRoutes) === 0 &&
                      compare(child, prior) < 0)
                  )
                    next.set(key, child);
                }
                if (stopped) break;
              }
              if (!stopped && !next.size)
                routeMetrics.completedDepth = depth + 1;
              lane = [...next.values()];
            }
          } finally {
            routeMetrics.nodes = base.metrics.nodes - beforeNodes;
            routeMetrics.incomplete =
              stopped ||
              now() >= searchDeadline ||
              base.metrics.nodes >= searchLimit;
            searchLimit = limit;
            searchDeadline = priorDeadline;
            routeFirst = false;
            stopped = priorStopped;
          }
          if (selected) {
            // A deeper admitted contour supersedes the optional comparison.
            if (comparison?.fallback === selected) {
              selected = comparison.suggestion;
              routeMetrics.selected = false;
              routeMetrics.centerPairQuad = {
                locks: 3,
                nodes: comparison.work,
              };
              selected.metrics.depth = 3;
              selected.metrics.completeDepth =
                comparison.fallback.metrics.completeDepth;
            } else if (s.hold === 'L') {
              const earlier = earlierLeftS(
                selectedRoute,
                selected,
                routeMetrics,
              );
              if (earlier) {
                earlier.metrics.depth = selected.metrics.depth;
                earlier.metrics.completeDepth = selected.metrics.completeDepth;
                selected = earlier;
                routeMetrics.selected = false;
              }
            }
            selected.metrics = {
              ...selected.metrics,
              nodes: base.metrics.nodes,
              elapsedMs: Date.now() - started,
              ...(routeMetrics.sExposure
                ? {
                    accessNodes: base.metrics.accessNodes,
                    ...(base.metrics.searchStops
                      ? { searchStops: base.metrics.searchStops }
                      : {}),
                  }
                : {}),
              completedBeamDepth: routeMetrics.completedDepth || 0,
              contourRoutes: routeMetrics,
            };
            selected.evidence = {
              ...selected.evidence,
              budgetExhausted: routeMetrics.incomplete,
              searchIncomplete: routeMetrics.incomplete,
            };
            return selected;
          }
        }
        return null;
      }
      for (const n of rawFrontier)
        if (n.assessment.right.entry?.status === 'unresolved-budget')
          n.qualified = false;
      let frontier = qualify(rawFrontier);
      if (preparation) {
        preparation = qualify([preparation])[0] ?? preparation;
        base.metrics.preparationProofLocks = preparation.path.length;
      }

      let screeningLimit = limit;
      const screeningAllowance =
        limit >= 20000 &&
        !options.disableOpening &&
        !options.disableConstruction
          ? Math.min(6000, Math.floor(limit / 5))
          : Infinity;
      const screening = (base.metrics.proofScheduling = {
        enabled: Number.isFinite(screeningAllowance),
        allowance: Number.isFinite(screeningAllowance)
          ? screeningAllowance
          : null,
        calls: 0,
        nodes: 0,
        unfinished: 0,
        budgetStops: 0,
      });
      const accessSafe = (n) => {
        const restoration = A.repairPrefix(s, n.path, {
          notches: initial.notches,
          initialDebt: initial.coveredRepair?.cells,
          stages: initial.coveredStages,
        });
        if (!restoration.valid) return false;
        n.coveredRepairProof = restoration;
        if (initial.coveredRepair?.cells.length)
          n.path = n.path.map((p, i) => ({
            ...p,
            structuralEvidence: {
              ...p.structuralEvidence,
              coveredRepair: repairStepEvidence(
                restoration,
                i,
                initial.coveredRepair.cells,
              ),
            },
          }));
        const proof = A.prefix(s, n.path, {
          notches: initial.notches,
          deadline,
          now,
          maxNodes: Math.max(
            0,
            Math.min(limit, screeningLimit) - base.metrics.nodes,
          ),
        });
        base.metrics.nodes += proof.visited;
        if (proof.reachable === null) {
          screening.unfinished++;
          recordStop('access-screening', {
            visited: proof.visited,
            screeningLimit,
            proof,
          });
        }
        base.metrics.gapAccessNodes =
          (base.metrics.gapAccessNodes || 0) + proof.visited;
        n.path[0].gapAccess = proof;
        return proof.reachable === true;
      };
      const repairCache = new Map();
      const resourceSafe = (n) => {
        const restoration =
          n.coveredRepairProof ||
          A.repairPrefix(s, n.path, {
            notches: initial.notches,
            initialDebt: initial.coveredRepair?.cells,
            stages: initial.coveredStages,
          });
        if (!restoration.valid) return false;
        n.coveredRepairProof = restoration;
        if (
          (n.resources?.centerBlocked &&
            !M.pendingLStageEligible(n.state, n.resources)) ||
          M.hasSevereS(n.resources)
        )
          return false;
        if (
          n.resources?.tCollision &&
          n.assessment.right.entry?.status !== 'reachable-if-T-available'
        )
          return false;
        if (!n.resources?.hangingS.length && !n.resources?.pendingCenter.length)
          return true;
        const key = JSON.stringify([
          observe(n.state),
          M.binding(n.resources),
          n.notches,
          n.coveredRepairProof?.outstandingCells || [],
          options[pendingLHint] ?? null,
        ]);
        let proof = repairCache.get(key);
        if (!proof) {
          proof = resourceRepair(n.state, n.resources, {
            ...options,
            notches: n.notches,
            coveredDebt: n.coveredRepairProof?.outstandingCells || [],
            maxNodes: Math.min(
              4000,
              Math.max(0, Math.min(limit, screeningLimit) - base.metrics.nodes),
            ),
            deadline,
            now,
          });
          base.metrics.nodes += proof.visited;
          if (proof.valid !== null) repairCache.set(key, proof);
        }
        n.resourceRepair = proof;
        if (proof.valid === null) {
          screening.unfinished++;
          recordStop('resource-screening', {
            visited: proof.visited,
            screeningLimit,
            proof,
          });
        }
        return proof.valid === true;
      };
      // Early endpoint screening must leave work for the next beam layer. A
      // bounded unfinished proof stays unknown and is never cached as rejection.
      // Ranking and all acceptance checks are unchanged; final-layer screening
      // and final admission may use the rest of the shared request budget.
      // A paid Left O may commute with a new Center S. When its only
      // visible L follows the I, leave that branch in the ordinary beam
      // until the I is actionable. Never mark the partial repair valid.
      let paidLeftO;
      const certifyContinuation = (n) => {
        if (
          paidLeftO &&
          !stopped &&
          screeningLimit < limit &&
          n.qualified &&
          n.assessment.regionalSupport &&
          n.path.length > 1 &&
          n.path[0].event.type === 'S' &&
          n.path[0].structuralEvidence.allocation ===
            'center-partner-preparation' &&
          JSON.stringify(n.path[1].event) === JSON.stringify(paidLeftO) &&
          n.path.every(
            (p) =>
              !p.event.lines &&
              !p.structuralEvidence.newlyCovered &&
              !leftIJobs(p.state.board),
          ) &&
          n.resources.pendingCenter.length === 1 &&
          n.resources.pendingCenter[0].family === 'SL' &&
          n.state.active?.type !== 'I' &&
          n.state.hold !== 'I' &&
          n.state.queue.includes('I') &&
          n.state.queue.indexOf('L') > n.state.queue.indexOf('I')
        ) {
          screening.unfinished++;
          screening.deferredSL = (screening.deferredSL || 0) + 1;
          return false;
        }
        if (!accessSafe(n) || !resourceSafe(n)) return false;
        n.continuationChecked = true;
        return true;
      };
      // Restrict payment comparisons to a verified midgame ledger. Never
      // displace opening, cleanup, Left repair or active Reset obligations.
      const currentLedger = options.obligationContext?.state;
      const freeToComparePayments =
        options.openingPhase === false &&
        summary.reset?.status === 'inactive' &&
        currentLedger?.account?.allocationVerified &&
        !currentLedger.leftGoals.length &&
        !currentLedger.center.debt.length &&
        !initial.coveredRepair?.cells?.length &&
        !options.previous &&
        !options.constructionPrevious &&
        !cleanupCommitment &&
        !preparation &&
        !preparationUnresolved;
      const noSavedPayment =
        freeToComparePayments &&
        !options.commitment &&
        !commitment &&
        !rootResource.pendingCenter.length;

      // These local choices only operate inside the ordinary midgame
      // comparison. Keep all active Reset, cleanup and Left-repair work.
      function comparePair(active, held) {
        return (
          s.active?.type === active &&
          s.hold === held &&
          s.canHold &&
          options.allowHold !== false &&
          !options.disableConstruction &&
          !options.disableTimelyScoring &&
          !options.disableOrdinarySAllocation &&
          !options[resetScoringExtension] &&
          freeToComparePayments &&
          !currentLedger.safety.coveredCells.length &&
          !currentLedger.dPending
        );
      }

      const currentLTargets = (summary.center?.pending || [])
        .filter((p) => p.family === 'SL' && p.rootId !== null)
        .map((p) => ({
          rootId: p.rootId,
          alternatives: clone(p.alternatives),
        }));
      const currentLClosureLocks = (n) => {
        let targets = clone(currentLTargets),
          closed = [];
        for (const [index, step] of n.path.entries()) {
          const e = step.event,
            rows = e.clearedRows || [];
          targets = targets
            .filter((p) => {
              if (
                e.type === 'L' &&
                p.alternatives.some(
                  (c) => centerCellsKey(c.cells) === centerCellsKey(e.cells),
                )
              ) {
                closed.push(index + 1);
                return false;
              }
              return true;
            })
            .map((p) => ({
              ...p,
              alternatives: p.alternatives.map((c) => ({
                ...c,
                cells: c.cells.map(([x, y]) => [
                  x,
                  rows.includes(y) ? -1 : y + rows.filter((v) => v > y).length,
                ]),
              })),
            }));
        }
        return closed;
      };
      const pendingLOrder = (a, b) => {
        const x = currentLClosureLocks(a),
          y = currentLClosureLocks(b);
        if (x.length !== y.length) return y.length - x.length;
        for (let i = 0; i < x.length; i++)
          if (x[i] !== y[i]) return x[i] - y[i];
        return compareConstruction(a, b);
      };

      // A saved J can still close the actual O when a different Left
      // shoulder changes the first L. Retain that payment in place of a
      // same-root filler, leaving every other beam slot alone.
      function keepCenterJ(next, layer, depth, complete) {
        if (
          complete &&
          depth === 2 &&
          commitment &&
          !stopped &&
          !options.disableConstruction &&
          s.hold === 'T' &&
          s.active.type === 'L' &&
          s.canHold &&
          options.allowHold !== false &&
          !options.disableTimelyScoring &&
          !options[resetScoringExtension] &&
          options.openingPhase === false &&
          !cleanupCommitment &&
          !options.previous &&
          !options.constructionPrevious &&
          !preparationUnresolved &&
          summary.reset?.status === 'inactive' &&
          currentLedger?.account?.allocationVerified &&
          !currentLedger.leftGoals.length &&
          !currentLedger.center.debt.length &&
          !initial.coveredRepair?.cells?.length &&
          !currentLedger.dPending &&
          !currentLedger.safety.coveredCells.length &&
          s.queue[0] === 'J' &&
          observe(raw).queue.filter((t) => t === 'J').length === 1 &&
          paymentRoom()
        ) {
          const [first, j] = commitment.path,
            [job] = currentLedger.center.pending;
          const eq = (x, y) => JSON.stringify(x) === JSON.stringify(y);
          const filler = (p) =>
            p &&
            !p.event.lines &&
            !holdCount(p) &&
            p.event.cells.every(([x]) => x < 4);
          if (
            job?.family === 'OJ' &&
            currentLedger.center.pending.length === 1 &&
            filler(first) &&
            first.event.type === 'L' &&
            j?.event.type === 'J' &&
            !holdCount(j) &&
            !j.event.lines &&
            j.event.cells.every(([x]) => x >= 4 && x < 7) &&
            job.alternatives.some(
              (t) => t.piece === 'J' && eq(t.cells, j.event.cells),
            )
          ) {
            const clean = (n) =>
              n.qualified &&
              clearPayment(n) &&
              !n.resources.hangingL.length &&
              !n.resources.unclassifiedS.length &&
              !n.resources.unclassifiedL.length &&
              n.assessment.heights
                .slice(0, 4)
                .every((h, x) =>
                  n.state.board.slice(40 - h).every((row) => row[x] !== '.'),
                );
            const matches = [];
            for (const [i, n] of layer.entries()) {
              const [p, q] = n.path;
              if (
                !filler(p) ||
                !filler(q) ||
                p.event.type !== 'L' ||
                q.event.type !== 'J' ||
                !n.resources.pendingCenter.some(
                  (k) => k.rootId === job.rootId,
                ) ||
                !clean(n)
              )
                continue;
              const t = next.filter(
                (t) =>
                  t.rootIndex === n.rootIndex &&
                  t.path[0] === p &&
                  eq(t.path[1].event, j.event) &&
                  eq(t.path[1].witness, j.witness) &&
                  !layer.includes(t) &&
                  !t.resources.pendingCenter.length &&
                  clean(t),
              );
              if (t.length === 1) matches.push([i, t[0]]);
            }
            if (matches.length === 1 && paymentRoom()) {
              const [i, n] = matches[0];
              layer[i] = n;
              base.metrics.visibleJPayment = { root: n.rootIndex };
            }
          }
        }
      }

      // After settling S with the held L and clearing a Tetris, prefer
      // a level pair alongside Center when the spare I has tied Left
      // placements. Keep the exact same scoring prefix and Left peak.
      function preferLevelPair(next, layer, depth, complete) {
        if (
          complete &&
          depth === 3 &&
          !stopped &&
          comparePair('I', 'L') &&
          !leftIJobs(s.board) &&
          currentLTargets.length === 1 &&
          rootResource.pendingCenter.length === 1 &&
          commitment?.path.length === 1 &&
          currentLClosureLocks(commitment)[0] === 1 &&
          observe(raw).queue[0] === 'I' &&
          paymentRoom()
        ) {
          const clean = (n) =>
            n.qualified &&
            clearPayment(n) &&
            certifiedCavities(n) &&
            !n.resources.pendingCenter.length &&
            n.path.every(
              (p) =>
                !p.structuralEvidence.newlyCovered && !leftIJobs(p.state.board),
            ) &&
            n.path[0].event.type === 'L' &&
            n.path[0].structuralEvidence.allocation === 'center-completion' &&
            n.path[1].event.type === 'I' &&
            n.path[1].event.lines === 4 &&
            n.path[2].event.type === 'I' &&
            n.path[2].structuralEvidence.allocation === 'left-filler' &&
            n.path[2].event.cells.every(([x]) => x < 4);
          const peak = (n) => Math.max(...n.assessment.heights.slice(0, 4));
          const level = (n) =>
            n.assessment.heights[2] === n.assessment.heights[3];
          for (const [i, n] of layer.entries()) {
            if (level(n) || !clean(n)) continue;
            const alternatives = next.filter(
              (t) =>
                t.rootIndex === n.rootIndex &&
                !layer.includes(t) &&
                t.path[0] === n.path[0] &&
                t.path[1] === n.path[1] &&
                level(t) &&
                holdCount(t.path[2]) === holdCount(n.path[2]) &&
                peak(t) === peak(n) &&
                JSON.stringify(t.rank) === JSON.stringify(n.rank) &&
                clean(t) &&
                publicDrawHorizon(raw, t.path, summary),
            );
            if (alternatives.length === 1 && paymentRoom()) {
              layer[i] = alternatives[0];
              base.metrics.levelLeftPair = true;
              break;
            }
          }
        }
      }

      // Retain the certified double payment when two beam slots after
      // the sole I repair are being used for the same outstanding S.
      // It still has to compete at the next depth, under the usual budget.
      function keepCompletedPairs(next, layer, depth, complete) {
        if (
          complete &&
          !stopped &&
          comparePair('I', 'O') &&
          !commitment &&
          !options.commitment &&
          !raw.queue.includes('I') &&
          leftIJobs(s.board) === 1 &&
          rootResource.pendingCenter.length === 1 &&
          rootResource.pendingCenter[0].family === 'OJ' &&
          best?.path.length === depth &&
          best.continuationChecked &&
          best.qualified &&
          certifiedCavities(best) &&
          !layer.includes(best) &&
          best.resourceRepair?.valid &&
          best.resourceRepair.status === 'visible-left-S-repair' &&
          !best.resources.pendingCenter.length &&
          best.slAllocation?.paid?.length === 1 &&
          best.path[0].event.type === 'I' &&
          best.path[0].structuralEvidence.allocation === 'left-filler' &&
          best.path.some(
            (p) =>
              p.event.type === 'J' &&
              p.structuralEvidence.allocation === 'center-completion',
          ) &&
          best.path.at(-1).event.type === 'L' &&
          best.path.at(-1).structuralEvidence.allocation ===
            'center-completion' &&
          best.path.every(
            (p) =>
              !p.event.lines &&
              !p.structuralEvidence.newlyCovered &&
              !leftIJobs(p.state.board),
          ) &&
          publicDrawHorizon(raw, best.path, summary)
        ) {
          const sId = best.slAllocation.paid[0].sId;
          const waiting = layer.filter(
            (n) =>
              n.rootIndex === best.rootIndex &&
              n.resources.pendingCenter.some(
                (p) => p.family === 'SL' && p.rootId === sId,
              ),
          );
          if (waiting.length > 1) {
            layer[layer.lastIndexOf(waiting.at(-1))] = best;
            base.metrics.paidFloorPair = true;
          }
        }
      }

      // Compare the two S jobs after a covered Left route has already
      // earned admission. The held S and the pending Center S exchange
      // places. Keep the first proof unless both new payments replay.
      function trySolidLeft(n, nodes) {
        if (
          !n ||
          n !== admittedNode ||
          !preparation ||
          preparationUnresolved ||
          n.path.length + 2 > Math.min(maxDepth, raw.queue.length + 1) ||
          options.commitment ||
          commitment ||
          options.previous ||
          options.constructionPrevious ||
          cleanupCommitment ||
          options.openingPhase !== false ||
          options[resetScoringExtension] ||
          options.allowHold === false ||
          options.disableConstruction ||
          options.disableOrdinarySAllocation ||
          options.disableTimelyScoring ||
          !currentLedger?.account?.allocationVerified ||
          summary.reset?.status !== 'inactive' ||
          currentLedger.dPending ||
          currentLedger.leftGoals.length ||
          currentLedger.center.debt.length ||
          currentLedger.safety.coveredCells.length ||
          rootResource.pendingCenter.length ||
          s.active.type !== 'L' ||
          s.hold !== 'T' ||
          !s.canHold ||
          n.state.hold !== 'S' ||
          n.state.queue[0] !== 'L' ||
          n.path[0].event.type !== 'L' ||
          n.path[0].structuralEvidence.allocation !== 'left-filler' ||
          !n.path[0].structuralEvidence.newlyCovered ||
          !n.path.some((p) => p.event.spin === 'full' && p.event.lines === 2) ||
          n.resources.pendingCenter.length !== 1 ||
          n.resources.pendingCenter[0].family !== 'SL' ||
          n.resources.hangingS.length !== 1 ||
          !n.qualified ||
          !clearPayment(n)
        )
          return n;

        const old = publicDrawHorizon(raw, n.path, summary),
          owed = n.resources.pendingCenter[0];
        if (!old || old.hold?.id !== n.resources.hangingS[0].id) return n;
        const alt = nodes
          .filter((v) => {
            const [swap] = v.resources.pendingCenter;
            if (
              v.resources.pendingCenter.length !== 1 ||
              swap.family !== 'SL' ||
              swap.rootId !== old.hold.id ||
              v.path[0].event.type !== 'L' ||
              v.path[0].structuralEvidence.allocation !== 'left-filler' ||
              v.path.some(
                ({ event, structuralEvidence }) =>
                  structuralEvidence.newlyCovered ||
                  (!event.lines &&
                    !event.cells.every(([x]) => x < 4) &&
                    !event.cells.every(([x]) => x >= 4 && x < 7) &&
                    !event.cells.every(([x]) => x >= 7)),
              ) ||
              v.rank[4] !== n.rank[4] ||
              v.rank[7] !== n.rank[7] ||
              v.centerContinuity < n.centerContinuity ||
              v.resources.extraZ !== n.resources.extraZ ||
              !v.qualified ||
              !certifiedCavities(v) ||
              !clearPayment(v)
            )
              return false;
            const draw = publicDrawHorizon(raw, v.path, summary);
            return (
              draw?.hold?.id === owed.rootId &&
              JSON.stringify(draw.drawn) === JSON.stringify(old.drawn) &&
              JSON.stringify(swap.alternatives) ===
                JSON.stringify(owed.alternatives)
            );
          })
          .sort(pendingLOrder)[0];
        if (!alt || !paymentRoom()) return n;

        // A template only identifies the target. Charge and replay the
        // commands at the real pose, then apply ordinary admission.
        function finish(parent, type, region, allocation) {
          const matches = S.geometry(parent.state.board, {
            notches: parent.notches,
          })[region].completions.filter((c) => c.piece === type);
          if (matches.length !== 1) return null;
          const [target] = matches;
          const witness =
            type === 'S' ? ['HOLD', ...target.witness] : target.witness;
          if (
            !paymentRoom() ||
            base.metrics.nodes + witness.length >= searchLimit
          )
            return null;
          base.metrics.nodes += witness.length;
          const r = R.replay(parent.state, witness);
          if (!r.valid || r.events.length !== 1 || r.state.topOut) return null;
          const [event] = r.events;
          if (
            event.type !== type ||
            event.lines ||
            JSON.stringify(event.cells) !== JSON.stringify(target.cells)
          )
            return null;
          const p = {
            state: r.state,
            witness,
            event,
            target: event.target,
            ...policyWitnesses(parent.state),
          };
          const child = candidateNode(p, parent, parent.rootIndex);
          if (
            !child ||
            p.structuralEvidence.allocation !== allocation ||
            p.structuralEvidence.newlyCovered ||
            !certifiedCavities(child) ||
            !clearPayment(child)
          )
            return null;
          return qualify([child])[0];
        }
        const left = finish(alt, 'S', 'left', 'left-filler');
        if (!left || !paymentRoom()) return n;
        const paid = finish(left, 'L', 'center', 'center-completion');
        if (
          !paid ||
          !paymentRoom() ||
          paid.resources.hangingS.length ||
          paid.resources.hangingL.length ||
          paid.resources.pendingCenter.length ||
          !publicDrawHorizon(raw, paid.path, summary) ||
          !certifyContinuation(paid) ||
          !paymentRoom()
        )
          return n;
        remember(paid);
        if (paid !== admittedNode) return n;
        base.metrics.solidLeft = {
          center: old.hold.id,
          left: owed.rootId,
          locks: paid.path.length,
        };
        return paid;
      }

      const cleanBest = (nodes, allowance = Infinity) => {
        const start = base.metrics.nodes,
          prior = screeningLimit;
        screening.calls++;
        screeningLimit = Math.min(prior, start + allowance);
        try {
          const ordered = nodes
            .filter((n) => n.cycleDebt === 0 && certifiedCavities(n))
            .sort(pendingLOrder);

          // With Left D pending, if two completed pairs and a full double are in
          // this layer, spend the limited screening work on that candidate
          // before extending a second S wait. The remaining S still needs
          // a visible, independently verified repair.
          if (
            s.active?.type === 'T' &&
            s.hold === 'S' &&
            s.canHold &&
            noSavedPayment &&
            currentLedger.dPending &&
            S.leftSurface.isD(s.board) &&
            !currentLedger.safety.coveredCells.length &&
            !leftIJobs(s.board) &&
            options.allowHold !== false &&
            !options.disableConstruction &&
            !options.disableTimelyScoring &&
            !options.disableOrdinarySAllocation &&
            !options[resetScoringExtension] &&
            ordered.length > 1 &&
            Number.isFinite(allowance) &&
            allowance > 0 &&
            ordered[0].path.length === 5 &&
            observe(raw).queue.includes('S') &&
            ordered.some(
              (n) =>
                n.slAllocation?.paid.length === 1 &&
                n.resources.pendingCenter.some((p) => p.family === 'SL'),
            )
          ) {
            const full = ordered.filter(
              (n) =>
                n.path.length === 5 &&
                n.qualified &&
                clearPayment(n) &&
                n.assessment.right.entry?.status !== 'unresolved-budget' &&
                !n.resources.pendingCenter.length &&
                !n.resources.hangingL.length &&
                n.resources.hangingS.length === 1 &&
                n.slAllocation?.paid.length === 1 &&
                n.slAllocation.paid[0].sId === summary.instances.hold.id &&
                n.path[0].event.type === 'T' &&
                n.path[0].event.lines === 2 &&
                n.path[0].event.spin === 'full' &&
                n.path.every(
                  (p, i) =>
                    !p.structuralEvidence.newlyCovered &&
                    !leftIJobs(p.state.board) &&
                    (!i ||
                      (!p.event.lines &&
                        p.event.cells.every(([x]) => x >= 4 && x < 7))),
                ) &&
                cycleResources(n.path).centerCompletions === 2 &&
                publicDrawHorizon(raw, n.path, summary)?.hold?.id ===
                  n.resources.hangingS[0].id,
            );
            if (full.length === 1 && ordered[0] !== full[0]) {
              const i = ordered.indexOf(full[0]);
              ordered.unshift(...ordered.splice(i, 1));
              screening.paidCenterFirst = i;
            }
          }

          let unknownHigher = 0;
          for (const n of ordered) {
            const sampledNow = now();
            if (sampledNow >= deadline) {
              screening.budgetStops++;
              recordStop('screening-precheck', {
                reason: 'deadline',
                deadline,
                sampledNow,
                screeningLimit,
              });
              return null;
            }
            const beforeUnknown = screening.unfinished;
            if (certifyContinuation(n)) {
              if (n.resourceRepair?.waitingStage)
                n.pendingLSelection = {
                  scope: 'same-horizon-searched-candidates',
                  horizon: n.path.length,
                  currentPendingClosures: currentLClosureLocks(n).length,
                  currentPendingClosureLocks: currentLClosureLocks(n),
                  higherRankedUnresolved: unknownHigher,
                  globallyOptimal: false,
                };
              return preserveExtraZ(n, ordered, {
                protect: (incumbent) => {
                  remember(incumbent);
                  return admittedNode === incumbent;
                },
                certify: (candidate) =>
                  now() < deadline &&
                  base.metrics.nodes < limit &&
                  certifyContinuation(candidate),
              });
            }
            if (screening.unfinished > beforeUnknown) unknownHigher++;
            // Completed cached/no-work proofs remain usable at zero remaining nodes.
            // A zero allowance cannot turn an unfinished query into negative evidence.
            if (
              base.metrics.nodes >= screeningLimit &&
              screening.unfinished > beforeUnknown
            ) {
              screening.budgetStops++;
              recordStop('screening-node-limit', {
                reason: 'nodes',
                screeningLimit,
              });
            }
          }
          return null;
        } finally {
          screening.nodes += base.metrics.nodes - start;
          screeningLimit = prior;
        }
      };
      const rootScreenIncomplete = screening.unfinished + screening.budgetStops;
      let best =
        preparation && resourceSafe(preparation)
          ? preparation
          : cleanBest(frontier, screeningAllowance);
      base.metrics.depth = best ? best.path.length : 0;
      base.metrics.completeDepth =
        root.complete &&
        best &&
        !stopped &&
        screening.unfinished + screening.budgetStops === rootScreenIncomplete
          ? 1
          : 0;
      base.metrics.completedBeamDepth = root.complete ? 1 : 0;
      remember(best);
      // References only: do not change ordinary beam generation or proof scheduling.
      let pairedS = null;
      let layer = diversify(frontier, width),
        comparisonLayer = frontier;
      const centerPair =
        !commitment && !cleanupCommitment && centerPairContext(raw, s, options);

      const supportS =
        !commitment &&
        !cleanupCommitment &&
        supportSContext(raw, s, options, summary);
      // Every attempted Left route wanted the only visible O. If none
      // finished and a Center L reaches a double, the O may still be behind
      // a second T. With one safe Left lock already admitted, expand to
      // the choice of banking that T before repeating speculative repairs.
      const deferCenterPayment = (next, depth) => {
        const route = base.metrics.contourRoutes;
        if (
          s.active?.type !== 'L' ||
          !s.hold ||
          !s.canHold ||
          s.hold === 'O' ||
          !screening.enabled ||
          !admittedNode ||
          admittedNode.path.length !== 1 ||
          admittedNode.path[0].event.lines ||
          !admittedNode.path[0].event.cells.every(([x]) => x < 4) ||
          !route?.attempted ||
          route.completed ||
          route.incomplete ||
          !initial.leftRoutes.routes.every((r) => r.pieces.includes('O')) ||
          options.openingPhase !== false ||
          options.previous ||
          options.commitment ||
          options.constructionPrevious ||
          cleanupCommitment ||
          preparation ||
          preparationUnresolved ||
          !initial.right.slots.length
        )
          return false;

        const { state, inventory } = options.obligationContext || {};
        if (
          state?.account?.reset?.status !== 'inactive' ||
          !state.account.allocationVerified ||
          state.center?.pending?.length !== 0 ||
          state.center.debt?.length !== 0 ||
          state.leftGoals?.length !== 0 ||
          state.safety?.coveredCells?.length !== 0 ||
          state.dPending ||
          leftIJobs(s.board)
        )
          return false;

        // With Hold occupied every lock consumes one preview. Ignore any
        // inferred extension beyond the actual six pieces.
        const shown = observe(raw).queue,
          nextT = shown.indexOf('T', 1);
        if (
          shown[0] !== 'T' ||
          nextT < 0 ||
          depth > nextT + 1 ||
          shown.indexOf('O') <= nextT ||
          shown.indexOf('O') !== shown.lastIndexOf('O')
        )
          return false;
        return next.some(
          (n) =>
            !holdCount(n.path[0]) &&
            n.path[0].event.cells.every(([x]) => x >= 4 && x < 7) &&
            n.path.some(
              (p) => p.event.spin === 'full' && p.event.lines === 2,
            ) &&
            n.assessment.regionalSupport &&
            !n.cycleDebt &&
            certifiedCavities(n) &&
            n.resources?.pendingCenter?.some(
              (c) =>
                c.rootId === inventory?.active?.id &&
                c.family === 'LO' &&
                !c.lost,
            ),
        );
      };
      const completedSLLayers = root.complete ? [frontier] : [];
      const traceLayer = (nodes, chosen, depth, complete) => {
        if (!trace) return;
        trace.record('layer', 'ordinary', () => ({
          depth,
          complete,
          width,
          candidates: nodes.length,
          retained: chosen.length,
        }));
        for (const n of nodes)
          trace.candidate(
            'ordinary',
            n,
            chosen.includes(n) ? 'beam-retained' : 'beam-pruned',
            {
              depth,
              proofStatus: n.continuationChecked
                ? 'verified-prefix'
                : n.path[0]?.gapAccess?.reachable === null ||
                    n.resourceRepair?.valid === null
                  ? 'unfinished'
                  : 'not-certified',
            },
          );
      };
      if (
        admittedNode?.path.length === 1 &&
        admittedNode.resourceRepair?.valid === true &&
        admittedNode.resourceRepair.status === 'visible-left-S-repair' &&
        admittedNode.path[0].event.type === 'O' &&
        admittedNode.path[0].structuralEvidence.allocation === 'left-filler' &&
        !admittedNode.path[0].event.lines &&
        noSavedPayment &&
        !currentLedger.dPending &&
        !currentLedger.safety.coveredCells.length &&
        !options[resetScoringExtension] &&
        options.allowHold !== false &&
        screening.enabled &&
        s.canHold &&
        s.hold === 'S' &&
        s.active?.type === 'O' &&
        s.queue.filter((t) => t === 'L').length === 1 &&
        s.queue.filter((t) => t === 'I').length === 1 &&
        s.queue.indexOf('L') > s.queue.indexOf('I')
      )
        paidLeftO = admittedNode.path[0].event;
      traceLayer(frontier, layer, 1, root.complete && !stopped);
      for (
        let depth = 2;
        depth <= maxDepth && !stopped && layer.length;
        depth++
      ) {
        const next = [],
          seen = new Map();
        let complete = true;
        for (const n of layer) {
          if (!n.state.active) continue;
          expandedRoots.add(n.rootIndex);
          const e = enumerate(n.state);
          if (!e.complete) complete = false;
          for (const p of e.placements) {
            if (
              !trace &&
              (!S.canonicalClear(p.event) ||
                spendsReservedT(p, n) ||
                !ordinaryCenterEligible(n.state, p, n.notches))
            )
              continue;
            const child = trace
              ? candidateNode(p, n, n.rootIndex)
              : nodeFor(p, n, initial, n.rootIndex, readAssessment, true);
            if (!child || !child.notchValid || child.cycleDebt) continue;
            const key = nodeKey(child),
              prior = seen.get(key);
            if (!prior || compare(child, prior) < 0) {
              if (trace && prior)
                trace.candidate('ordinary', prior, 'deduplicated');
              seen.set(key, child);
            } else if (trace)
              trace.candidate('ordinary', child, 'deduplicated');
          }
          if (stopped) break;
        }
        next.push(...qualify([...seen.values()]));
        if (stopped) complete = false;
        if (complete) {
          base.metrics.completedBeamDepth = depth;
          completedSLLayers.push(next);
        }
        if (next.length) {
          const beforeIncomplete = screening.unfinished + screening.budgetStops;
          const defer =
            complete &&
            !stopped &&
            depth < maxDepth &&
            deferCenterPayment(next, depth);
          if (defer) (screening.deferredForCenterO ??= []).push(depth);
          let candidate = defer
            ? null
            : cleanBest(next, depth < maxDepth ? screeningAllowance : Infinity);
          const screeningComplete =
            !defer &&
            screening.unfinished + screening.budgetStops === beforeIncomplete;
          remember(candidate);
          if (complete && !stopped) candidate = trySolidLeft(candidate, next);
          // The last public draw can release a held T before Reset. Use
          // only a checked full double and still run normal final admission.
          if (
            options[resetScoringExtension] &&
            candidate &&
            raw.hold === 'T' &&
            depth === raw.queue.length + 1 &&
            noSavedPayment &&
            !currentLedger.dPending &&
            candidate.continuationChecked &&
            candidate.qualified &&
            candidate.assessment.regionalSupport &&
            candidate.assessment.maxHeight < 20 &&
            candidate.assessment.right.entry?.status !== 'unresolved-budget' &&
            !candidate.coveredRepairDebt.length &&
            candidate.path.at(-1).structuralEvidence.allocation ===
              'scoring-double' &&
            candidate.path.at(-1).event.spin === 'full' &&
            candidate.path.at(-1).event.lines === 2 &&
            holdCount(candidate.path.at(-1)) === 1 &&
            candidate.path.slice(0, -1).every((p) => !holdCount(p)) &&
            publicDrawHorizon(raw, candidate.path, summary)
          ) {
            const path = candidate.path,
              t = path.at(-1);
            // Stopping on a peer leaves this exact extension of the
            // previous admission intact. Do not credit a completed layer.
            if (
              !complete &&
              stopped &&
              best &&
              best === admittedNode &&
              best.path.length === depth - 1 &&
              best.path.at(-1).structuralEvidence.allocation ===
                'right-cap-preparation' &&
              best.path.every((p, i) => p === path[i] && !p.event.lines) &&
              !best.resources.pendingCenter.length &&
              !best.coveredRepairDebt.length &&
              !candidate.resources.pendingCenter.length &&
              !candidate.resourceRepair?.waitingStage &&
              !leftIJobs(candidate.state.board)
            ) {
              best = candidate;
              base.metrics.heldCapExtension = {
                prefix: depth - 1,
                locks: depth,
              };
            }
            // If a Tetris and this same double leave a new S waiting
            // on an unshown L, prefer a unique, debt-free Left S sibling.
            const repair = candidate.resourceRepair;
            if (
              complete &&
              candidate === admittedNode &&
              !stopped &&
              path[0].event.lines === 4 &&
              repair?.waitingStage &&
              repair.publicDrawsExhausted &&
              !repair.path.length &&
              path.at(-2).event.type === 'S' &&
              path.at(-2).structuralEvidence.allocation ===
                'center-partner-preparation' &&
              candidate.resources.pendingCenter.length === 1 &&
              candidate.resources.pendingCenter[0].family === 'SL' &&
              candidate.resources.pendingCenter[0].rootId === repair.rootId
            ) {
              const prefix = path.slice(0, -2),
                same = (a, b) => JSON.stringify(a) === JSON.stringify(b);
              const matches = next.filter((n) => {
                const s = n.path.at(-2),
                  end = n.path.at(-1);
                return (
                  prefix.every((p, i) => p === n.path[i]) &&
                  s.event.type === 'S' &&
                  !holdCount(s) &&
                  !s.event.lines &&
                  s.structuralEvidence.allocation === 'left-filler' &&
                  s.event.cells.every(([x]) => x < 4) &&
                  same(end.witness, t.witness) &&
                  same(end.event, t.event) &&
                  !s.structuralEvidence.newlyCovered &&
                  !leftIJobs(s.state.board) &&
                  !leftIJobs(n.state.board) &&
                  !n.coveredRepairDebt.length &&
                  !n.resources.pendingCenter.length &&
                  !n.resources.violations.length &&
                  n.notchValid &&
                  !n.cycleDebt &&
                  certifiedCavities(n) &&
                  n.qualified &&
                  n.assessment.right.entry?.status !== 'unresolved-budget' &&
                  n.assessment.maxHeight < 20 &&
                  n.assessment.regionalSupport
                );
              });
              const room = () =>
                base.metrics.nodes < searchLimit && now() < searchDeadline;
              if (
                matches.length === 1 &&
                room() &&
                certifyContinuation(matches[0]) &&
                !matches[0].resourceRepair?.waitingStage &&
                room()
              ) {
                base.metrics.closedBeforeDouble = { sId: repair.rootId };
                candidate = matches[0];
              }
            }
          }
          base.metrics.depth = Math.max(base.metrics.depth, depth);
          // Unknown competing endpoint proofs limit coverage, not this candidate's
          // own positive certificate. Preserve the completed expansion-layer choice;
          // report screening completeness separately and still require final admission.
          if (complete && candidate) {
            best =
              preparation && depth < preparation.path.length
                ? preparation
                : candidate;
            comparisonLayer = next;
            if (screeningComplete) base.metrics.completeDepth = depth;
          }
        }
        layer = diversify(
          next,
          width,
          historyDiversityEnabled(initial.resources),
        );
        if (
          complete &&
          centerPair &&
          (depth === 2 || centerPair.root !== undefined)
        ) {
          retainCenterPair(
            layer,
            next,
            depth,
            centerPair,
            admittedNode === best ? best : null,
          );
          if (centerPair.root !== undefined)
            base.metrics.visibleCenterRoute = centerPair;
        }

        // Replace only a non-scoring sibling at the same root, leaving
        // width and all endpoint, payment and final admission checks intact.
        if (
          settledPairs &&
          noSavedPayment &&
          !currentLedger.dPending &&
          !currentLedger.safety.coveredCells.length &&
          !base.metrics.contourRoutes.selected &&
          !base.metrics.contourRoutes.incomplete &&
          complete &&
          !stopped &&
          (depth === 2 || depth === 3)
        ) {
          const matches = next.filter(
            (n) =>
              n.qualified &&
              n.notchValid &&
              !n.cycleDebt &&
              n.path.every(
                (p, i) =>
                  JSON.stringify(p.event) ===
                    JSON.stringify(settledPairs[i].event) &&
                  JSON.stringify(p.witness) ===
                    JSON.stringify(settledPairs[i].witness),
              ),
          );
          if (matches.length === 1 && !layer.includes(matches[0])) {
            const paid = matches[0];
            const slot = layer.findIndex(
              (n) =>
                n.rootIndex === paid.rootIndex &&
                n.path.slice(0, -1).every((p, i) => p === paid.path[i]) &&
                n.path.at(-1).event.type === paid.path.at(-1).event.type &&
                n.path.at(-1).structuralEvidence.allocation === 'left-filler' &&
                n.path.every((p) => !p.event.lines) &&
                (depth === 3 || n.resources.pendingCenter.length === 1),
            );
            if (slot >= 0) {
              layer[slot] = paid;
              (base.metrics.testedCenterProof ||= []).push(depth);
            }
          }
        }
        if (complete && supportS && !base.metrics.leftSupportS) {
          const kept = retainSupportS(supportS, frontier, next, layer);
          if (kept) base.metrics.leftSupportS = kept;
        }
        // Can both L and S be housed while keeping the same held T and I clear?
        if (
          complete &&
          !stopped &&
          depth >= 2 &&
          depth + 2 <= maxDepth &&
          depth + 2 <= raw.queue.length &&
          !options.commitment &&
          !commitment &&
          !cleanupCommitment &&
          !preparation &&
          !preparationUnresolved &&
          options.openingPhase === false &&
          !options.previous &&
          !options.constructionPrevious &&
          options.allowHold !== false &&
          s.canHold &&
          s.hold === 'S' &&
          summary.reset?.status === 'inactive' &&
          options.obligationContext?.state?.account?.allocationVerified &&
          !options.obligationContext.state.dPending &&
          !options.obligationContext.state.leftGoals.length &&
          !options.obligationContext.state.center.debt.length &&
          !rootResource.pendingCenter.length &&
          !initial.coveredRepair?.cells?.length &&
          !leftIJobs(s.board) &&
          best?.path.length === depth &&
          best.qualified &&
          best.continuationChecked &&
          best.notchValid &&
          !best.cycleDebt &&
          !best.coveredRepairDebt.length &&
          !best.resources.pendingCenter.length &&
          best.path[0].event.type === 'S' &&
          holdCount(best.path[0]) === 1 &&
          best.path
            .slice(0, -1)
            .every(
              (p) => !p.event.lines && p.event.cells.every(([x]) => x < 4),
            ) &&
          best.path.at(-1).event.type === 'I' &&
          best.path.at(-1).event.lines === 4 &&
          best.state.hold === 'T' &&
          best.state.active?.type === 'L' &&
          best.state.queue[0] === 'S'
        ) {
          const mark = (base.metrics.houseVisiblePair = {
              before: base.metrics.nodes,
              depth,
              pool: 0,
              tried: 0,
            }),
            spare = () =>
              !stopped &&
              now() < searchDeadline &&
              base.metrics.nodes < searchLimit,
            eq = (a, b) => JSON.stringify(a) === JSON.stringify(b),
            lhs = (e) => e.cells.every(([x]) => x < 4),
            mid = (e) => e.cells.every(([x]) => x >= 4 && x < 7),
            advance = (n, p) =>
              candidateNode(
                { ...p, ...policyWitnesses(n.state) },
                n,
                n.rootIndex,
              );
          function testPair() {
            const stock = publicDrawHorizon(raw, best.path, summary);
            if (
              !stock ||
              stock.active?.type !== 'L' ||
              stock.queue[0]?.type !== 'S'
            )
              return;
            // Reject a covered route unless one S could fill every gap above the quad.
            // This geometry is only a filter. The replay below checks the actual movement.
            function shape(n) {
              const b = n.state.board,
                holes = A.covered(b).filter(([x]) => x < 4);
              if (!holes.length) return false;
              const [x, y] = holes[0];
              for (const rotation of [0, 1]) {
                const cells = R.cells({ type: 'S', rotation, x: 0, y: 0 });
                for (const [u, v] of cells) {
                  if (!spare()) return false;
                  base.metrics.nodes++;
                  const landing = cells.map(([a, b]) => [x + a - u, y + b - v]);
                  if (
                    landing.some(
                      ([i, j]) => i < 0 || i >= 4 || b[j]?.[i] !== '.',
                    )
                  )
                    continue;
                  const t = b.map((row) => [...row]);
                  for (const [i, j] of landing) t[j][i] = 'S';
                  if (!A.covered(t).some(([k]) => k < 4) && !leftIJobs(t))
                    return true;
                }
              }
              return false;
            }
            const quad = best.path.at(-1),
              pool = [];
            for (const n of completedSLLayers[depth - 2]) {
              if (
                !n.qualified ||
                n.cycleDebt ||
                !n.notchValid ||
                n.state.hold !== 'T' ||
                n.state.active?.type !== 'I' ||
                n.path[0].event.type !== 'S' ||
                !mid(n.path[0].event) ||
                holdCount(n.path[0]) !== 1 ||
                n.path.some((p) => p.event.lines) ||
                !n.path.slice(1).every((p) => lhs(p.event)) ||
                n.resources.pendingCenter.length !== 1 ||
                n.resources.pendingCenter[0].family !== 'SL' ||
                n.resources.violations.length ||
                !n.coveredRepairDebt.length ||
                n.assessment.maxHeight >= 20
              )
                continue;
              const cost = quad.witness.length;
              if (!spare() || base.metrics.nodes + cost >= searchLimit) return;
              base.metrics.nodes += cost;
              const z = R.replay(n.state, quad.witness);
              if (
                !z.valid ||
                z.state.topOut ||
                z.events.length !== 1 ||
                !eq(z.events[0], quad.event)
              )
                continue;
              const k = advance(n, {
                ...quad,
                state: z.state,
                event: z.events[0],
              });
              if (!k) continue;
              const v = publicDrawHorizon(raw, k.path, summary);
              const same = (v, w) =>
                v &&
                eq(v.drawn, w.drawn) &&
                eq(v.active, w.active) &&
                eq(v.hold, w.hold) &&
                eq(v.queue, w.queue) &&
                eq(v.placed.slice().sort(), w.placed.slice().sort()) &&
                v.placed.at(-1) === w.placed.at(-1);
              if (same(v, stock) && shape(k)) pool.push(k);
            }
            mark.pool = pool.length;
            if (!spare() || pool.length !== 1) return;
            function moves(n) {
              if (!spare()) return null;
              const r = R.placements(n.state, {
                allowHold: false,
                maxNodes: searchLimit - base.metrics.nodes,
                deadline: searchDeadline,
                now,
              });
              base.metrics.nodes += r.visited;
              return r.complete && spare()
                ? ordinaryPlacementOutcomes(r.placements)
                : null;
            }
            function pairs(parent, pay) {
              const first = moves(parent),
                out = [];
              if (!first) return null;
              for (const l of first) {
                if (!spare()) return null;
                if (l.event.lines || (!mid(l.event) && (pay || !lhs(l.event))))
                  continue;
                const k = advance(parent, l);
                if (
                  !k ||
                  k.assessment.maxHeight >= 20 ||
                  k.resources.violations.length
                )
                  continue;
                if (
                  pay &&
                  (k.resources.pendingCenter.length ||
                    k.path.at(-1).structuralEvidence.allocation !==
                      'center-completion')
                )
                  continue;
                const second = moves(k);
                if (!second) return null;
                for (const s of second) {
                  if (!spare()) return null;
                  if (
                    s.event.lines ||
                    (!lhs(s.event) && (pay || !mid(s.event)))
                  )
                    continue;
                  const u = advance(k, s);
                  mark.tried++;
                  if (
                    !u ||
                    u.assessment.maxHeight >= 20 ||
                    u.coveredRepairDebt.length ||
                    leftIJobs(u.state.board) ||
                    u.resources.pendingCenter.length ||
                    u.resources.violations.length ||
                    u.resources.tCollision ||
                    A.covered(u.state.board).some(([x]) => x < 4)
                  )
                    continue;
                  out.push(u);
                }
              }
              return out;
            }
            // One possible in-region home on the stock route suffices to leave it alone.
            const keep = pairs(best, false);
            mark.ordinary = keep?.length;
            if (!keep || keep.length || !spare()) return;
            const newPairs = pairs(pool[0], true);
            mark.paid = newPairs?.length;
            if (!newPairs || newPairs.length !== 1 || !spare()) return;
            const valid = qualify(newPairs).filter(
              (n) =>
                n.qualified &&
                n.assessment.regionalSupport &&
                !n.assessment.sealed &&
                !n.resources.hangingS.length &&
                !n.resources.hangingL.length &&
                !n.resources.unclassifiedS.length &&
                !n.resources.unclassifiedL.length &&
                certifiedCavities(n) &&
                publicDrawHorizon(raw, n.path, summary) &&
                cycleResources(n.path).centerCompletions === 1 &&
                cycleResources(n.path).quads === 1,
            );
            if (valid.length !== 1 || !spare()) return;
            const opt = cleanBest(valid);
            if (!opt || opt.resourceRepair?.waitingStage || !spare()) return;
            remember(opt);
            if (admittedNode === opt && spare()) return opt;
          }
          const paid = testPair();
          mark.after = base.metrics.nodes;
          mark.selected = !!paid;
          if (paid) {
            best = paid;
            comparisonLayer = [paid];
            base.metrics.depth = paid.path.length;
            break;
          }
        }

        // Two paths with the same first J can both leave the same O
        // unpaid. Use just one of those slots to carry the admitted O/J
        // through the visible S/L payment. Do not increase beam width.
        if (
          complete &&
          !stopped &&
          best &&
          best === admittedNode &&
          best.path.length === depth &&
          !layer.includes(best) &&
          noSavedPayment &&
          !options[resetScoringExtension] &&
          raw.hold === 'J' &&
          raw.active?.type === 'O' &&
          !raw.queue.includes('I') &&
          best.state.hold === 'T' &&
          best.continuationChecked &&
          !best.coveredRepairDebt.length &&
          !best.resourceRepair?.waitingStage &&
          best.path[0].event.type === 'J' &&
          best.path[0].structuralEvidence.allocation === 'left-filler' &&
          best.path[0].event.cells.every(([x]) => x < 4) &&
          best.path.every(
            (p) =>
              !p.event.lines &&
              !p.structuralEvidence.newlyCovered &&
              !leftIJobs(p.state.board),
          ) &&
          publicDrawHorizon(raw, best.path, summary)
        ) {
          const last = best.path.at(-1),
            prior = best.path.at(-2);
          const staged =
            last.event.type === 'S' &&
            last.structuralEvidence.allocation ===
              'center-partner-preparation' &&
            prior.event.type === 'J' &&
            prior.structuralEvidence.allocation === 'center-completion' &&
            best.resources.pendingCenter.length === 1 &&
            best.resources.pendingCenter[0].family === 'SL' &&
            best.resourceRepair?.path?.length === 1 &&
            best.resourceRepair.path[0].event.type === 'L' &&
            best.state.active?.type === 'L' &&
            best.state.queue[0] === 'Z';
          const closed =
            pairedS &&
            depth === pairedS.path.length + 1 &&
            pairedS.path.every((p, i) => p === best.path[i]) &&
            last.event.type === 'L' &&
            last.structuralEvidence.allocation === 'center-completion' &&
            best.state.active?.type === 'Z' &&
            !best.resources.pendingCenter.length;
          if (staged || closed) {
            const slots = layer.filter(
              (n) =>
                n.path[0] === best.path[0] &&
                n.state.hold === best.state.hold &&
                n.resources.pendingCenter.some(
                  (p) =>
                    p.family === 'OJ' &&
                    p.rootId === summary.instances.active.id,
                ),
            );
            if (slots.length > 1) {
              layer[layer.lastIndexOf(slots.at(-1))] = best;
              if (staged) {
                pairedS = best;
                base.metrics.retainedCenterPayment = { staged: depth };
              } else base.metrics.retainedCenterPayment.paid = depth;
            }
          }
        }
        keepCenterJ(next, layer, depth, complete);
        preferLevelPair(next, layer, depth, complete);
        keepCompletedPairs(next, layer, depth, complete);
        traceLayer(next, layer, depth, complete);
      }
      if (
        cleanupCommitment &&
        (!best || !coversResourceGoal(best, cleanupCommitment))
      )
        best = cleanupCommitment;
      const searchedChoice = best;
      let comparisonSaved = commitment;
      const comparisonProofs = new Map(),
        timingDecisions = new Map();
      const recordTiming = (candidate, saved, result) => {
        if (!timingDecisions.has(candidate))
          timingDecisions.set(candidate, new Map());
        timingDecisions.get(candidate).set(saved, result);
        return result;
      };
      const timingDecision = (candidate, saved = comparisonSaved) => {
        const result = scoringReplacement(candidate, saved, commitment);
        if (!result.allowed || !result.delayed.length)
          return recordTiming(candidate, saved, result);
        // A favorable number on a speculative descendant is not a proved benefit.
        // Certify the equal-horizon original-goal route once, charging the same
        // shared budget. Unknown rejects this exception, never the saved goal.
        if (!comparisonProofs.has(saved))
          comparisonProofs.set(
            saved,
            Boolean(
              saved.qualified &&
              saved.assessment.right.entry?.status !== 'unresolved-budget' &&
              accessSafe(saved) &&
              resourceSafe(saved),
            ),
          );
        const referenceCertified = comparisonProofs.get(saved);
        return recordTiming(candidate, saved, {
          ...result,
          allowed: referenceCertified,
          referenceCertified,
          reason: referenceCertified
            ? 'certified-endpoint-dominance'
            : 'unproved-equal-horizon-reference',
          referencePrefix: saved.path.map((p) => ({
            witness: p.witness,
            event: p.event,
          })),
        });
      };
      const timingDescription = (candidate, saved) => {
        const checked = timingDecisions.get(candidate)?.get(saved);
        if (checked) return checked;
        const result = scoringReplacement(candidate, saved, commitment);
        return result.allowed && result.delayed.length
          ? {
              ...result,
              allowed: false,
              reason: 'endpoint-comparison-not-run',
              referenceCertified: null,
            }
          : result;
      };
      const timelyReplacement = (candidate, saved = comparisonSaved) =>
        !commitment ||
        options.disableTimelyScoring ||
        timingDecision(candidate, saved).allowed;
      if (commitment) {
        // The saved suffix may end at its goal while the fresh search already sees
        // another ordinary piece. Compare both choices at that same lock horizon,
        // reusing searched descendants of the exact saved proof rather than hiding
        // the fresh lookahead or inventing an unsearched continuation.
        const matchesSaved = (n) =>
          n.path.length >= commitment.path.length &&
          commitment.path.every(
            (p, i) =>
              JSON.stringify(p.event) === JSON.stringify(n.path[i].event) &&
              sameObservedResult(p.state, n.path[i].state),
          );
        const replayedExtensions = new Map(),
          extendSaved = (n) => {
            if (!replayedExtensions.has(n))
              replayedExtensions.set(
                n,
                extendSavedOutcome(
                  commitment,
                  n,
                  initial,
                  (units) => {
                    if (now() >= deadline || base.metrics.nodes + units > limit)
                      return false;
                    base.metrics.nodes += units;
                    return true;
                  },
                  readAssessment,
                ),
              );
            return replayedExtensions.get(n);
          };
        let savedExtensions,
          saved = commitment,
          fresh = best,
          replacement = false,
          rankingPreferred = false;
        // A shorter fresh endpoint cannot compete with a saved Center
        // preparation. When its two Left fillers spend the only I and
        // strand another I-only floor, compare a different placement of
        // those same pieces followed by the exact saved preparation.
        if (
          fresh &&
          fresh.path.length < saved.path.length &&
          saved.path.length === 3 &&
          saved.path[1].event.type === 'I' &&
          saved.path[0].event.type === 'J' &&
          saved.path[2].event.type === 'L' &&
          saved.path[2].structuralEvidence.allocation ===
            'center-partner-preparation' &&
          saved.resources?.pendingCenter.length === 1 &&
          !stopped &&
          searchLimit === limit &&
          completedSLLayers[1] &&
          admittedNode === saved &&
          !leftIJobs(s.board) &&
          !leftIJobs(saved.path[0].state.board) &&
          leftIJobs(saved.state.board) &&
          fresh.path.every((p) => !p.event.lines) &&
          saved.path
            .slice(0, 2)
            .every(
              (p) =>
                p.structuralEvidence.allocation === 'left-filler' &&
                !p.structuralEvidence.newlyCovered,
            ) &&
          !raw.queue.includes('I') &&
          raw.queue.includes('O') &&
          s.canHold &&
          s.hold === 'J' &&
          s.active.type === 'I' &&
          freeToComparePayments &&
          !currentLedger.dPending &&
          !currentLedger.safety.coveredCells.length &&
          options.allowHold !== false &&
          !options.disableTimelyScoring &&
          !options[resetScoringExtension] &&
          !rootResource.pendingCenter.length &&
          saved.path.every((p) => !p.event.lines)
        ) {
          const ref = saved.path[2],
            origin = publicDrawHorizon(raw, saved.path, summary),
            eq = (a, b) => JSON.stringify(a) === JSON.stringify(b),
            room = () =>
              !stopped &&
              now() < searchDeadline &&
              base.metrics.nodes < searchLimit;
          const alternatives = [];
          for (const pair of completedSLLayers[1]) {
            if (!origin || !room()) break;
            if (
              !pair.path.every(
                (p, i) =>
                  p.event.type === saved.path[i].event.type &&
                  p.structuralEvidence.allocation === 'left-filler' &&
                  !p.structuralEvidence.newlyCovered &&
                  !leftIJobs(p.state.board) &&
                  !p.event.lines,
              )
            )
              continue;
            if (base.metrics.nodes + ref.witness.length >= searchLimit) {
              alternatives.length = 0;
              break;
            }
            base.metrics.nodes += ref.witness.length;
            const replay = R.replay(pair.state, ref.witness);
            if (
              !replay.valid ||
              replay.events.length !== 1 ||
              !eq(replay.events[0], ref.event)
            )
              continue;
            const n = candidateNode(
              { ...ref, state: replay.state, ...policyWitnesses(pair.state) },
              pair,
              pair.rootIndex,
            );
            if (
              n &&
              !leftIJobs(n.state.board) &&
              certifiedCavities(n) &&
              !n.coveredRepairDebt.length &&
              n.assessment.regionalSupport &&
              n.assessment.maxHeight < 20 &&
              eq(publicDrawHorizon(raw, n.path, summary), origin) &&
              eq(n.resources.pendingCenter, saved.resources.pendingCenter) &&
              coversResourceGoal(n, saved)
            )
              alternatives.push(n);
          }
          // Recheck the strongest option, including the actual public
          // payment. An unfinished proof leaves the saved advice intact.
          const option =
            room() &&
            certifyStrongestAllocation(alternatives, (n) => {
              qualify([n]);
              if (
                !n.qualified ||
                n.assessment.right.entry?.status === 'unresolved-budget' ||
                !eq(n.rank, saved.rank) ||
                orderContinuations([saved, n])[0] !== n ||
                !room() ||
                !certifyContinuation(n) ||
                !room()
              )
                return false;
              const repair = n.resourceRepair;
              return (
                repair?.valid === true &&
                repair.status === 'visible-Center-and-S-repair' &&
                !repair.waitingStage &&
                repair.path?.some(
                  (p) =>
                    p.event.type === 'O' &&
                    n.resources.pendingCenter[0].alternatives.some(
                      (k) => k.piece === 'O' && eq(k.cells, p.event.cells),
                    ),
                ) &&
                repair.path.every(
                  (p) => p.state && !leftIJobs(p.state.board),
                ) &&
                !!publicDrawHorizon(raw, [...n.path, ...repair.path], summary)
              );
            });
          if (option && room()) {
            base.metrics.leftPairFinish = {
              compared: alternatives.length,
              priorLocks: saved.path.length,
            };
            best = option;
            fresh = option;
          }
        }

        if (
          fresh &&
          coversResourceGoal(fresh, commitment) &&
          fresh.path.length > saved.path.length
        ) {
          const candidates = comparisonLayer
            .filter((n) => n.path.length === fresh.path.length)
            .map((n) => (matchesSaved(n) ? n : extendSaved(n)))
            .filter(
              (n) =>
                n &&
                n.cycleDebt === 0 &&
                n.notchValid &&
                certifiedCavities(n) &&
                n.assessment.maxHeight < 20 &&
                n.assessment.regionalSupport,
            );
          const qualified = qualify(candidates).filter(
            (n) =>
              n.qualified &&
              n.assessment.right.entry?.status !== 'unresolved-budget',
          );
          savedExtensions = qualified;
          saved = orderContinuations(qualified)[0] ?? saved;
          // Compare only after reproducing all scoring events from the
          // original saved state under the same remaining search allowance.
          if (saved === commitment && !qualified.length) {
            // The Center J already exists in both branches. Only the Left
            // fillers may differ. Replay the non-Left scoring tail on the
            // original branch before applying the ordinary comparison.
            function paidJTail() {
              if (
                !base.metrics.visibleJPayment ||
                fresh.rootIndex !== base.metrics.visibleJPayment.root ||
                !fresh.continuationChecked ||
                fresh.resourceRepair?.waitingStage ||
                (preparation && !coversResourceGoal(fresh, preparation)) ||
                !cycleResources(commitment.path).centerCompletions ||
                !clearPayment(fresh) ||
                fresh.resources.pendingCenter.length ||
                fresh.resources.hangingS.length ||
                fresh.resources.hangingL.length
              )
                return null;
              const same = (x, y) => JSON.stringify(x) === JSON.stringify(y);
              const left = (e) => e.cells.every(([x]) => x < 4);
              if (
                !commitment.path.every((p, i) => {
                  const t = fresh.path[i];
                  if (
                    !t ||
                    holdCount(p) !== holdCount(t) ||
                    p.event.type !== t.event.type ||
                    p.event.lines ||
                    t.event.lines
                  )
                    return false;
                  return (
                    (left(p.event) && left(t.event)) ||
                    (i === 1 &&
                      same(p.event, t.event) &&
                      same(p.witness, t.witness))
                  );
                })
              )
                return null;
              const tail = fresh.path.slice(commitment.path.length);
              if (
                tail.some((p) => p.event.cells.some(([x]) => x < 4)) ||
                !tail.some(
                  (p) =>
                    p.event.type === 'T' &&
                    p.event.lines === 2 &&
                    p.event.spin === 'full',
                ) ||
                !tail.some(
                  (p) => p.event.type === 'I' && p.event.lines === 4,
                ) ||
                !publicDrawHorizon(raw, fresh.path, summary)
              )
                return null;
              return tail;
            }
            const priorI = leftIScoringTail(commitment, fresh);
            const tail = priorI ?? paidJTail();

            if (tail) {
              let reference = cloneNode(commitment);
              for (const step of tail) {
                if (
                  now() >= deadline ||
                  base.metrics.nodes + step.witness.length > limit
                ) {
                  reference = null;
                  break;
                }
                base.metrics.nodes += step.witness.length;
                const replay = R.replay(reference.state, step.witness);
                if (
                  !replay.valid ||
                  replay.events.length !== 1 ||
                  JSON.stringify(replay.events[0]) !==
                    JSON.stringify(step.event)
                ) {
                  reference = null;
                  break;
                }
                const p = {
                  state: replay.state,
                  event: replay.events[0],
                  target: replay.events[0].target,
                  witness: step.witness,
                  hold: step.witness.includes('HOLD'),
                  holdCount: holdCount(step),
                  ...policyWitnesses(reference.state),
                };
                reference = candidateNode(p, reference, reference.rootIndex);
                if (!reference) break;
              }
              if (
                reference &&
                reference.path.length === fresh.path.length &&
                certifiedCavities(reference) &&
                reference.assessment.maxHeight < 20 &&
                reference.assessment.regionalSupport &&
                coversResourceGoal(reference, commitment) &&
                now() < deadline &&
                base.metrics.nodes < limit
              ) {
                qualify([reference]);
                if (
                  reference.qualified &&
                  reference.assessment.right.entry?.status !==
                    'unresolved-budget' &&
                  now() < deadline &&
                  base.metrics.nodes < limit &&
                  certifyContinuation(reference) &&
                  now() < deadline &&
                  base.metrics.nodes < limit
                ) {
                  saved = reference;
                  base.metrics[
                    priorI ? 'leftIScoringComparison' : 'paidJScoringComparison'
                  ] = {
                    savedLocks: commitment.path.length,
                    replayedLocks: tail.length,
                    horizon: reference.path.length,
                  };
                }
              }
            }
          }
        }
        if (
          fresh &&
          coversResourceGoal(fresh, commitment) &&
          fresh.path.length === saved.path.length &&
          fresh.assessment.maxHeight < 20 &&
          fresh.assessment.regionalSupport
        ) {
          qualify([fresh, saved]);
          const settled = (n) =>
            n.qualified &&
            n.assessment.right.entry?.status !== 'unresolved-budget';
          rankingPreferred =
            fresh !== saved &&
            settled(fresh) &&
            settled(saved) &&
            orderContinuations([saved, fresh])[0] === fresh;
          replacement = rankingPreferred && timelyReplacement(fresh, saved);
        }
        // Preserve a certified concrete completion of the same saved Center goal
        // against spending that partner first and recreating the goal as a wait.
        // This is goal preservation, not unequal-horizon endpoint dominance.
        let pendingLCompletionPreserved = false;
        if (
          replacement &&
          fresh.resourceRepair?.waitingStage &&
          coversResourceGoal(fresh, commitment) &&
          commitment.resources?.pendingCenter.some((p) => p.family === 'SL') &&
          accessSafe(commitment) &&
          resourceSafe(commitment)
        ) {
          const proof = commitment.resourceRepair;
          pendingLCompletionPreserved = Boolean(
            proof?.valid === true &&
            !proof.waitingStage &&
            proof.status === 'visible-Center-and-S-repair' &&
            proof.path?.some((p) => p.event.type === 'L'),
          );
          if (pendingLCompletionPreserved) replacement = false;
        }
        // An O detour can close the same S with the very same L later
        // but spend the only visible I filling the well it just created.
        // Keep only the admitted one-lock payment, never a projected tail.
        if (
          replacement &&
          !options.disableTimelyScoring &&
          !options[resetScoringExtension] &&
          s.active.type === 'L' &&
          s.hold === 'O' &&
          s.canHold &&
          freeToComparePayments &&
          !currentLedger.dPending &&
          !stopped &&
          currentLTargets.length === 1 &&
          rootResource.pendingCenter.length === 1 &&
          admittedNode === commitment &&
          commitment.path.length === 1 &&
          currentLClosureLocks(commitment)[0] === 1 &&
          !commitment.path[0].event.lines &&
          !commitment.coveredRepairDebt.length &&
          !commitment.resources.pendingCenter.length &&
          !commitment.resourceRepair?.waitingStage &&
          !leftIJobs(s.board) &&
          !leftIJobs(commitment.state.board) &&
          raw.queue.filter((t) => t === 'I').length === 1 &&
          fresh.path[0].event.type === 'O' &&
          fresh.path[0].structuralEvidence.allocation === 'left-filler' &&
          !fresh.resources.pendingCenter.length &&
          !fresh.resourceRepair?.waitingStage &&
          !fresh.coveredRepairDebt.length &&
          fresh.path.every(
            (p) => !p.event.lines && !p.structuralEvidence.newlyCovered,
          )
        ) {
          const [payment] = currentLClosureLocks(fresh);
          const last = fresh.path.at(-1);
          const draw = publicDrawHorizon(raw, fresh.path, summary);
          if (
            payment > 1 &&
            draw &&
            draw.placed[payment - 1] === summary.instances.active.id &&
            leftWellColumn(fresh.path[0].state.board, last.event) !== null &&
            !leftIJobs(fresh.state.board)
          ) {
            pendingLCompletionPreserved = true;
            replacement = false;
            base.metrics.immediateSLPayment = {
              deferred: payment,
              leftI: draw.placed.at(-1),
            };
          }
        }
        // Only the pre-entry Reset comparison may expose a longer scoring proof
        // that literally executes the entire checked saved prefix first. This is
        // not an unequal-horizon replacement that reorders a protected goal.
        let resetExactPrefixExtension = false;
        const literalResetSaved = options[resetScoringExtension]
          ? options.commitment?.advice?.continuation
          : null;
        // Restore a pruned symmetric pose only by actually executing the original
        // saved prefix. Do not broaden the literal Reset exception to reordered
        // goals or alternate same-event witnesses.
        if (
          !replacement &&
          !pendingLCompletionPreserved &&
          options[resetScoringExtension] &&
          fresh &&
          Array.isArray(literalResetSaved) &&
          literalResetSaved.length === commitment.path.length &&
          literalResetSaved.every(
            (p, i) =>
              JSON.stringify(p.event) ===
                JSON.stringify(commitment.path[i].event) &&
              JSON.stringify(p.witness) ===
                JSON.stringify(commitment.path[i].witness),
          )
        )
          fresh = extendSaved(fresh) ?? fresh;
        if (
          !replacement &&
          !pendingLCompletionPreserved &&
          options[resetScoringExtension] &&
          fresh &&
          Array.isArray(literalResetSaved) &&
          literalResetSaved.length === commitment.path.length &&
          commitment.path.length &&
          fresh.path.length > commitment.path.length &&
          literalResetSaved.every(
            (p, i) =>
              JSON.stringify(p.event) === JSON.stringify(fresh.path[i].event) &&
              JSON.stringify(p.witness) ===
                JSON.stringify(fresh.path[i].witness),
          ) &&
          commitment.path.every(
            (p, i) =>
              JSON.stringify(p.event) === JSON.stringify(fresh.path[i].event) &&
              JSON.stringify(p.witness) ===
                JSON.stringify(fresh.path[i].witness),
          ) &&
          fresh.path
            .slice(commitment.path.length)
            .some(
              (p) =>
                p.event.type === 'T' &&
                p.event.lines === 2 &&
                p.event.spin === 'full',
            ) &&
          coversResourceGoal(fresh, commitment) &&
          fresh.cycleDebt === 0 &&
          fresh.notchValid &&
          certifiedCavities(fresh) &&
          fresh.assessment.maxHeight < 20 &&
          fresh.assessment.regionalSupport
        ) {
          qualify([fresh]);
          resetExactPrefixExtension = Boolean(
            fresh.qualified &&
            fresh.assessment.right.entry?.status !== 'unresolved-budget' &&
            accessSafe(fresh) &&
            resourceSafe(fresh) &&
            timelyReplacement(fresh, commitment),
          );
          if (resetExactPrefixExtension) {
            best = fresh;
            replacement = true;
          }
        }
        let leftIChoice;
        if (
          replacement &&
          s.hold === 'O' &&
          options.commitment?.advice?.target &&
          !options.disableTimelyScoring
        ) {
          const room = () => now() < deadline && base.metrics.nodes < limit;
          const proof =
            room() &&
            heldOChoice(
              raw,
              options,
              summary,
              commitment,
              fresh,
              saved,
              savedExtensions,
            );
          if (
            proof &&
            [commitment, saved, proof.alternative].every(
              (n) => room() && certifyContinuation(cloneNode(n)),
            ) &&
            room()
          ) {
            replacement = false;
            leftIChoice = proof.choice;
          }
        }
        // A Left S can leave two I-only columns while one of the visible Is
        // is needed for a Tetris. Pay that S before the same scoring moves.
        if (
          replacement &&
          fresh &&
          saved &&
          fresh === best &&
          s.active.type === 'S' &&
          freeHeldL() &&
          !leftIChoice &&
          !options.disableTimelyScoring &&
          paymentRoom()
        ) {
          const paid = coverCompetingWells(fresh, saved);
          if (paid) best = fresh = paid;
        }
        function coverCompetingWells(line, prior) {
          const p = line.path,
            end = p.at(-1),
            setup = p.at(-2);
          if (
            p.length < 6 ||
            p.length !== prior.path.length ||
            line.state.hold !== 'S' ||
            line.coveredRepairDebt.length ||
            line.resources.pendingCenter.length ||
            p[0].event.type !== 'L' ||
            p[0].structuralEvidence.allocation !==
              'center-partner-preparation' ||
            p[1].event.type !== 'S' ||
            p[1].structuralEvidence.allocation !== 'left-filler' ||
            leftIJobs(p[1].state.board) < 2 ||
            !leftIJobs(line.state.board) ||
            setup.event.type !== 'O' ||
            setup.structuralEvidence.allocation !== 'center-completion' ||
            end.event.type !== 'I' ||
            end.structuralEvidence.allocation !== 'left-filler'
          )
            return;
          const tail = p.slice(2, -2),
            score = cycleResources(p);
          if (
            score.tsds !== 1 ||
            score.quads !== 1 ||
            score.iFillers !== 1 ||
            tail.some(
              ({ event: e }) =>
                e.cells.some(([x]) => x < 7) &&
                !(e.type === 'T' && e.spin === 'full' && e.lines === 2),
            )
          )
            return;
          const draw = publicDrawHorizon(raw, p, summary);
          if (!draw || draw.active || draw.hold?.type !== 'S') return;
          const pair = (completedSLLayers[1] || []).filter(
            (n) =>
              clearPayment(n) &&
              n.qualified &&
              n.path[0].event.type === 'S' &&
              n.path[0].structuralEvidence.allocation ===
                'center-partner-preparation' &&
              n.path[1].event.type === 'L' &&
              n.path[1].structuralEvidence.allocation === 'center-completion' &&
              !n.resources.pendingCenter.length,
          );
          if (
            pair.length !== 1 ||
            !pair[0].continuationChecked ||
            !paymentRoom()
          )
            return;
          const observed = (base.metrics.closedSL = {
            before: base.metrics.nodes,
            open: leftIJobs(line.state.board),
          });
          const paid = transferScoringTail(pair[0], tail);
          if (
            !paid ||
            paid.state.hold !== 'S' ||
            paid.state.active?.type !== 'O' ||
            !paymentRoom() ||
            !certifyContinuation(paid) ||
            !paymentRoom()
          )
            return;

          // Keep O instead of the second S. Only a verified wait for that S
          // can survive. The last I may land at a different height but must keep its column.
          const moves = enumerate(paid.state, null, paid.notches),
            choices = [];
          if (!moves.complete || !paymentRoom()) return;
          const column = end.event.cells[0][0],
            placed = draw.placed.slice();
          [placed[0], placed[1]] = [placed[1], placed[0]];
          placed[placed.length - 2] = draw.hold.id;
          if (column >= 4 || end.event.cells.some(([x]) => x !== column))
            return;
          for (const move of moves.placements) {
            if (
              move.event.type !== 'S' ||
              move.event.lines ||
              move.event.cells.some(([x]) => x < 4 || x >= 7)
            )
              continue;
            const n = candidateNode(move, paid, paid.rootIndex);
            if (!clearPayment(n)) continue;
            const { witness } = end;
            if (
              !paymentRoom() ||
              base.metrics.nodes + witness.length >= searchLimit
            )
              return;
            base.metrics.nodes += witness.length;
            const r = R.replay(n.state, witness),
              e = r.events?.[0];
            if (
              !r.valid ||
              r.state.topOut ||
              r.events.length !== 1 ||
              e.type !== 'I' ||
              e.lines ||
              e.cells.some(([x]) => x !== column)
            )
              continue;
            const t = candidateNode(
              {
                state: r.state,
                event: e,
                target: e.target,
                witness,
                hold: !!holdCount(end),
                holdCount: holdCount(end),
                ...policyWitnesses(n.state),
              },
              n,
              n.rootIndex,
            );
            if (
              !clearPayment(t) ||
              !certifiedCavities(t) ||
              t.resources.pendingCenter.length !== 1 ||
              t.resources.pendingCenter[0].rootId !== draw.hold.id
            )
              continue;
            const h = publicDrawHorizon(raw, t.path, summary);
            if (
              !h ||
              h.hold?.type !== 'O' ||
              h.hold.id !== draw.placed.at(-2) ||
              JSON.stringify(h) !==
                JSON.stringify({ ...draw, placed, hold: h.hold }) ||
              !coversResourceGoal(t, commitment) ||
              !timelyReplacement(t, prior) ||
              !timelyReplacement(t, line)
            )
              continue;
            choices.push(t);
          }
          if (!choices.length || !paymentRoom()) return;
          const eligible = qualify(choices).filter(
            (n) =>
              n.qualified &&
              n.assessment.right.entry?.status !== 'unresolved-budget',
          );
          if (!eligible.length || !paymentRoom()) return;
          const chosen = cleanBest(eligible);
          if (
            !paymentRoom() ||
            !eligible.includes(chosen) ||
            !chosen?.pendingLSelection ||
            !chosen.resourceRepair?.waitingStage ||
            chosen.resourceRepair.rootId !== draw.hold.id
          )
            return;
          Object.assign(observed, {
            after: base.metrics.nodes,
            selected: true,
            paid: rootResource.active.id,
            waiting: draw.hold.id,
          });
          return chosen;
        }

        // An otherwise stronger new line may spend the held O on Left,
        // creating more I-only jobs than it can service. Try the saved
        // filler and J payment with the same cap, I input and scoring T.
        if (
          replacement &&
          fresh === best &&
          s.hold === 'O' &&
          s.active?.type === 'S' &&
          options.openingPhase === false &&
          !options.previous &&
          !options.constructionPrevious &&
          options.obligationContext?.state?.account?.allocationVerified &&
          options.obligationContext.state.dPending &&
          S.leftSurface.isD(s.board) &&
          !S.leftSurface.isD(commitment.path[0].state.board) &&
          !S.leftSurface.isD(fresh.path[0].state.board) &&
          !options.obligationContext.state.leftGoals.length &&
          !options.obligationContext.state.center.debt.length &&
          !initial.coveredRepair?.cells?.length &&
          rootResource.pendingCenter.length === 1 &&
          !preparation &&
          !preparationUnresolved &&
          !cleanupCommitment &&
          !stopped &&
          !leftIChoice &&
          !options.disableTimelyScoring &&
          !options[resetScoringExtension] &&
          summary.reset?.status === 'inactive' &&
          commitment.path.length === 2 &&
          commitment.path[0].event.type === 'S' &&
          commitment.path[0].structuralEvidence.allocation === 'left-filler' &&
          commitment.path[1].event.type === 'J' &&
          commitment.path[1].structuralEvidence.allocation ===
            'center-completion' &&
          !leftIJobs(s.board) &&
          !leftIJobs(commitment.state.board) &&
          fresh.path.length > 3 &&
          fresh.path[0].event.type === 'O' &&
          fresh.path[0].structuralEvidence.allocation === 'left-filler' &&
          leftIJobs(fresh.path[0].state.board) >
            raw.queue.filter((t) => t === 'I').length &&
          fresh.path[2].event.type === 'S' &&
          fresh.path[2].structuralEvidence.allocation ===
            'center-partner-preparation' &&
          fresh.path.at(-1).event.type === 'L' &&
          fresh.path.at(-1).structuralEvidence.allocation ===
            'center-completion' &&
          !fresh.coveredRepairDebt.length &&
          !fresh.resources.pendingCenter.length &&
          cycleResources(fresh.path).iFillers === 1 &&
          cycleResources(fresh.path).tsds === 1
        ) {
          const spare = () =>
            !stopped &&
            now() < searchDeadline &&
            base.metrics.nodes < searchLimit;
          const eq = (a, b) => JSON.stringify(a) === JSON.stringify(b);
          const same = (a, b) =>
            eq(a.event, b.event) && eq(a.witness, b.witness);
          const stamp = (base.metrics.savedLeftJobs = {
            before: base.metrics.nodes,
            original: leftIJobs(fresh.path[0].state.board),
          });
          function checkPaid() {
            const orig = publicDrawHorizon(raw, fresh.path, summary);
            if (!orig || !same(commitment.path[1], fresh.path[1])) return null;
            const starts = (completedSLLayers[2] || []).filter(
              (n) =>
                n.qualified &&
                n.path[2].event.type === 'L' &&
                n.path[2].structuralEvidence.allocation ===
                  'center-partner-preparation' &&
                n.resources.pendingCenter.length === 1 &&
                n.resources.pendingCenter[0].family === 'LO' &&
                commitment.path.every((p, i) => same(p, n.path[i])) &&
                n.state.hold === 'O' &&
                !n.coveredRepairDebt.length,
            );
            stamp.starts = starts.length;
            const candidates = [];
            for (let n of starts) {
              for (const ref of fresh.path.slice(3, -1)) {
                if (
                  !spare() ||
                  base.metrics.nodes + ref.witness.length > searchLimit
                )
                  return null;
                base.metrics.nodes += ref.witness.length;
                const r = R.replay(n.state, ref.witness);
                if (!r.valid || r.events.length !== 1) {
                  n = null;
                  break;
                }
                const e = r.events[0];
                const sameI =
                  e.type === 'I' &&
                  ref.event.type === 'I' &&
                  !e.lines &&
                  e.cells.every(
                    ([x]) => x < 4 && x === ref.event.cells[0][0],
                  ) &&
                  ref.event.cells.every(([x]) => x === e.cells[0][0]);
                if (!sameI && !eq(e, ref.event)) {
                  n = null;
                  break;
                }
                n = candidateNode(
                  {
                    ...ref,
                    state: r.state,
                    event: e,
                    target: e.target,
                    ...policyWitnesses(n.state),
                  },
                  n,
                  n.rootIndex,
                );
                if (
                  !n ||
                  leftIJobs(n.state.board) ||
                  n.assessment.maxHeight >= 20 ||
                  n.resources.violations.length ||
                  n.coveredRepairDebt.length
                ) {
                  n = null;
                  break;
                }
              }
              if (!n || n.state.hold !== 'O' || !spare()) continue;
              const r = enumerate(n.state);
              if (!r.complete || !spare()) return null;
              for (const p of ordinaryPlacementOutcomes(r.placements)) {
                if (
                  p.event.type !== 'O' ||
                  p.event.lines ||
                  !p.event.cells.every(([x]) => x >= 4 && x < 7)
                )
                  continue;
                const t = candidateNode(
                  { ...p, ...policyWitnesses(n.state) },
                  n,
                  n.rootIndex,
                );
                if (
                  !t ||
                  t.path.at(-1).structuralEvidence.allocation !==
                    'center-completion' ||
                  t.resources.pendingCenter.length ||
                  t.resources.violations.length ||
                  t.coveredRepairDebt.length ||
                  !t.assessment.regionalSupport ||
                  t.assessment.maxHeight >= 20 ||
                  t.path.some(
                    (p) =>
                      p.structuralEvidence.newlyCovered ||
                      leftIJobs(p.state.board),
                  )
                )
                  continue;
                const horizon = publicDrawHorizon(raw, t.path, summary);
                if (
                  !horizon ||
                  !eq(orig.drawn, horizon.drawn) ||
                  !eq(orig.hold, horizon.hold) ||
                  !eq(orig.active, horizon.active) ||
                  !eq(
                    orig.placed.slice().sort(),
                    horizon.placed.slice().sort(),
                  ) ||
                  !eq(orig.placed.slice(3, -1), horizon.placed.slice(3, -1)) ||
                  !coversResourceGoal(t, commitment) ||
                  !timelyReplacement(t, fresh) ||
                  !certifiedCavities(t)
                )
                  continue;
                candidates.push(t);
              }
            }
            stamp.complete = candidates.length;
            if (candidates.length !== 1 || !spare()) return null;
            const [t] = candidates;
            qualify([t]);
            if (
              !t.qualified ||
              t.assessment.right.entry?.status === 'unresolved-budget' ||
              !spare() ||
              !certifyContinuation(t) ||
              t.resourceRepair?.waitingStage ||
              !spare()
            )
              return null;
            return t;
          }
          const paid = checkPaid();
          stamp.after = base.metrics.nodes;
          if (paid) {
            stamp.selected = true;
            best = fresh = paid;
          }
        }

        // If a held J pays an existing Center O, use the other visible J to
        // close an interior Left floor. Require the original payment itself,
        // a complete S/L pair and a full double inside the public supply.
        if (
          !replacement &&
          !pendingLCompletionPreserved &&
          !leftIChoice &&
          !resetExactPrefixExtension &&
          !cleanupCommitment &&
          saved === commitment &&
          !stopped &&
          options.openingPhase === false &&
          !options.disableTimelyScoring &&
          options.allowHold !== false &&
          maxDepth >= 7 &&
          !options.previous &&
          !options.constructionPrevious &&
          s.active?.type === 'O' &&
          s.hold === 'J' &&
          s.canHold &&
          summary.reset?.status === 'inactive' &&
          options.obligationContext?.state?.account?.allocationVerified &&
          !options.obligationContext.state.dPending &&
          !options.obligationContext.state.leftGoals.length &&
          !options.obligationContext.state.center.debt.length &&
          !initial.coveredRepair?.cells?.length &&
          rootResource.pendingCenter.length === 1 &&
          rootResource.pendingCenter[0].family === 'OJ' &&
          saved.path.length === 2 &&
          saved.path[0].event.type === 'O' &&
          !holdCount(saved.path[0]) &&
          saved.path[0].event.cells.every(([x]) => x < 4) &&
          saved.path[1].event.type === 'J' &&
          saved.path[1].structuralEvidence.allocation === 'center-completion' &&
          !saved.path.some((p) => p.event.lines) &&
          !leftIJobs(s.board) &&
          !leftIJobs(saved.state.board) &&
          completedSLLayers[0]?.length &&
          !raw.queue.includes('I') &&
          ['J', 'L', 'S', 'T'].every((p) => raw.queue.includes(p))
        ) {
          const gap = (n, x) =>
            Math.min(
              x ? n.assessment.heights[x - 1] : Infinity,
              x < 3 ? n.assessment.heights[x + 1] : Infinity,
            ) - n.assessment.heights[x];
          const room = () =>
            base.metrics.nodes < limit && now() < deadline && !stopped;
          const safe = (n) =>
            n &&
            n.notchValid &&
            !n.cycleDebt &&
            !n.resources.violations.length &&
            !n.coveredRepairDebt.length &&
            n.assessment.maxHeight < 20 &&
            n.assessment.regionalSupport &&
            !leftIJobs(n.state.board) &&
            publicDrawHorizon(raw, n.path, summary);
          const exact = (a, b) => JSON.stringify(a) === JSON.stringify(b);
          // The saved branch keeps the cap and score even when the new
          // search found a different way to clear. Check the exact events.
          const preservesPreparation = (n) =>
            !preparation ||
            (coversResourceGoal(n, preparation) &&
              timelyReplacement(n, preparation) &&
              preparation.path.every(
                ({ event }, i) =>
                  !(event.lines || event.type === 'Z') ||
                  n.path.some((step, j) => j <= i && exact(step.event, event)),
              ));
          const alternatives = completedSLLayers[0].filter((n) => {
            const p = n.path[0];
            return (
              n.qualified &&
              p.event.type === 'O' &&
              !holdCount(p) &&
              !p.event.lines &&
              p.event.cells.every(([x]) => x < 4) &&
              !exact(p.event, saved.path[0].event) &&
              [1, 2].some((c) => gap(n, c) === 2) &&
              safe(n)
            );
          });

          // Replay the original held J from the alternate O. Merely
          // finding a J-shaped opening is insufficient.
          function payCenter(alt, step) {
            if (base.metrics.nodes + step.witness.length >= limit) return;
            const e = R.replay(alt.state, step.witness);
            base.metrics.nodes += step.witness.length;
            if (
              !room() ||
              !e.valid ||
              e.events.length !== 1 ||
              !exact(e.events[0], step.event)
            )
              return;
            const count = holdCount(step);
            const paid = candidateNode(
              {
                state: e.state,
                event: e.events[0],
                witness: step.witness,
                target: step.event.target,
                hold: !!count,
                holdCount: count,
                ...policyWitnesses(alt.state),
              },
              alt,
              alt.rootIndex,
            );
            if (
              safe(paid) &&
              !paid.resources.pendingCenter.length &&
              coversResourceGoal(paid, commitment)
            )
              return paid;
          }

          // Each remaining job has a distinct piece. The second J must
          // actually lock on the low Left cell after any cleared rows.
          function fitsJob(n, event, floor) {
            const { type, cells, lines } = event;
            if (n.path.slice(2).some((p) => p.event.type === type))
              return false;
            if (type === 'T') return event.spin === 'full' && lines === 2;
            if (lines) return false;
            if (type === 'Z') return cells.every(([x]) => x >= 7);
            if (type === 'S' || type === 'L')
              return cells.every(([x]) => x >= 4 && x < 7);
            if (type !== 'J') return false;
            const row = n.state.board.length - n.assessment.heights[floor] - 1;
            return (
              cells.every(([x]) => x < 4) &&
              cells.some(([x, y]) => x === floor && y === row)
            );
          }

          function paidRoute(n, mark) {
            const r = n.resources;
            if (
              !n.path.some((p) => p.event.lines === 2) ||
              !n.path.some((p) => p.event.type === 'S') ||
              !n.path.some((p) => p.event.type === 'L') ||
              r.pendingCenter.length ||
              r.hangingS.length ||
              r.hangingL.length ||
              r.unclassifiedS.length ||
              r.unclassifiedL.length ||
              !room()
            )
              return false;
            qualify([n]);
            const protect = preservesPreparation(n);
            mark.proofs.push({
              protect,
              prior: preparation?.path.map((p) => p.event.type).join(''),
              route: n.path.map((p) => p.event.type).join(''),
            });
            return (
              protect &&
              n.qualified &&
              coversResourceGoal(n, commitment) &&
              certifiedCavities(n) &&
              timelyReplacement(n, commitment) &&
              room() &&
              certifyContinuation(n) &&
              !n.resourceRepair?.waitingStage &&
              room()
            );
          }

          function closeWithJ(alt, floor, mark) {
            const paid = payCenter(alt, saved.path[1]);
            if (!paid) return;
            const good = [];
            let front = [paid];
            // After O and the held J there are at most five distinct jobs.
            while (front.length && front[0].path.length < 7 && room()) {
              const next = [];
              for (const n of front) {
                if (!room()) return;
                const menu = enumerate(n.state);
                if (!menu.complete) return;
                for (const p of menu.placements) {
                  if (!room()) return;
                  if (!fitsJob(n, p.event, floor)) continue;
                  const m = candidateNode(p, n, n.rootIndex);
                  if (!safe(m)) continue;
                  const { allocation } = m.path.at(-1).structuralEvidence;
                  const type = p.event.type;
                  if (
                    (type === 'S' &&
                      allocation !== 'center-partner-preparation') ||
                    (type === 'L' && allocation !== 'center-completion')
                  )
                    continue;
                  if (type !== 'J') next.push(m);
                  else if (paidRoute(m, mark)) good.push(m);
                }
              }
              mark.layers.push([next.length, good.length]);
              front = orderContinuations(next).slice(0, width);
            }
            return orderContinuations(good)[0];
          }

          if (alternatives.length === 1 && gap(saved, 3) === 2 && room()) {
            const alt = alternatives[0];
            const floor = [1, 2].find((x) => gap(alt, x) === 2);
            const mark = (base.metrics.closeLeftWithJ = {
              before: base.metrics.nodes,
              layers: [],
              proofs: [],
            });
            const chosen = closeWithJ(alt, floor, mark);
            if (chosen && room()) {
              best = fresh = chosen;
              replacement = true;
              mark.paid = chosen.path.map((p) => p.event.type).join('');
              mark.column = floor + 1;
            }
            mark.after = base.metrics.nodes;
          }
        }

        // A held O on Left can consume the level shelf the checked
        // continuation needs for L and both Ss. Preserve the original
        // scoring T, including its exact movement and lock. Only use a
        // searched Center O for which the visible J actually pays.
        if (
          options.allowHold !== false &&
          !replacement &&
          !leftIChoice &&
          !pendingLCompletionPreserved &&
          !options.disableTimelyScoring &&
          !options[resetScoringExtension] &&
          freeToComparePayments &&
          !currentLedger.dPending &&
          !currentLedger.safety.coveredCells.length &&
          !rootResource.pendingCenter.length &&
          s.active?.type === 'T' &&
          s.hold === 'O' &&
          s.canHold &&
          !leftIJobs(s.board) &&
          saved === commitment &&
          saved.path.length === 2 &&
          fresh?.continuationChecked &&
          fresh !== saved &&
          fresh.path.length === 7 &&
          raw.queue.length === 6 &&
          paymentRoom()
        ) {
          const [o, t] = saved.path,
            [score, center, pocket, ...tail] = fresh.path;
          const same = (a, b) => JSON.stringify(a) === JSON.stringify(b);
          const left = (p) => p.event.cells.every(([x]) => x < 4);
          const landing = tail[0],
            last = tail.at(-1);
          const shelf = landing && [
            ...new Set(landing.event.cells.map(([x]) => x)),
          ];
          const level = (h) => shelf.every((x) => h[x] === h[shelf[0]]);
          if (
            o.event.type === 'O' &&
            left(o) &&
            o.structuralEvidence.allocation === 'left-filler' &&
            t.event.type === 'T' &&
            t.event.lines === 2 &&
            t.event.spin === 'full' &&
            score.event.type === 'T' &&
            score.event.spin === 'full' &&
            score.event.lines === 2 &&
            center.event.type === 'O' &&
            center.structuralEvidence.allocation ===
              'center-partner-preparation' &&
            pocket.event.type === 'I' &&
            pocket.structuralEvidence.allocation === 'quad-preparation' &&
            tail.length === 4 &&
            landing.event.type === 'L' &&
            shelf.length === 3 &&
            level(readAssessment(pocket.state.board).heights) &&
            !level(saved.assessment.heights) &&
            tail.slice(1, -1).every((p) => p.event.type === 'S') &&
            tail
              .slice(0, -1)
              .every(
                (p) =>
                  left(p) && p.structuralEvidence.allocation === 'left-filler',
              ) &&
            last.event.type === 'J' &&
            last.structuralEvidence.allocation === 'center-completion' &&
            cycleResources(saved.path).leftFoundations === 0 &&
            cycleResources(saved.path).leftRepairs === 0 &&
            !fresh.resources.pendingCenter.length &&
            !fresh.resources.hangingS.length &&
            !fresh.resources.unclassifiedS.length &&
            !fresh.resources.unclassifiedL.length &&
            !fresh.resourceRepair?.waitingStage &&
            !fresh.coveredRepairDebt.length
          ) {
            const starts = (completedSLLayers[1] || []).filter(
              (n) =>
                clearPayment(n) &&
                n.qualified &&
                n.path[0].event.type === 'O' &&
                n.path[0].structuralEvidence.allocation ===
                  'center-partner-preparation' &&
                n.resources.pendingCenter.length === 1 &&
                same(n.path[1].event, t.event) &&
                same(n.path[1].witness, t.witness) &&
                sameObservedResult(n.state, center.state),
            );
            if (starts.length === 1 && paymentRoom()) {
              const line = transferScoringTail(starts[0], fresh.path.slice(2));
              const draw = line && publicDrawHorizon(raw, line.path, summary);
              const prior = publicDrawHorizon(raw, saved.path, summary);
              if (
                draw &&
                prior &&
                same(prior.placed, draw.placed.slice(0, 2)) &&
                sameObservedResult(line.state, fresh.state) &&
                cycleResources(line.path).centerCompletions === 1 &&
                line.path.every(
                  (p) =>
                    !p.structuralEvidence.newlyCovered &&
                    !leftIJobs(p.state.board),
                ) &&
                !line.resources.hangingS.length &&
                !line.resources.hangingL.some((p) => p.id !== null) &&
                !line.resources.unclassifiedS.length &&
                !line.resources.unclassifiedL.length &&
                !line.resources.violations.length &&
                !line.resources.pendingCenter.length &&
                coversResourceGoal(line, commitment) &&
                paymentRoom() &&
                certifyContinuation(line) &&
                !line.resourceRepair?.waitingStage &&
                timelyReplacement(line, commitment) &&
                paymentRoom()
              ) {
                best = fresh = line;
                replacement = true;
                base.metrics.retainedCenterO = {
                  o: draw.placed[0],
                  j: draw.placed.at(-1),
                };
              }
            }
          }
        }

        // Only compare public payments while ordinary plan replacement
        // owns this decision. Check node identity again after any exchange.
        const canCompareServices = () =>
          freeToComparePayments &&
          !currentLedger.dPending &&
          !leftIChoice &&
          !pendingLCompletionPreserved &&
          s.canHold &&
          !options.disableTimelyScoring &&
          !options[resetScoringExtension] &&
          fresh &&
          best === fresh;
        // Both plans pay the same Center pair and hold back the same I.
        // Prefer a carried J which leaves a level shelf now and two low
        // outside files on the paid horizon, without delaying the T.
        let retainedEdges = false;
        if (
          canCompareServices() &&
          replacement &&
          rankingPreferred &&
          saved !== commitment &&
          !rootResource.pendingCenter.length &&
          s.active?.type === 'J' &&
          s.hold === 'O' &&
          !leftIJobs(s.board) &&
          raw.queue.filter((t) => t === 'I').length === 1 &&
          fresh?.state.hold === 'I' &&
          saved.state.hold === 'I' &&
          fresh.path.length === saved.path.length &&
          commitment.path.length + 1 === saved.path.length &&
          paymentRoom()
        ) {
          const complete = (n) =>
            clearPayment(n) &&
            certifiedCavities(n) &&
            n.qualified &&
            n.assessment.right.entry?.status !== 'unresolved-budget' &&
            n.path[0].event.type === 'J' &&
            !holdCount(n.path[0]) &&
            n.path[0].event.cells.every(([x]) => x < 4) &&
            !n.path[0].structuralEvidence.newlyCovered &&
            !n.resourceRepair?.waitingStage &&
            [
              'hangingS',
              'hangingL',
              'unclassifiedS',
              'unclassifiedL',
              'pendingCenter',
            ].every((k) => !n.resources[k].length);
          const plan = (n) => {
            if (!complete(n)) return null;
            const b = publicDrawHorizon(raw, n.path, summary);
            if (!b || b.hold?.type !== 'I' || b.active || b.queue.length)
              return null;
            const paid = [],
              score = [],
              ids = [];
            for (const [k, p] of n.path.entries()) {
              const kind = p.structuralEvidence.allocation;
              if (
                (kind === 'center-partner-preparation' &&
                  p.event.type === 'S') ||
                (kind === 'center-completion' && p.event.type === 'L')
              ) {
                if (p.event.lines) return null;
                paid.push([
                  b.placed[k],
                  p.event,
                  p.event.type === 'S'
                    ? p.witness.filter((x) => x !== 'HOLD')
                    : [k, p.witness],
                ]);
              } else if (
                p.event.spin === 'full' &&
                p.event.lines === 2 &&
                p.event.type === 'T'
              ) {
                score.push([k, b.placed[k], p.event, p.witness]);
              } else if (p.event.lines || !p.event.cells.every(([x]) => x < 4))
                return null;
              ids.push(b.placed[k]);
            }
            return paid.length === 2 &&
              paid[0][1].type === 'S' &&
              paid[1][1].type === 'L' &&
              score.length === 1
              ? JSON.stringify([
                  b.hold.id,
                  ids.sort((a, b) => a - b),
                  score,
                  paid,
                ])
              : null;
          };
          const early = (n) =>
            assess(n.path[0].state.board).heights.slice(0, 4);
          const tight = (h) => Math.max(...h) - Math.min(...h);
          const a = plan(saved),
            b = plan(fresh),
            u = saved.assessment.heights.slice(0, 4),
            v = fresh.assessment.heights.slice(0, 4),
            low = Math.min(...u);
          if (
            a &&
            a === b &&
            saved.assessment.maxHeight <= fresh.assessment.maxHeight &&
            tight(early(saved)) <= 1 &&
            tight(early(fresh)) > 1 &&
            tight(u) === 1 &&
            tight(v) === 1 &&
            u[0] === low &&
            u[3] === low &&
            Math.min(...v) === low &&
            (v[0] > low || v[3] > low) &&
            paymentRoom() &&
            certifyContinuation(cloneNode(saved)) &&
            paymentRoom()
          ) {
            replacement = false;
            retainedEdges = true;
          }
        }
        // A new I-only Left well after using the sole shown I is a
        // concrete liability. Check one already searched alternative
        // with the carried O and S and an outside I, then charge and
        // replay the exact double, cap, payment and second double.
        if (
          canCompareServices() &&
          replacement &&
          s.active?.type === 'O' &&
          s.hold &&
          s.hold !== 'I' &&
          !rootResource.pendingCenter.length &&
          !leftIJobs(s.board) &&
          raw.queue.filter((x) => x === 'I').length === 1 &&
          commitment.path.length >= 2 &&
          fresh?.path.length === 7 &&
          saved.path.length === fresh.path.length &&
          paymentRoom()
        ) {
          const match = (a, b) => JSON.stringify(a) === JSON.stringify(b);
          const [o, pair, stick, t, cap, partner, nextT] = fresh.path;
          const double = (p) =>
            p.event.type === 'T' &&
            p.event.spin === 'full' &&
            p.event.lines === 2;
          const fill = (p) =>
            !p.event.lines && p.event.cells.every(([x]) => x < 4);
          const goal = publicDrawHorizon(raw, fresh.path, summary);
          if (
            goal &&
            goal.hold?.type !== 'I' &&
            o.event.type === 'O' &&
            fill(o) &&
            pair.event.type === 'S' &&
            pair.structuralEvidence.allocation ===
              'center-partner-preparation' &&
            stick.event.type === 'I' &&
            fill(stick) &&
            leftIJobs(stick.state.board) &&
            leftIJobs(fresh.state.board) &&
            double(t) &&
            double(nextT) &&
            cap.structuralEvidence.allocation === 'right-cap-preparation' &&
            partner.event.type === 'L' &&
            partner.structuralEvidence.allocation === 'center-completion' &&
            !fresh.resources.pendingCenter.length &&
            !fresh.resourceRepair?.waitingStage
          ) {
            const roots = (completedSLLayers[2] || []).filter(
              (n) =>
                n.qualified &&
                clearPayment(n) &&
                certifiedCavities(n) &&
                n.path
                  .slice(0, 2)
                  .every(
                    (p, i) =>
                      match(p.event, commitment.path[i].event) &&
                      match(p.witness, commitment.path[i].witness),
                  ) &&
                n.path[0].event.type === 'O' &&
                fill(n.path[0]) &&
                !match(n.path[0].event, o.event) &&
                match(n.path[1].event, pair.event) &&
                n.path[2].event.type === 'I' &&
                fill(n.path[2]) &&
                [0, 3].some((c) =>
                  n.path[2].event.cells.every(([x]) => x === c),
                ) &&
                n.path.every(
                  (p) =>
                    !p.structuralEvidence.newlyCovered &&
                    !leftIJobs(p.state.board),
                ),
            );
            if (roots.length === 1 && paymentRoom()) {
              const line = transferScoringTail(roots[0], fresh.path.slice(3));
              const view = line && publicDrawHorizon(raw, line.path, summary);
              if (
                view &&
                match(view, goal) &&
                cycleResources(line.path).centerCompletions === 1 &&
                !line.resources.hangingS.length &&
                !line.resources.hangingL.length &&
                !line.resources.unclassifiedS.length &&
                !line.resources.unclassifiedL.length &&
                line.path.every(
                  (p) =>
                    !p.structuralEvidence.newlyCovered &&
                    !leftIJobs(p.state.board),
                ) &&
                coversResourceGoal(line, commitment) &&
                paymentRoom() &&
                certifyContinuation(line) &&
                !line.resourceRepair?.waitingStage &&
                timelyReplacement(line, commitment) &&
                paymentRoom()
              ) {
                best = fresh = line;
                base.metrics.paidOutsideI = {
                  o: view.placed[0],
                  i: view.placed[2],
                };
              }
            }
          }
        }

        // A replacement can spend a filler before repairing the open J.
        // Keep the checked immediate payment when it reaches the same double
        // and contour with the S still usable, instead of spending both squares
        // on Left. Do not adopt a speculative extension of the saved plan.
        let keptCenterRepair = false;
        if (
          replacement &&
          rankingPreferred &&
          fresh === best &&
          saved !== commitment &&
          admittedNode === commitment &&
          !leftIChoice &&
          !pendingLCompletionPreserved &&
          !options.disableTimelyScoring &&
          !options[resetScoringExtension] &&
          options.openingPhase === false &&
          summary.reset?.status === 'inactive' &&
          !options.previous &&
          !options.constructionPrevious &&
          !cleanupCommitment &&
          !preparation &&
          !preparationUnresolved &&
          !currentLedger?.dPending &&
          currentLedger?.account?.allocationVerified &&
          !currentLedger.leftGoals.length &&
          !currentLedger.center.debt.length &&
          rootResource.pendingCenter.length === 1 &&
          rootResource.pendingCenter[0].family === 'ZJ' &&
          s.active?.type === 'L' &&
          s.hold === 'Z' &&
          s.canHold &&
          !leftIJobs(s.board) &&
          clearPayment(commitment) &&
          clearPayment(fresh) &&
          certifiedCavities(commitment) &&
          commitment.qualified &&
          commitment.state.hold === 'S' &&
          paymentRoom()
        ) {
          const equal = (a, b) => JSON.stringify(a) === JSON.stringify(b);
          const carried = commitment.path,
            next = fresh.path,
            score = carried.at(-1);
          const k = carried.length - 1,
            old = publicDrawHorizon(raw, carried, summary),
            alt = publicDrawHorizon(raw, next, summary);
          if (
            old &&
            alt &&
            next.length > k &&
            old.hold?.type === 'S' &&
            carried[0].structuralEvidence.allocation === 'center-completion' &&
            next[0].structuralEvidence.allocation === 'left-filler' &&
            old.placed[0] === alt.placed[1] &&
            equal(carried[0].event, next[1].event) &&
            equal(carried[0].witness, next[1].witness) &&
            score.event.spin === 'full' &&
            score.event.type === 'T' &&
            score.event.lines === 2 &&
            old.placed[k] === alt.placed[k] &&
            equal(score.event, next[k].event) &&
            equal(score.witness, next[k].witness) &&
            !next.slice(k + 1).some((p) => p.event.lines) &&
            equal(
              assess(score.state.board).heights,
              assess(next[k].state.board).heights,
            ) &&
            next
              .slice(k + 1)
              .filter(
                (p) =>
                  p.event.type === 'O' &&
                  p.structuralEvidence.allocation === 'left-filler',
              ).length >= 2 &&
            carried.every(
              (p) =>
                !p.structuralEvidence.newlyCovered && !leftIJobs(p.state.board),
            ) &&
            !commitment.resources.pendingCenter.length
          ) {
            const keep = cloneNode(commitment);
            if (
              certifyContinuation(keep) &&
              paymentRoom() &&
              keep.resourceRepair?.status === 'visible-left-S-repair' &&
              keep.resourceRepair.path?.[0]?.event.type === 'S' &&
              keep.resourceRepair.path[0].event.cells.every(([x]) => x < 4)
            ) {
              replacement = false;
              keptCenterRepair = true;
            }
          }
        }
        // When an S filler would create a new I-only floor, use the first J
        // on Left only if the other visible J pays the very same Center O.
        // Match the scored T, the cap, and the translated payment after clears.
        if (
          canCompareServices() &&
          !replacement &&
          !keptCenterRepair &&
          paymentRoom() &&
          admittedNode === commitment &&
          saved === commitment &&
          rootResource.pendingCenter.length === 1 &&
          rootResource.pendingCenter[0].family === 'OJ' &&
          !leftIJobs(s.board) &&
          leftIJobs(saved.state.board) &&
          s.active?.type === 'Z' &&
          s.hold === 'T' &&
          fresh?.continuationChecked &&
          fresh.qualified &&
          clearPayment(fresh) &&
          certifiedCavities(fresh) &&
          coversResourceGoal(fresh, commitment) &&
          saved.path.every(
            (p, i) =>
              fresh.path[i] &&
              assess(fresh.path[i].state.board).maxHeight <=
                assess(p.state.board).maxHeight,
          ) &&
          Math.max(...fresh.path.map((p) => assess(p.state.board).maxHeight)) <=
            Math.max(
              ...saved.path.map((p) => assess(p.state.board).maxHeight),
            ) &&
          !fresh.resourceRepair?.waitingStage &&
          !fresh.path.some(
            (p) =>
              p.structuralEvidence.newlyCovered || leftIJobs(p.state.board),
          ) &&
          [
            'pendingCenter',
            'hangingL',
            'hangingS',
            'unclassifiedL',
            'unclassifiedS',
          ].every((k) => !fresh.resources[k].length)
        ) {
          const old = publicDrawHorizon(raw, saved.path, summary),
            next = publicDrawHorizon(raw, fresh.path, summary);
          const same = (p, q) =>
            JSON.stringify([p.event, p.witness]) ===
            JSON.stringify([q.event, q.witness]);
          const payment = (p) =>
            p.event.type === 'J' &&
            p.structuralEvidence.allocation === 'center-completion';
          const filler = (p) =>
            p.structuralEvidence.allocation === 'left-filler' && !p.event.lines;
          const [cap, slab, due, score] = saved.path,
            paid = fresh.path.findIndex(payment),
            shift = fresh.path[1]?.event.clearedRows;
          if (
            old &&
            next &&
            saved.path.length === 4 &&
            paid > 2 &&
            shift?.length === 2 &&
            cap.structuralEvidence.allocation === 'right-cap-preparation' &&
            same(cap, fresh.path[0]) &&
            same(score, fresh.path[1]) &&
            old.placed[3] === next.placed[1] &&
            score.event.type === 'T' &&
            score.event.spin === 'full' &&
            slab.event.type === 'S' &&
            filler(slab) &&
            leftIJobs(slab.state.board) &&
            payment(due) &&
            next.placed[paid] !== old.placed[2] &&
            fresh.path.some(
              (p, i) => filler(p) && next.placed[i] === old.placed[2],
            ) &&
            fresh.path.some(
              (p, i) => filler(p) && next.placed[i] === old.placed[1],
            ) &&
            fresh.path.some(
              (p) =>
                p.event.type === 'I' &&
                p.structuralEvidence.allocation === 'quad-preparation',
            ) &&
            centerCellsKey(
              due.event.cells.map(([x, y]) => [
                x,
                y + shift.filter((row) => row > y).length,
              ]),
            ) === centerCellsKey(fresh.path[paid].event.cells) &&
            timelyReplacement(fresh, commitment) &&
            paymentRoom()
          ) {
            replacement = true;
            base.metrics.verifiedJExchange = {
              filler: old.placed[2],
              payment: next.placed[paid],
            };
          }
        }
        // When two Js can do the same Center job, keep both edges low
        // without spending the only visible I on unreserved Left filler.
        if (
          canCompareServices() &&
          !replacement &&
          saved === commitment &&
          admittedNode === commitment &&
          !rootResource.pendingCenter.length &&
          s.active?.type === 'J' &&
          s.hold === 'O' &&
          !leftIJobs(s.board) &&
          raw.queue.filter((t) => t === 'I').length === 1 &&
          saved.path.length === 5 &&
          fresh?.path.length === 4 &&
          fresh.continuationChecked &&
          fresh.qualified &&
          !fresh.resourceRepair?.waitingStage &&
          !fresh.resources.pendingCenter.length &&
          clearPayment(fresh) &&
          clearPayment(saved) &&
          certifiedCavities(fresh) &&
          certifiedCavities(saved) &&
          coversResourceGoal(fresh, commitment) &&
          paymentRoom()
        ) {
          const x = saved.path,
            y = fresh.path,
            old = publicDrawHorizon(raw, x, summary),
            next = publicDrawHorizon(raw, y, summary);
          const eq = (a, b) => JSON.stringify(a) === JSON.stringify(b);
          const fill = (p) => p.structuralEvidence.allocation === 'left-filler';
          const shelf = (p) => assess(p.state.board).heights.slice(0, 4);
          const gap = (h) => Math.max(...h) - Math.min(...h);
          const last = shelf(y[3]);
          if (
            old &&
            next &&
            eq(
              [old.placed[1], old.placed[2], old.placed[0], old.placed[3]],
              next.placed,
            ) &&
            next.active?.id === old.placed[4] &&
            old.hold?.id === next.hold?.id &&
            x[4].event.type === 'I' &&
            [x[0], x[3], x[4], y[1], y[3]].every(fill) &&
            y[3].event.type === 'O' &&
            y[0].structuralEvidence.allocation ===
              'center-partner-preparation' &&
            y[2].structuralEvidence.allocation === 'center-completion' &&
            eq(y[0].event, x[1].event) &&
            eq(y[2].event, x[2].event) &&
            y.every(
              (p) =>
                !p.event.lines &&
                !p.structuralEvidence.newlyCovered &&
                !leftIJobs(p.state.board),
            ) &&
            !x.some((p) => p.event.lines) &&
            gap(last) <= 1 &&
            last[0] === Math.min(...last) &&
            last[3] === last[0] &&
            gap(shelf(y[1])) < gap(shelf(x[1])) &&
            gap(last) < gap(shelf(x[4])) &&
            assess(fresh.state.board).maxHeight <
              assess(saved.state.board).maxHeight &&
            timelyReplacement(fresh, commitment) &&
            paymentRoom()
          ) {
            // Use the active J on Left *before* starting the O. Otherwise
            // the filler diverts a Center partner. Reuse the searched prefix
            // and require the original identities through the payment.
            const roots = (completedSLLayers[1] || []).filter(
              (n) =>
                eq(n.path[0].event, y[1].event) &&
                eq(n.path[1].event, x[1].event) &&
                eq(n.path[1].witness, x[1].witness) &&
                !holdCount(n.path[0]),
            );
            if (roots.length === 1 && paymentRoom()) {
              const line = transferScoringTail(roots[0], y.slice(2));
              const actual = line && publicDrawHorizon(raw, line.path, summary);
              if (
                actual &&
                eq(actual.placed, old.placed.slice(0, -1)) &&
                eq(actual.hold, next.hold) &&
                eq(actual.active, next.active) &&
                eq(actual.queue, next.queue) &&
                eq(line.state.board, fresh.state.board) &&
                line.path[2].structuralEvidence.allocation ===
                  'center-completion' &&
                line.path.every(
                  (p) =>
                    !p.structuralEvidence.newlyCovered &&
                    !leftIJobs(p.state.board),
                ) &&
                clearPayment(line) &&
                !line.resources.hangingS.length &&
                !line.resources.hangingL.length &&
                coversResourceGoal(line, commitment) &&
                paymentRoom() &&
                certifyContinuation(line) &&
                !line.resourceRepair?.waitingStage &&
                timelyReplacement(line, commitment) &&
                paymentRoom()
              ) {
                best = fresh = line;
                replacement = true;
                base.metrics.preservedOutside = {
                  stick: actual.active.id,
                  pair: [actual.placed[1], actual.placed[2]],
                };
              }
            }
          }
        }
        // An O assigned to Left may already be the partner of the live L.
        // If a separately checked scoring line can serve Left with the second
        // O, exchange the landings without changing the draws or the T.
        if (
          canCompareServices() &&
          !replacement &&
          !keptCenterRepair &&
          saved === commitment &&
          admittedNode === commitment &&
          s.hold === 'O' &&
          s.active?.type !== 'O' &&
          raw.queue.filter((t) => t === 'O').length === 1 &&
          rootResource.pendingCenter.length === 1 &&
          rootResource.pendingCenter[0].family === 'LO' &&
          fresh?.qualified &&
          fresh.continuationChecked &&
          !fresh.resourceRepair?.waitingStage &&
          !fresh.resources.pendingCenter.length &&
          !leftIJobs(s.board) &&
          clearPayment(fresh) &&
          certifiedCavities(fresh) &&
          paymentRoom()
        ) {
          const left = (p) =>
            p.event.type === 'O' &&
            p.structuralEvidence.allocation === 'left-filler';
          const pays = (p) =>
            p.event.type === 'O' &&
            p.structuralEvidence.allocation === 'center-completion';
          const path = fresh.path,
            first = path.findIndex(left),
            last = path.findIndex(pays);
          if (
            first > 0 &&
            first < last &&
            saved.path.findIndex(left) >= 0 &&
            saved.path.findIndex(left) < saved.path.findIndex(pays) &&
            path
              .slice(last + 1)
              .some(
                (p) =>
                  p.event.type === 'T' &&
                  p.event.lines === 2 &&
                  p.event.spin === 'full',
              ) &&
            !path.slice(first, last + 1).some((p) => p.event.lines)
          ) {
            const same = (x, y) => JSON.stringify(x) === JSON.stringify(y);
            const roots = (completedSLLayers[first - 1] || []).filter((n) =>
              n.path.every(
                (p, i) =>
                  same(p.event, path[i].event) &&
                  same(p.witness, path[i].witness),
              ),
            );
            const view = publicDrawHorizon(raw, path, summary);
            if (
              roots.length === 1 &&
              view &&
              view.placed[first] === summary.instances.hold.id &&
              view.placed[last] !== view.placed[first] &&
              paymentRoom()
            ) {
              const tail = path.map((p, i) => {
                if (i !== first && i !== last) return p;
                const alt = path[i === first ? last : first];
                return {
                  event: alt.event,
                  witness: [
                    ...p.witness.filter((t) => t === 'HOLD'),
                    ...alt.witness.filter((t) => t !== 'HOLD'),
                  ],
                };
              });
              const alt = transferScoringTail(roots[0], tail.slice(first));
              if (
                alt &&
                same(publicDrawHorizon(raw, alt.path, summary), view) &&
                same(alt.state.board, fresh.state.board) &&
                pays(alt.path[first]) &&
                left(alt.path[last]) &&
                path
                  .slice(0, first)
                  .every(
                    (p) =>
                      p.structuralEvidence.allocation &&
                      !p.structuralEvidence.allocation.startsWith('center-'),
                  ) &&
                path
                  .slice(first + 1, last)
                  .every(
                    (p) =>
                      p.structuralEvidence.allocation &&
                      !p.structuralEvidence.allocation.startsWith('center-'),
                  ) &&
                alt.path.every(
                  (p) =>
                    !p.structuralEvidence.newlyCovered &&
                    !leftIJobs(p.state.board),
                ) &&
                clearPayment(alt) &&
                !alt.resources.hangingS.length &&
                !alt.resources.hangingL.length &&
                coversResourceGoal(alt, commitment) &&
                paymentRoom() &&
                certifyContinuation(alt) &&
                !alt.resourceRepair?.waitingStage &&
                timelyReplacement(alt, commitment) &&
                paymentRoom()
              ) {
                best = fresh = alt;
                replacement = true;
                base.metrics.paidFirstO = {
                  paid: view.placed[first],
                  left: view.placed[last],
                };
              }
            }
          }
        }
        // A new wait for L is not a resolved improvement on two already
        // allocated O placements. Check the actual shorter commitment alone.
        if (
          canCompareServices() &&
          replacement &&
          rankingPreferred &&
          saved !== commitment &&
          !rootResource.pendingCenter.length &&
          admittedNode === commitment &&
          s.hold === 'O' &&
          raw.queue.filter((t) => t === 'O').length === 1 &&
          fresh.resourceRepair?.waitingStage &&
          fresh.resourceRepair.publicDrawsExhausted &&
          !leftIJobs(s.board) &&
          clearPayment(commitment) &&
          !commitment.resources.pendingCenter.length &&
          certifiedCavities(commitment) &&
          paymentRoom()
        ) {
          const p = commitment.path,
            q = fresh.path;
          const old = publicDrawHorizon(raw, p, summary),
            next = publicDrawHorizon(raw, q, summary);
          const k = q.findIndex(
            (t) =>
              t.event.type === 'O' &&
              t.structuralEvidence.allocation === 'center-partner-preparation',
          );
          const match = (x, y) =>
            JSON.stringify(x.event) === JSON.stringify(y.event);
          if (
            old &&
            next &&
            p.length === 3 &&
            k > 0 &&
            k + 1 < q.length &&
            old.placed[0] === summary.instances.hold.id &&
            next.placed[0] === old.placed[0] &&
            next.placed[k] === old.placed[2] &&
            next.placed[k + 1] === old.placed[1] &&
            p[1].structuralEvidence.allocation === 'center-completion' &&
            p[2].structuralEvidence.allocation === 'left-filler' &&
            match(p[2], q[0]) &&
            match(p[0], q[k]) &&
            match(p[1], q[k + 1]) &&
            p.every(
              (t) =>
                !t.event.lines &&
                !t.structuralEvidence.newlyCovered &&
                !leftIJobs(t.state.board),
            ) &&
            !q.slice(0, k + 2).some((t) => t.event.lines)
          ) {
            const keep = cloneNode(commitment);
            qualify([keep]);
            if (
              keep.qualified &&
              keep.assessment.right.entry?.status !== 'unresolved-budget' &&
              paymentRoom() &&
              certifyContinuation(keep) &&
              !keep.resourceRepair?.waitingStage &&
              paymentRoom()
            ) {
              replacement = false;
              keptCenterRepair = true;
              base.metrics.retainedPaymentPair = old.placed;
            }
          }
        }
        // If the same I fills the temporary Left well and both plans pay the
        // same Center O with J, don't swap a settled S-tier shelf for D on
        // the target-key tiebreak. Retain only the original admitted suffix.
        if (
          replacement &&
          rankingPreferred &&
          canCompareServices() &&
          comparePair('O', 'L') &&
          !rootResource.pendingCenter.length &&
          admittedNode === commitment &&
          fresh.continuationChecked &&
          !leftIJobs(s.board) &&
          saved.path.length === fresh.path.length &&
          commitment.path.length + 1 === saved.path.length &&
          matchesSaved(saved) &&
          compareConstruction({ ...fresh, key: saved.key }, saved) === 0 &&
          S.leftSurface.classify(saved.assessment.heights.slice(0, 4))?.tier ===
            'S' &&
          S.leftSurface.isD(fresh.state.board) &&
          saved.assessment.maxHeight <= fresh.assessment.maxHeight
        ) {
          const plan = (n) => {
            const publicRoute = publicDrawHorizon(raw, n.path, summary);
            if (
              !publicRoute ||
              n.resourceRepair?.waitingStage ||
              n.resources.pendingCenter.length ||
              n.resources.hangingS.length ||
              n.resources.hangingL.length ||
              n.resources.violations.length ||
              n.path[0].event.type !== 'L' ||
              n.path[1].event.type !== 'I' ||
              n.path.at(-1).structuralEvidence.allocation !==
                'right-cap-preparation' ||
              n.path.at(-2).event.type !== 'J' ||
              n.path.at(-2).structuralEvidence.allocation !==
                'center-completion' ||
              n.path.slice(2, -2).filter((p) => p.event.type === 'S').length !==
                1 ||
              n.path
                .slice(2, -2)
                .filter(
                  (p) =>
                    p.event.type === 'O' &&
                    p.structuralEvidence.allocation ===
                      'center-partner-preparation',
                ).length !== 1 ||
              n.path
                .slice(2, -2)
                .some((p) => !['O', 'S'].includes(p.event.type)) ||
              !n.notchValid ||
              n.cycleDebt ||
              !certifiedCavities(n) ||
              n.coveredRepairDebt.length ||
              !n.path.every(
                (p, i) =>
                  !p.event.lines &&
                  !p.structuralEvidence.newlyCovered &&
                  leftIJobs(p.state.board) === (i === 0 ? 1 : 0) &&
                  (!['L', 'I', 'S'].includes(p.event.type) ||
                    p.structuralEvidence.allocation === 'left-filler'),
              )
            )
              return;
            return JSON.stringify([
              publicRoute.placed,
              publicRoute.hold,
              n.path.map(holdCount),
              n.path
                .filter((p) => !['L', 'S'].includes(p.event.type))
                .map((p) => [p.event, p.witness]),
            ]);
          };
          const carried = plan(saved);
          if (carried && carried === plan(fresh)) {
            replacement = false;
            base.metrics.paidBeforeTower = true;
          }
        }
        comparisonSaved = saved;
        base.metrics.commitmentComparison = {
          slAllocation: {
            enabled: commitment.ordinarySAllocationEnabled === true,
            savedPaid: commitment.slAllocation?.paid.length ?? 0,
            freshPaid: fresh?.slAllocation?.paid.length ?? 0,
            retentionBlocked: Boolean(
              commitment.ordinarySAllocationEnabled &&
              fresh &&
              resourceGoalPrefix(fresh.path, commitment.path) !== null &&
              (fresh.slAllocation?.paid.length ?? 0) <
                (commitment.slAllocation?.paid.length ?? 0),
            ),
          },
          scoringTiming:
            !options.disableTimelyScoring && fresh
              ? timingDescription(fresh, saved)
              : null,
          freshGoalLocks: fresh
            ? resourceGoalPrefix(fresh.path, commitment.path)
            : null,
          savedGoalLocks: resourceGoalPrefix(commitment.path, commitment.path),
          freshHorizon: fresh?.path.length ?? null,
          savedHorizon: saved.path.length,
          replacement,
          rankingPreferred,
          pendingLCompletionPreserved,
          resetExactPrefixExtension,
          ...(leftIChoice ? { leftIChoice } : {}),
          ...(retainedEdges ? { retainedEdges } : {}),
          ...(keptCenterRepair ? { keptCenterRepair } : {}),
          delayPrevented: Boolean(
            !leftIChoice &&
            !retainedEdges &&
            !keptCenterRepair &&
            !options.disableTimelyScoring &&
            rankingPreferred &&
            !replacement &&
            !pendingLCompletionPreserved,
          ),
          freshSettled: Boolean(
            fresh?.qualified &&
            fresh.assessment.right.entry?.status !== 'unresolved-budget',
          ),
          savedSettled: Boolean(
            saved?.qualified &&
            saved.assessment.right.entry?.status !== 'unresolved-budget',
          ),
        };
        if (!replacement) best = commitment;
        // With no I visible, avoid turning two saved Left fillers into a well.
        // Use the held S only if L pays for it immediately and the same
        // scoring T still executes on the same lock with the same inputs.
        if (
          s.active?.type === 'L' &&
          s.hold === 'S' &&
          s.canHold &&
          !raw.queue.includes('I') &&
          options.openingPhase === false &&
          !options.previous &&
          !options.constructionPrevious &&
          options.obligationContext?.state?.account?.allocationVerified &&
          !options.obligationContext.state.dPending &&
          !options.obligationContext.state.leftGoals.length &&
          !options.obligationContext.state.center.debt.length &&
          !initial.coveredRepair?.cells?.length &&
          !rootResource.pendingCenter.length &&
          !preparation &&
          !preparationUnresolved &&
          !cleanupCommitment &&
          !stopped &&
          !leftIChoice &&
          !options.disableTimelyScoring &&
          !options[resetScoringExtension] &&
          summary.reset?.status === 'inactive' &&
          !replacement &&
          !pendingLCompletionPreserved &&
          best === commitment &&
          commitment.ordinarySAllocationEnabled &&
          best.path.length === 3 &&
          best.path[0].event.type === 'L' &&
          best.path[1].event.type === 'S' &&
          best.path
            .slice(0, 2)
            .every(
              (p) =>
                p.structuralEvidence.allocation === 'left-filler' &&
                !p.structuralEvidence.newlyCovered,
            ) &&
          best.path[2].event.type === 'T' &&
          best.path[2].event.lines === 2 &&
          best.path[2].event.spin === 'full' &&
          !leftIJobs(s.board) &&
          leftIJobs(best.state.board) &&
          !best.resources.pendingCenter.length &&
          !best.coveredRepairDebt.length
        ) {
          const room = () =>
            !stopped &&
            now() < searchDeadline &&
            base.metrics.nodes < searchLimit;
          const eq = (x, y) => JSON.stringify(x) === JSON.stringify(y);
          const stamp = (base.metrics.spareSL = {
            protected: best.path.length,
            reference: saved.path.length,
            before: base.metrics.nodes,
            needed: leftIJobs(best.state.board),
          });
          function repay() {
            const origin = publicDrawHorizon(raw, best.path, summary);
            if (!origin) return null;
            const starts = (completedSLLayers[0] || []).filter(
              (n) =>
                n.qualified &&
                n.path[0].event.type === 'S' &&
                n.path[0].structuralEvidence.allocation ===
                  'center-partner-preparation' &&
                n.resources.pendingCenter.length === 1 &&
                n.resources.pendingCenter[0].family === 'SL' &&
                n.state.hold === 'L' &&
                !n.coveredRepairDebt.length,
            );
            stamp.starts = starts.length;
            const final = best.path[2],
              out = [];
            for (const start of starts) {
              if (!room()) return null;
              const r = enumerate(start.state);
              if (!r.complete || !room()) return null;
              for (const p of ordinaryPlacementOutcomes(r.placements)) {
                if (
                  p.event.type !== 'L' ||
                  p.event.lines ||
                  !p.event.cells.every(([x]) => x >= 4 && x < 7)
                )
                  continue;
                const n = candidateNode(
                  { ...p, ...policyWitnesses(start.state) },
                  start,
                  start.rootIndex,
                );
                if (
                  !n ||
                  n.path[1].structuralEvidence.allocation !==
                    'center-completion' ||
                  n.resources.pendingCenter.length ||
                  n.resources.violations.length ||
                  n.coveredRepairDebt.length ||
                  n.assessment.maxHeight >= 20
                )
                  continue;
                if (
                  !room() ||
                  base.metrics.nodes + final.witness.length > searchLimit
                )
                  return null;
                base.metrics.nodes += final.witness.length;
                const z = R.replay(n.state, final.witness);
                if (
                  !z.valid ||
                  z.events.length !== 1 ||
                  !eq(z.events[0], final.event)
                )
                  continue;
                const t = candidateNode(
                  { ...final, state: z.state, ...policyWitnesses(n.state) },
                  n,
                  n.rootIndex,
                );
                if (
                  !t ||
                  t.resources.violations.length ||
                  t.resources.pendingCenter.length ||
                  t.coveredRepairDebt.length ||
                  !t.assessment.regionalSupport ||
                  t.assessment.maxHeight >= 20 ||
                  t.path.some(
                    (p) =>
                      p.structuralEvidence.newlyCovered ||
                      leftIJobs(p.state.board),
                  )
                )
                  continue;
                const draw = publicDrawHorizon(raw, t.path, summary);
                if (
                  !draw ||
                  !eq(origin.drawn, draw.drawn) ||
                  !eq(origin.active, draw.active) ||
                  !eq(origin.hold, draw.hold) ||
                  !eq(draw.placed, [
                    origin.placed[1],
                    origin.placed[0],
                    origin.placed[2],
                  ]) ||
                  !timelyReplacement(t, best) ||
                  !coversResourceGoal(t, commitment) ||
                  !certifiedCavities(t)
                )
                  continue;
                out.push(t);
              }
            }
            stamp.valid = out.length;
            if (out.length !== 1 || !room()) return null;
            const [t] = out;
            qualify([t]);
            if (
              !t.qualified ||
              t.assessment.right.entry?.status === 'unresolved-budget' ||
              !room() ||
              !certifyContinuation(t) ||
              t.resourceRepair?.waitingStage ||
              !room()
            )
              return null;
            return t;
          }
          const paid = repay();
          stamp.after = base.metrics.nodes;
          if (paid) {
            best = paid;
            stamp.selected = true;
          }
        }
      }

      const finalSampledNow = now();
      if (finalSampledNow >= deadline) {
        stopped = true;
        recordStop('final-deadline', {
          reason: 'deadline',
          deadline,
          sampledNow: finalSampledNow,
        });
      }
      base.metrics.rootExpanded = expandedRoots.size;
      base.metrics.elapsedMs = Date.now() - started;
      // Compare cap deferral with ordinary play at equal completed locks. If the
      // ordinary prefix commutes with the macro, replay its remaining witness to
      // complete the same endpoint rather than compare three locks against two.
      base.metrics.capStageCandidates = capStages.length;
      for (const candidate of capStages) {
        if (now() >= deadline) break;
        if (!best) continue;
        let ordinary = best;
        if (ordinary.path.length < candidate.continuation.length) {
          for (const step of candidate.continuation.slice(
            ordinary.path.length,
          )) {
            if (now() >= deadline) {
              ordinary = null;
              break;
            }
            const r = R.replay(ordinary.state, step.witness);
            if (
              !r.valid ||
              r.events.length !== 1 ||
              !S.canonicalClear(r.events[0])
            ) {
              ordinary = null;
              break;
            }
            ordinary = nodeFor(
              {
                state: r.state,
                event: r.events[0],
                target: r.events[0].target,
                witness: step.witness,
                hold: step.witness.includes('HOLD'),
                ...policyWitnesses(ordinary.state),
              },
              ordinary,
              initial,
              ordinary.rootIndex,
              readAssessment,
            );
          }
          if (
            ordinary &&
            (ordinary.cycleDebt ||
              !ordinary.notchValid ||
              !certifiedCavities(ordinary) ||
              JSON.stringify(ordinary.state.board) !==
                JSON.stringify(
                  JSON.parse(candidate.continuation.at(-1).resultContext)[1],
                ))
          )
            ordinary = null;
          if (ordinary) best = ordinary;
        }
        if (!ordinary || ordinary.path.length !== candidate.continuation.length)
          continue;
        const mass = ordinary.state.board.reduce(
            (n, row) => n + [...row].filter((c) => c !== '.').length,
            0,
          ),
          cm = candidate.metrics.endpointMass;
        let capTiming = null;
        if (commitment) {
          // Construction advice intentionally has a smaller endpoint assessment.
          // Rebuild the comparison facts from its actual public witness rather than
          // assuming absent Center/Left facts are favorable or trusting advice flags.
          let capNode = null,
            prior = s,
            valid = true;
          for (const step of candidate.continuation) {
            const r = R.replay(prior, step.witness);
            if (!r.valid || r.events.length !== 1) {
              valid = false;
              break;
            }
            capNode = nodeFor(
              {
                state: r.state,
                event: r.events[0],
                target: r.events[0].target,
                witness: step.witness,
                hold: step.witness.includes('HOLD'),
                ...policyWitnesses(prior),
              },
              capNode,
              initial,
              -1,
              readAssessment,
            );
            prior = r.state;
          }
          if (
            !valid ||
            !capNode ||
            !coversResourceGoal(capNode, commitment) ||
            !timelyReplacement(capNode)
          )
            continue;
          if (!options.disableTimelyScoring)
            capTiming = timingDecision(capNode);
        }
        if (
          candidate.assessment.maxHeight <= ordinary.assessment.maxHeight &&
          cm <= mass &&
          (candidate.assessment.maxHeight < ordinary.assessment.maxHeight ||
            cm < mass)
        ) {
          candidate.metrics = constructionMetrics(
            candidate,
            base.metrics,
            now() - started,
          );
          if (capTiming)
            candidate.metrics.commitmentComparison = {
              ...base.metrics.commitmentComparison,
              selectedScoringTiming: capTiming,
            };
          if (usage) {
            usage.selected = {
              path: 'cap-deferral',
              locks: candidate.continuation.length,
            };
            candidate.metrics.usage = usage;
          }
          return candidate;
        }
      }
      if (foundationStage) {
        // Admission is a complete finite alternative, not proof that an unknown
        // ordinary continuation is impossible. Never discard an existing score or
        // protected Center/I/resource goal for this shorter Left-only construction.
        let replace = !best;
        if (best && !resourceGoal(best.path)) {
          if (best.path.length < 2) replace = true;
          else {
            const r = R.replay(
                s,
                best.path.slice(0, 2).flatMap((p) => p.witness),
              ),
              end = JSON.parse(
                foundationStage.continuation.at(-1).resultContext,
              )[1];
            if (r.valid) {
              const a = assess(end),
                b = assess(r.state.board),
                phase = initial.notches,
                ga = S.geometry(end, { notches: phase }).center,
                gb = S.geometry(r.state.board, { notches: phase }).center,
                quality = (c) =>
                  c.patternSupport === 'reference-supported'
                    ? c.status === 'level'
                      ? 2
                      : c.status === 'unrecognized'
                        ? 0
                        : 1
                    : 0;
              replace =
                a.maxHeight <= b.maxHeight &&
                Y.leftCovered(end) <= Y.leftCovered(r.state.board) &&
                Math.abs(Y.parity(end)) <= Math.abs(Y.parity(r.state.board)) &&
                Y.deficits(end, phase).length <=
                  Y.deficits(r.state.board, phase).length &&
                quality(ga) >= quality(gb) &&
                (Y.deficits(end, phase).length <
                  Y.deficits(r.state.board, phase).length ||
                  Y.leftCovered(end) < Y.leftCovered(r.state.board) ||
                  Math.abs(Y.parity(end)) < Math.abs(Y.parity(r.state.board)));
            }
          }
        }
        if (replace) {
          if (usage)
            usage.selected = {
              path: 'left-foundation',
              locks: foundationStage.continuation.length,
            };
          foundationStage.metrics = {
            ...constructionMetrics(
              foundationStage,
              base.metrics,
              now() - started,
            ),
            depth: base.metrics.depth,
            completeDepth: base.metrics.completeDepth,
            stageProofLocks: 2,
          };
          return foundationStage;
        }
      }
      if (best && (!accessSafe(best) || !resourceSafe(best))) {
        // Final screening may exhaust its budget after the saved-goal comparison.
        // A shorter legal fallback is not a replacement for that protected goal.
        // Recheck alternatives at the selected horizon with every goal preserved;
        // if none can be certified, abstain rather than silently dropping the proof.
        const horizon = best.path.length,
          alternatives = [...comparisonLayer, ...frontier].filter(
            (n) =>
              (!commitment ||
                (n.path.length === horizon &&
                  coversResourceGoal(n, commitment) &&
                  timelyReplacement(n))) &&
              (!cleanupCommitment ||
                (n.path.length === horizon &&
                  coversResourceGoal(n, cleanupCommitment))),
          );
        best = cleanBest(alternatives);
      }
      if (
        !best &&
        earlyCapFallback &&
        !commitment &&
        !cleanupCommitment &&
        resourceSafe(earlyCapFallback)
      ) {
        best = earlyCapFallback;
        fallbackMetrics.selected = true;
        base.metrics.depth = Math.max(base.metrics.depth, 1);
      }
      // The saved plan spends the held L on Left and leaves a Center S
      // waiting for another L. The already checked alternative can instead
      // settle that L with the saved O and put the same S on Left.
      if (
        best?.resourceRepair?.waitingStage &&
        best === commitment &&
        comparisonSaved === commitment &&
        searchedChoice?.continuationChecked &&
        searchedChoice !== best &&
        s.hold === 'L' &&
        s.canHold &&
        options.allowHold !== false &&
        options.openingPhase === false &&
        summary.reset?.status === 'inactive' &&
        !options.previous &&
        !options.constructionPrevious &&
        !options.disableTimelyScoring &&
        !options[resetScoringExtension] &&
        !cleanupCommitment &&
        !preparation &&
        !preparationUnresolved &&
        !stopped &&
        base.metrics.nodes < limit
      ) {
        const old = best.path,
          n = searchedChoice,
          next = n.path,
          account = options.obligationContext?.state,
          pending = best.resources.pendingCenter,
          end = old.length - 1,
          paid = n.resources,
          eq = (a, b) => JSON.stringify(a) === JSON.stringify(b);
        const cycle = cycleResources(old);
        // Supersede only a carried, checked wait for this exact S. A
        // reconstructed goal or a generic pending hint alone is insufficient.
        // The actual allowance and validity come from the current replay.
        const carried = options.commitment?.advice?.evidence?.pendingLStage;
        const replayed = pendingLProof(best.resourceRepair);
        if (
          carried?.status === 'visible-pending-L-wait' &&
          carried.rootId === replayed.rootId &&
          carried.publicDrawsExhausted &&
          replayed.publicDrawsExhausted &&
          carried.arrival === 'not-established' &&
          eq(carried.origin, replayed.origin) &&
          eq(carried.target, replayed.target) &&
          eq(carried.endpointTarget, replayed.endpointTarget) &&
          eq(carried.waiting, replayed.waiting) &&
          carried.parkedHold === replayed.parkedHold &&
          account?.account?.allocationVerified &&
          !account.center.pending.length &&
          !account.center.debt.length &&
          !account.leftGoals.length &&
          !account.safety.coveredCells.length &&
          !leftIJobs(s.board) &&
          cycle.quads &&
          cycle.tsds &&
          !cycle.leftRepairs &&
          !cycle.leftFoundations &&
          !cycle.centerCompletions &&
          old[0].event.type === 'L' &&
          old[0].structuralEvidence.allocation === 'left-filler' &&
          old[end].event.type === 'S' &&
          pending.length === 1 &&
          pending[0].family === 'SL' &&
          next.length > old.length &&
          next[0].event.type === 'L' &&
          next[0].structuralEvidence.allocation ===
            'center-partner-preparation' &&
          old
            .slice(1, end)
            .every(
              (p, i) =>
                (p.event.lines || p.event.type === 'Z') &&
                eq(p.event, next[i + 1].event) &&
                eq(p.witness, next[i + 1].witness),
            ) &&
          next[end].event.type === 'O' &&
          next[end].structuralEvidence.allocation === 'center-completion' &&
          next[end + 1].event.type === 'S' &&
          next[end + 1].structuralEvidence.allocation === 'left-filler' &&
          next
            .slice(end + 2)
            .every(
              (p) =>
                p.structuralEvidence.allocation === 'right-cap-preparation',
            ) &&
          next.every(
            (p) =>
              !p.structuralEvidence.newlyCovered && !leftIJobs(p.state.board),
          ) &&
          n.qualified &&
          n.notchValid &&
          !n.cycleDebt &&
          certifiedCavities(n) &&
          n.assessment.right.entry?.status !== 'unresolved-budget' &&
          n.assessment.regionalSupport &&
          n.assessment.maxHeight < 20 &&
          !n.coveredRepairDebt.length &&
          !paid.violations.length &&
          !paid.pendingCenter.length &&
          !paid.hangingL.length &&
          !paid.hangingS.length &&
          !paid.unclassifiedL.length &&
          !paid.unclassifiedS.length &&
          !n.resourceRepair?.waitingStage &&
          coversResourceGoal(n, commitment)
        ) {
          const a = publicDrawHorizon(raw, old, summary),
            b = publicDrawHorizon(raw, next, summary);
          if (
            a &&
            b &&
            a.hold?.type === 'O' &&
            eq(a.placed.slice(0, end), b.placed.slice(0, end)) &&
            a.placed[end] === pending[0].rootId &&
            b.placed[end] === a.hold.id &&
            b.placed[end + 1] === a.placed[end] &&
            timelyReplacement(n, commitment) &&
            now() < deadline
          ) {
            base.metrics.commitmentComparison.paidCenterL = {
              l: b.placed[0],
              o: b.placed[end],
              s: b.placed[end + 1],
            };
            base.metrics.commitmentComparison.replacement = true;
            best = n;
          }
        }
      }
      if (best?.resourceRepair?.waitingStage && !best.pendingLSelection) {
        const horizon = best.path.length;
        best = cleanBest(
          [...comparisonLayer, ...frontier, best].filter(
            (n) =>
              n.path.length === horizon &&
              (!commitment ||
                (coversResourceGoal(n, commitment) && timelyReplacement(n))) &&
              (!cleanupCommitment || coversResourceGoal(n, cleanupCommitment)),
          ),
        );
      }

      // Recover a completed layer that left the beam just before a clear.
      // All inputs are charged, replayed and required to lock identically.
      function transferScoringTail(rootNode, tail) {
        let n = cloneNode(rootNode);
        for (const step of tail) {
          if (
            stopped ||
            now() >= deadline ||
            base.metrics.nodes + step.witness.length >= limit
          )
            return;
          base.metrics.nodes += step.witness.length;
          const x = R.replay(n.state, step.witness);
          if (
            !x.valid ||
            x.state.topOut ||
            x.events.length !== 1 ||
            JSON.stringify(x.events[0]) !== JSON.stringify(step.event)
          )
            return;
          const count = holdCount(step);
          const p = {
            state: x.state,
            event: x.events[0],
            target: x.events[0].target,
            witness: step.witness,
            hold: !!count,
            holdCount: count,
            ...policyWitnesses(n.state),
          };
          n = candidateNode(p, n, n.rootIndex);
          if (!n || n.coveredRepairDebt.length || leftIJobs(n.state.board))
            return;
        }
        qualify([n]);
        if (
          !stopped &&
          base.metrics.nodes < limit &&
          now() < deadline &&
          n.qualified &&
          !n.cycleDebt &&
          n.notchValid &&
          certifiedCavities(n) &&
          n.assessment.regionalSupport &&
          n.assessment.maxHeight < 20 &&
          !n.resources.violations.length &&
          !n.resources.pendingCenter.length &&
          n.assessment.right.entry?.status !== 'unresolved-budget'
        )
          return n;
      }

      // Pay the active S with the held L before the first clear instead of
      // diverting that L to Left and then waiting for a replacement.
      function paidSReplacement(wait) {
        const a = options.obligationContext?.state;
        if (
          !wait?.resourceRepair?.waitingStage ||
          stopped ||
          options.openingPhase !== false ||
          options.previous ||
          options.constructionPrevious ||
          options.allowHold === false ||
          cleanupCommitment ||
          !s.canHold ||
          s.hold !== 'L' ||
          s.active.type !== 'S' ||
          !a?.account?.allocationVerified ||
          a.account.reset?.status !== 'inactive' ||
          a.center.pending.length ||
          a.center.debt.length ||
          a.safety.coveredCells.length ||
          a.leftGoals.length ||
          a.dPending
        )
          return;
        const path = wait.path,
          first = path[0],
          old = cycleResources(path);
        const center = (p) => p.event.cells.every(([x]) => x >= 4 && x < 7);
        const pair = (p) => p.event.type === 'S' || p.event.type === 'L';
        const same = (x, y) => JSON.stringify(x) === JSON.stringify(y);
        const closed = (n) =>
          n.qualified &&
          n.notchValid &&
          !n.cycleDebt &&
          certifiedCavities(n) &&
          !n.coveredRepairDebt.length &&
          n.assessment.regionalSupport &&
          !n.resources.violations.length &&
          [
            'pendingCenter',
            'hangingL',
            'hangingS',
            'unclassifiedL',
            'unclassifiedS',
          ].every((k) => !n.resources[k].length) &&
          cycleResources(n.path).centerCompletions === 1;
        if (
          first.event.type !== 'L' ||
          holdCount(first) !== 1 ||
          !first.event.cells.every(([x]) => x < 4) ||
          !old.tsds ||
          !old.quads ||
          old.leftRepairs ||
          old.leftFoundations ||
          old.centerCompletions ||
          old.outstandingPocket
        )
          return;
        const start = path.findIndex((p) => p.event.lines),
          end = path.findLastIndex((p) => p.event.lines) + 1;
        const prep = path.slice(0, start),
          tail = path.slice(start, end);
        if (
          prep.filter(pair).length !== 2 ||
          !prep.some((p) => p.event.type === 'S' && center(p)) ||
          prep.some((p) => !pair(p) && p.event.type !== 'Z') ||
          tail.some((p) => !p.event.lines || holdCount(p))
        )
          return;
        const hit = (completedSLLayers[start - 1] || []).filter((n) => {
          const partners = n.path.filter(pair);
          return (
            n.path.length === prep.length &&
            partners.length === 2 &&
            partners[0].event.type === 'S' &&
            partners[1].event.type === 'L' &&
            partners.every(center) &&
            !holdCount(partners[0]) &&
            holdCount(partners[1]) === 1 &&
            n.path.every((p, i) =>
              pair(p) ? pair(prep[i]) : same(p.event, prep[i].event),
            ) &&
            closed(n)
          );
        });
        if (hit.length !== 1) return;
        const before = base.metrics.nodes,
          n = transferScoringTail(hit[0], tail);
        if (
          !n ||
          !closed(n) ||
          n.resources.extraZ !== wait.resources.extraZ ||
          (commitment &&
            (!coversResourceGoal(n, commitment) ||
              !timelyReplacement(n, commitment)))
        )
          return;
        const paid = cleanBest([n]);
        if (
          paid &&
          !paid.resourceRepair?.waitingStage &&
          !stopped &&
          base.metrics.nodes < limit &&
          now() < deadline
        ) {
          base.metrics.paidSCheck = {
            before,
            after: base.metrics.nodes,
            selected: true,
          };
          return paid;
        }
      }
      best = paidSReplacement(best) || best;

      // If both Os were already certified on Left but lost at beam selection,
      // see whether the scored cap line transfers without splitting Center.
      function completeLeftPair(saved) {
        const state = options.obligationContext?.state;
        if (
          !saved ||
          stopped ||
          options.openingPhase !== false ||
          options.previous ||
          options.commitment ||
          options.constructionPrevious ||
          cleanupCommitment ||
          !state?.account?.allocationVerified ||
          state.account.reset?.status !== 'inactive' ||
          state.center.pending.length ||
          state.center.debt.length ||
          state.safety.coveredCells.length ||
          state.dPending ||
          state.leftGoals.length ||
          s.active.type !== 'O' ||
          s.queue[0] !== 'O' ||
          !s.canHold ||
          options.allowHold === false ||
          leftIJobs(s.board)
        )
          return;
        const path = saved.path,
          first = path[0].event,
          tail = path.slice(2);
        const left = (p) => p.event.cells.every(([x]) => x < 4);
        const same = (a, b) => JSON.stringify(a) === JSON.stringify(b);
        const room = () =>
          !stopped && base.metrics.nodes < limit && now() < deadline;
        if (
          first.type !== 'O' ||
          first.lines ||
          holdCount(path[0]) ||
          !first.cells.some(([x]) => x === 3) ||
          !first.cells.some(([x]) => x === 4) ||
          path[1]?.event.type !== 'O' ||
          path[1].event.lines ||
          !left(path[1]) ||
          holdCount(path[1]) ||
          !saved.assessment.center.partnerDeficit ||
          saved.coveredRepairDebt.length ||
          new Set(assess(s.board).heights.slice(3, 7)).size !== 1 ||
          !tail.some((p) => p.event.type === 'Z') ||
          !tail.some(
            (p) =>
              p.event.type === 'T' &&
              p.event.lines === 2 &&
              p.event.spin === 'full',
          ) ||
          !tail.every(
            ({ event: e }) =>
              (e.type === 'Z' && e.cells.every(([x]) => x >= 8) && !e.lines) ||
              (e.type === 'T' && e.lines === 2 && e.spin === 'full'),
          ) ||
          !room()
        )
          return;
        const pool = completedSLLayers[1] || [];
        const roots = pool.filter(
          (n) =>
            n.qualified &&
            n.continuationChecked &&
            n.path.length === 2 &&
            n.path.every(
              (p) =>
                p.event.type === 'O' &&
                left(p) &&
                !p.event.lines &&
                !holdCount(p),
            ) &&
            certifiedCavities(n) &&
            !n.cycleDebt &&
            !n.coveredRepairDebt.length &&
            !leftIJobs(n.state.board),
        );
        const mark = (base.metrics.compactTwin = {
          roots: roots.length,
          before: base.metrics.nodes,
          selected: false,
        });
        if (roots.length !== 1) return;
        const n = transferScoringTail(roots[0], tail);
        if (
          !n ||
          n.assessment.center.partnerDeficit ||
          n.assessment.sealed > saved.assessment.sealed ||
          n.rank.slice(0, 3).some((v, i) => v < saved.rank[i]) ||
          n.rank[3] <= saved.rank[3] ||
          !same(resourceFacts(n.resources), resourceFacts(saved.resources))
        )
          return;
        const paid = cleanBest([n]);
        if (paid && !paid.resourceRepair?.waitingStage && room()) {
          mark.after = base.metrics.nodes;
          mark.selected = true;
          return paid;
        }
      }
      best = completeLeftPair(best) || best;
      // A Left L can leave a well for the only visible I even though that
      // I already scores on Right. Break an exact tie in the completed
      // layer only when the held O leaves room to pay S with this L.
      function avoidUnservedWell(saved) {
        if (
          s.active?.type !== 'L' ||
          s.hold !== 'O' ||
          !saved?.continuationChecked ||
          !saved.slAllocation?.left.length ||
          !noSavedPayment ||
          currentLedger.dPending ||
          options.disableOrdinarySAllocation ||
          options.disableTimelyScoring ||
          options.allowHold === false ||
          !s.canHold ||
          currentLedger.safety.coveredCells.length ||
          options[resetScoringExtension] ||
          saved.resourceRepair?.waitingStage ||
          saved.resources.pendingCenter.length ||
          saved.path[0].event.type !== 'L' ||
          saved.path[0].structuralEvidence.allocation !== 'left-filler' ||
          !leftIJobs(saved.path[0].state.board) ||
          !leftIJobs(saved.state.board) ||
          leftIJobs(s.board) ||
          rootResource.hangingS.length ||
          rootResource.hangingL.length ||
          stopped
        )
          return;
        const visible = observe(raw);
        if (
          visible.queue.filter((t) => t === 'I').length !== 1 ||
          !saved.path.some(
            ({ event: e }) =>
              e.type === 'I' && e.lines === 4 && e.cells.every(([x]) => x >= 7),
          ) ||
          !saved.path.some(
            ({ event: e }) =>
              e.type === 'T' && e.lines === 2 && e.spin === 'full',
          )
        )
          return;
        const current = publicDrawHorizon(visible, saved.path, summary);
        if (!current) return;
        const same = (x, y) => JSON.stringify(x) === JSON.stringify(y);
        // Compare the placed set, but keep exact draw order and the
        // active, held and remaining public identities. Scoring pieces
        // and Z must still lock at the very same time and place.
        const inventory = (d) =>
          d && { ...d, placed: d.placed.slice().sort((a, b) => a - b) };
        const tied = (completedSLLayers[saved.path.length - 1] || []).filter(
          (n) => {
            if (
              !n.qualified ||
              n.cycleDebt ||
              !n.notchValid ||
              n.assessment.right.entry?.status === 'unresolved-budget' ||
              !n.assessment.regionalSupport ||
              n.path[0].event.type !== 'O' ||
              n.path[0].structuralEvidence.allocation !== 'left-filler' ||
              n.assessment.maxHeight >= saved.assessment.maxHeight ||
              n.assessment.maxHeight >= 20 ||
              n.assessment.sealed > saved.assessment.sealed ||
              n.assessment.leftContext?.score !==
                saved.assessment.leftContext?.score ||
              n.structuralScore !== saved.structuralScore ||
              n.centerContinuity !== saved.centerContinuity ||
              n.dependencyDebt > saved.dependencyDebt ||
              n.entryDebt > saved.entryDebt ||
              !same(n.rank, saved.rank) ||
              !n.slAllocation?.paid.some(
                (pair) =>
                  pair.lId === summary.instances.active.id &&
                  saved.slAllocation.left.some((step) => step.sId === pair.sId),
              ) ||
              !same(
                resourceFacts(n.resources),
                resourceFacts(saved.resources),
              ) ||
              n.resources.violations.length ||
              n.coveredRepairDebt.length ||
              !certifiedCavities(n) ||
              !coversResourceGoal(n, saved)
            )
              return false;
            const draw = publicDrawHorizon(visible, n.path, summary);
            return (
              draw &&
              same(inventory(current), inventory(draw)) &&
              n.path.every(
                (p, i) =>
                  !leftIJobs(p.state.board) &&
                  !p.structuralEvidence.newlyCovered &&
                  ((!p.event.lines &&
                    !saved.path[i].event.lines &&
                    p.event.type !== 'Z' &&
                    saved.path[i].event.type !== 'Z') ||
                    (draw.placed[i] === current.placed[i] &&
                      same(p.event, saved.path[i].event))),
              )
            );
          },
        );
        if (
          tied.length !== 1 ||
          now() >= searchDeadline ||
          base.metrics.nodes >= searchLimit
        )
          return;
        const paid = cleanBest(tied);
        if (
          paid &&
          !paid.resourceRepair?.waitingStage &&
          !stopped &&
          now() < searchDeadline &&
          base.metrics.nodes < searchLimit
        ) {
          base.metrics.avoidedLeftWell = true;
          return paid;
        }
      }
      best = avoidUnservedWell(best) || best;

      // Don't spend the held I to make a second Left column if a paid
      // S/L alternative already in the same layer keeps it. Require the
      // same full double and a clean route from the actual visible bag.
      function spareIFinish(best) {
        if (
          !comparePair('Z', 'I') ||
          !noSavedPayment ||
          !best?.continuationChecked ||
          best.resourceRepair?.waitingStage ||
          best.slAllocation?.paid?.length ||
          best.resources.extraZ !== 'used' ||
          !observe(raw).queue.includes('I') ||
          !paymentRoom()
        )
          return;
        const left = (e) => e.cells.every(([x]) => x < 4);
        const countIs = (n) =>
          n.path.filter((p) => p.event.type === 'I' && left(p.event)).length;
        const b = cycleResources(best.path);
        if (
          b.iFillers !== 2 ||
          countIs(best) !== 2 ||
          b.tsds !== 1 ||
          b.quads ||
          b.tFillers ||
          b.leftRepairs ||
          b.leftFoundations ||
          b.outstandingPocket ||
          b.centerCompletions !== 1
        )
          return;
        const order = best.path.findIndex((p) => p.event.lines);
        const score = JSON.stringify(best.path[order].event);
        const candidates = (
          completedSLLayers[best.path.length - 1] || []
        ).filter((n) => {
          if (
            !n.qualified ||
            !clearPayment(n) ||
            !certifiedCavities(n) ||
            n.assessment.maxHeight > best.assessment.maxHeight ||
            n.assessment.right.entry?.status === 'unresolved-budget' ||
            n.resources.extraZ !== best.resources.extraZ ||
            [
              'pendingCenter',
              'hangingS',
              'hangingL',
              'unclassifiedS',
              'unclassifiedL',
            ].some((k) => n.resources[k].length) ||
            n.slAllocation?.paid?.length !== 1 ||
            n.state.hold !== 'I' ||
            countIs(n) !== 1 ||
            n.path.some(
              (p) =>
                holdCount(p) ||
                (p.event.cells.some(([x]) => x < 4) && !left(p.event)),
            )
          )
            return false;
          const paid = cycleResources(n.path),
            draw = publicDrawHorizon(raw, n.path, summary);
          const index = n.path.findIndex((p) => p.event.lines);
          return (
            draw &&
            draw.hold?.id === summary.instances.hold.id &&
            paid.centerCompletions === 1 &&
            !paid.outstandingPocket &&
            !paid.leftRepairs &&
            paid.iFillers === 1 &&
            paid.tsds === 1 &&
            !paid.quads &&
            index >= 0 &&
            index <= order &&
            JSON.stringify(n.path[index].event) === score
          );
        });
        if (!candidates.length || !paymentRoom()) return;
        const paid = cleanBest(candidates);
        if (paid && !paid.resourceRepair?.waitingStage && paymentRoom()) {
          base.metrics.spareIForPayment = true;
          return paid;
        }
      }
      best = spareIFinish(best) || best;

      // The current move and all scoring locks have already won the ordinary
      // comparison. Revisit just the two non-scoring Left fillers at the end.
      // A closed O/J pair on level Center can make more room for Left. This
      // can raise Center, so require room for a vertical I even at the peak.
      function balancePaidSuffix(chosen) {
        const comparison = base.metrics.commitmentComparison;
        if (
          !comparePair('Z', 'J') ||
          !commitment ||
          !comparison?.replacement ||
          !comparison.rankingPreferred ||
          chosen !== searchedChoice ||
          chosen === commitment ||
          !comparison.scoringTiming?.allowed ||
          leftIJobs(s.board) ||
          rootResource.pendingCenter.length ||
          !chosen?.continuationChecked ||
          chosen.resourceRepair?.waitingStage ||
          chosen.resources.pendingCenter.length ||
          !clearPayment(chosen) ||
          !paymentRoom()
        )
          return;
        const path = chosen.path,
          split = path.length - 2;
        if (
          split <= 0 ||
          path[split].event.type !== 'J' ||
          path[split + 1].event.type !== 'O' ||
          !path
            .slice(split)
            .every(
              (p) =>
                p.structuralEvidence.allocation === 'left-filler' &&
                !p.event.lines,
            )
        )
          return;
        const prefix = { path: path.slice(0, split) },
          cost = cycleResources(prefix.path);
        if (cost.tsds !== 1 || cost.iFillers !== 2) return;
        const draws = publicDrawHorizon(raw, path, summary);
        if (!draws) return;
        const peak = (n) => Math.max(...n.assessment.heights.slice(0, 4));
        const pairs = (completedSLLayers[path.length - 1] || []).filter((n) => {
          const h = n.assessment.heights,
            [o, j] = n.path.slice(split);
          if (
            n.rootIndex !== chosen.rootIndex ||
            !n.qualified ||
            !clearPayment(n) ||
            n.resources.pendingCenter.length ||
            n.assessment.maxHeight > 16 ||
            n.assessment.right.entry?.status === 'unresolved-budget' ||
            !certifiedCavities(n) ||
            peak(n) >= peak(chosen) ||
            h[4] <= peak(n) ||
            h[4] !== h[5] ||
            h[5] !== h[6] ||
            !exactAllocationPrefix(n, prefix) ||
            o.event.type !== 'O' ||
            j.event.type !== 'J' ||
            o.structuralEvidence.allocation !== 'center-partner-preparation' ||
            j.structuralEvidence.allocation !== 'center-completion' ||
            [o, j].some(
              (p) =>
                p.event.lines ||
                p.structuralEvidence.newlyCovered ||
                leftIJobs(p.state.board),
            ) ||
            !coversResourceGoal(n, commitment) ||
            !timelyReplacement(n)
          )
            return false;
          const actual = publicDrawHorizon(raw, n.path, summary);
          return (
            actual &&
            actual.hold?.id === draws.hold?.id &&
            actual.placed[split] === draws.placed[split + 1] &&
            actual.placed[split + 1] === draws.placed[split] &&
            JSON.stringify(actual.drawn) === JSON.stringify(draws.drawn)
          );
        });
        if (pairs.length !== 1 || !paymentRoom()) return;
        const [pair] = pairs;
        if (
          !certifyContinuation(pair) ||
          pair.resourceRepair?.waitingStage ||
          !paymentRoom()
        )
          return;
        base.metrics.paidAboveLeft = {
          prefix: split,
          leftPeak: [peak(chosen), peak(pair)],
          boardPeak: [chosen.assessment.maxHeight, pair.assessment.maxHeight],
          structuralBand: [chosen.rank[3], pair.rank[3]],
          timing: timingDescription(pair, comparisonSaved),
        };
        return pair;
      }
      best = balancePaidSuffix(best) || best;

      // A rejected endpoint does not complete other budget-truncated proofs.
      // Classify abstention only; a certified best move below remains unchanged.
      const searchIncomplete = Boolean(
        stopped || screening.unfinished || screening.budgetStops,
      );
      if (searchIncomplete)
        base.metrics.searchCompletion = {
          stopped,
          screeningUnfinished: screening.unfinished,
          screeningBudgetStops: screening.budgetStops,
          rootComplete: root.complete,
          rootPlacements: root.placements.length,
          bestPresent: Boolean(best),
          outcome: !best
            ? 'no-best'
            : best.assessment.maxHeight >= 20 ||
                !best.assessment.regionalSupport
              ? 'unsupported-best'
              : 'supported-best',
        };
      const abstentionStatus = searchIncomplete
        ? 'budget-exhausted'
        : 'no-supported-continuation-found';
      const incompleteReason =
        'The search limit was reached before finding a checked move. A valid continuation may still exist.';
      if (!best)
        return {
          ...base,
          status: abstentionStatus,
          reason: searchIncomplete
            ? incompleteReason
            : 'No supported ST sequence was found within this search. Other continuations may exist.',
        };
      if (best.assessment.maxHeight >= 20 || !best.assessment.regionalSupport)
        return {
          ...base,
          status: abstentionStatus,
          reason: searchIncomplete
            ? incompleteReason
            : 'The checked sequences did not retain enough space and a supported stack shape. No move is recommended.',
          assessment: best.assessment,
        };
      if (commitment && !options.disableTimelyScoring)
        base.metrics.commitmentComparison.selectedScoringTiming =
          timingDecision(best);
      // A visible cap is not authority by shape alone. Only the fully replayed
      // current-piece / actual next Z / actually held T route below can prefer it
      // to a goal-free filler which occupies that cap's cells. Run this late so
      // an unfinished optional proof cannot starve or revoke ordinary admission.
      const literal = observe(raw),
        first = best.path[0];
      if (
        !options.disableRightCapPreference &&
        !options.disableConstruction &&
        maxDepth >= 3 &&
        options.openingPhase === false &&
        options.allowHold !== false &&
        resourceSupplied(raw, options) &&
        resourceAvailable(raw, options) &&
        !options.commitment &&
        !options.constructionPrevious &&
        !commitment &&
        !cleanupCommitment &&
        !resourceGoal(best.path) &&
        options[rightCapAdmission] &&
        'IJO'.includes(literal.active?.type) &&
        literal.hold === 'T' &&
        literal.queue[0] === 'Z' &&
        first.event.type === literal.active.type &&
        !first.event.lines &&
        !holdCount(first) &&
        first.event.cells.some(([x]) => x >= 7)
      ) {
        const lostCaps = S.geometry(literal.board, {
          notches: initial.notches,
        }).right.completions.filter((cap) =>
          first.event.cells.some(([x, y]) =>
            cap.cells.some(([cx, cy]) => x === cx && y === cy),
          ),
        );
        if (!lostCaps.length) return describeNode(best);
        const startNodes = base.metrics.nodes,
          preference = {
            attempted: true,
            selected: false,
            candidates: 0,
            proofs: 0,
            unknown: 0,
            nodes: 0,
            scope:
              'late current-Left-piece / next-visible-Z cap / held-T double; unchanged goal-free incumbent on unknown',
            incumbentPrefix: best.path.map((p) => ({
              witness: p.witness.slice(),
              event: clone(p.event),
            })),
            lostCapCells: lostCaps.map((c) => clone(c.cells)),
          };
        const incumbent = options[rightCapAdmission](
          describeNode(cloneNode(best)),
        );
        base.metrics.nodes = incumbent.metrics?.nodes ?? base.metrics.nodes;
        if (!incumbent.target) return incumbent;
        const finish = (result) => {
          preference.nodes = base.metrics.nodes - startNodes;
          result.metrics = {
            ...result.metrics,
            nodes: base.metrics.nodes,
            elapsedMs: Date.now() - started,
            rightCapPreference: preference,
          };
          return result;
        };
        const sameCells = (a, b) =>
          a.length === b.length &&
          a.every(([x, y]) => b.some(([cx, cy]) => x === cx && y === cy));
        const replay = (before, witness) => {
          if (now() >= deadline || base.metrics.nodes + witness.length > limit)
            return null;
          base.metrics.nodes += witness.length;
          return R.replay(before, witness);
        };
        const alternatives = root.placements
          .filter(
            (p) =>
              p.event.type === literal.active.type &&
              !p.event.lines &&
              !holdCount(p) &&
              p.event.cells.every(([x]) => x < 4) &&
              p.state.active?.type === 'Z' &&
              p.state.hold === 'T',
          )
          .map((p, i) => nodeFor(p, null, initial, i, readAssessment))
          .filter(
            (n) =>
              n.notchValid &&
              !n.cycleDebt &&
              certifiedCavities(n) &&
              n.assessment.maxHeight < 20,
          )
          .sort(compareConstruction);
        preference.candidates = alternatives.length;
        for (const n of alternatives) {
          if (now() >= deadline || base.metrics.nodes >= limit) break;
          for (const cap of lostCaps) {
            const z = replay(n.state, cap.witness);
            if (
              !z?.valid ||
              z.events.length !== 1 ||
              z.events[0].type !== 'Z' ||
              z.events[0].lines ||
              !sameCells(z.events[0].cells, cap.cells)
            )
              continue;
            const capStep = {
              state: z.state,
              event: z.events[0],
              target: z.events[0].target,
              witness: cap.witness.slice(),
              hold: false,
              holdCount: 0,
              availableCleanupPreparation: false,
            };
            const capped = nodeFor(
              capStep,
              n,
              initial,
              n.rootIndex,
              readAssessment,
            );
            if (
              !capped.notchValid ||
              capped.cycleDebt ||
              !certifiedCavities(capped) ||
              capped.assessment.maxHeight >= 20
            )
              continue;
            const held = replay(z.state, ['HOLD']),
              ready = held?.state;
            if (
              !held?.valid ||
              held.events.length ||
              ready.topOut ||
              ready.active?.type !== 'T'
            )
              continue;
            const access = R.tDoubleAccess(ready.board, {
              deadline,
              now,
              maxNodes: Math.max(0, limit - base.metrics.nodes),
            });
            base.metrics.nodes += access.visited;
            base.metrics.accessNodes += access.visited;
            preference.proofs++;
            preference.unknown += Number(!access.complete);
            if (access.reachable !== true || !access.complete) continue;
            const witness = ['HOLD', ...access.witness],
              t = replay(ready, access.witness);
            if (
              !t?.valid ||
              t.events.length !== 1 ||
              t.events[0].type !== 'T' ||
              t.events[0].spin !== 'full' ||
              t.events[0].lines !== 2 ||
              !S.canonicalClear(t.events[0])
            )
              continue;
            const scored = nodeFor(
              {
                state: t.state,
                event: t.events[0],
                target: t.events[0].target,
                witness,
                hold: true,
                holdCount: 1,
              },
              capped,
              initial,
              n.rootIndex,
              readAssessment,
            );
            if (
              !scored.notchValid ||
              scored.cycleDebt ||
              !certifiedCavities(scored) ||
              !scored.assessment.regionalSupport ||
              scored.assessment.maxHeight >= 20
            )
              continue;
            if (!scored.qualified) qualify([scored]);
            if (
              !scored.qualified ||
              scored.assessment.right.entry?.status === 'unresolved-budget' ||
              !accessSafe(scored) ||
              !resourceSafe(scored)
            )
              continue;
            const candidate = options[rightCapAdmission](
              describeNode(cloneNode(scored), false),
            );
            base.metrics.nodes = candidate.metrics?.nodes ?? base.metrics.nodes;
            if (
              candidate.target &&
              now() < deadline &&
              base.metrics.nodes <= limit
            ) {
              preference.selected = true;
              preference.capLock = 2;
              preference.scoreLock = 3;
              return finish(candidate);
            }
          }
        }
        return finish(incumbent);
      }
      // Ordinary S allocation is a plan-level decision: an O/J root may spend S
      // on Left later in its prefix. Certify that incumbent first, then compare
      // complete visible allocations without changing main beam ranking/depth.
      const ordinaryLeftS =
        best.slAllocation?.left.filter((p) => !p.confirmedHanging) ?? [];
      const ordinaryRootResources = resourceRoot(raw, options),
        ordinaryVisibleL = new Set(
          [
            ordinaryRootResources.active,
            ordinaryRootResources.hold,
            ...ordinaryRootResources.queue,
          ]
            .filter((p) => p?.type === 'L' && p.id > 0)
            .map((p) => p.id),
        );
      const ordinaryPreserves = (n) =>
        ordinaryLeftS.some((p) =>
          [n.resources?.active, n.resources?.hold].some((q) => q?.id === p.sId),
        ) &&
        [
          n.resources?.active,
          n.resources?.hold,
          ...(n.resources?.queue ?? []),
        ].some((p) => ordinaryVisibleL.has(p?.id));
      const legacySLApplicable =
        !options.disableSupportedSLPreference &&
        !resourceGoal(best.path) &&
        [literal.active?.type, literal.hold].includes('S') &&
        ordinaryVisibleL.size;
      const possibleLeftSupport =
        first.event.type === 'I' &&
        first.structuralEvidence?.allocation === 'quad-preparation';
      const ordinaryAllocationSeeds =
        ordinaryLeftS.length && ordinaryVisibleL.size
          ? [...new Set(completedSLLayers.flat())].filter(
              (n) =>
                n.path.length === best.path.length &&
                ordinaryPreserves(n) &&
                n.notchValid &&
                !n.cycleDebt &&
                n.assessment.maxHeight < 20 &&
                n.assessment.regionalSupport &&
                certifiedCavities(n) &&
                scoringReplacement(n, best, best).allowed,
            )
          : [];
      if (
        !options.disableOrdinarySAllocation &&
        !legacySLApplicable &&
        !possibleLeftSupport &&
        options.openingPhase === false &&
        resourceSupplied(raw, options) &&
        resourceAvailable(raw, options) &&
        options.allowHold !== false &&
        !options.commitment &&
        !options.constructionPrevious &&
        !commitment &&
        !cleanupCommitment &&
        ordinaryAllocationSeeds.length &&
        options[supportedSLAdmission]
      ) {
        const startNodes = base.metrics.nodes,
          prefix = (n) =>
            n.path.map((p) => ({
              witness: p.witness.slice(),
              event: clone(p.event),
              resultContext: context(p.state),
            }));
        const telemetry = {
          attempted: true,
          selected: false,
          reason: 'no-certified-S-preserving-allocation',
          nodes: 0,
          candidates: 0,
          referenceScans: 0,
          unfinished: 0,
          comparisons: [],
          incumbentPrefix: prefix(best),
          scope:
            'ordinary actual S Left versus complete visible SL at equal placed/drawn identities and inventory; exact incumbent fallback',
        };
        const incumbent = options[supportedSLAdmission](
          describeNode(cloneNode(best)),
        );
        base.metrics.nodes = incumbent.metrics?.nodes ?? base.metrics.nodes;
        if (!incumbent.target) return incumbent;
        best.continuationChecked = true;
        const admission = (a) => ({
          continuation: clone(a.continuation),
          evidence: clone(a.evidence),
          assessment: clone(a.assessment),
        });
        telemetry.incumbentAdmission = admission(incumbent);
        telemetry.rootVisibleSL = [
          ordinaryRootResources.active,
          ordinaryRootResources.hold,
          ...ordinaryRootResources.queue,
        ]
          .filter((p) => p && ['S', 'L'].includes(p.type))
          .map((p) => clone(p));
        const finish = (result) => {
          telemetry.nodes = base.metrics.nodes - startNodes;
          result.metrics = {
            ...result.metrics,
            nodes: base.metrics.nodes,
            elapsedMs: Date.now() - started,
            ordinarySAllocation: telemetry,
          };
          return result;
        };
        const available = () => now() < deadline && base.metrics.nodes < limit;
        const policyCache = new Map(),
          flags = (state) => {
            const key = stateKey(state);
            if (!policyCache.has(key))
              policyCache.set(key, policyWitnesses(state));
            return policyCache.get(key);
          };
        const admissible = (n) =>
          n.notchValid &&
          !n.cycleDebt &&
          n.assessment.maxHeight < 20 &&
          n.assessment.regionalSupport &&
          certifiedCavities(n);
        const stepAllowed = (before, p, notches) =>
          S.canonicalClear(p.event) &&
          !p.event.topOut &&
          ordinaryRightEligible(p.event) &&
          ordinaryCenterEligible(before, p, notches);
        const append = (n, p) => {
          if (!available() || !stepAllowed(n.state, p, n.notches)) return null;
          const child = nodeFor(
            { ...p, ...flags(n.state) },
            n,
            initial,
            n.rootIndex,
            readAssessment,
          );
          return admissible(child) &&
            publicDrawHorizon(literal, child.path, summary)
            ? child
            : null;
        };
        const extend = (n) => {
          if (!available()) return null;
          const e = R.placements(n.state, {
            allowHold: true,
            deadline,
            now,
            maxNodes: Math.max(0, limit - base.metrics.nodes),
          });
          base.metrics.nodes += e.visited;
          if (!e.complete) {
            telemetry.unfinished++;
            return null;
          }
          const children = [];
          for (const p of e.placements) {
            if (!available()) {
              telemetry.unfinished++;
              return null;
            }
            const child = append(n, p);
            if (child) children.push(child);
          }
          return children;
        };
        const certify = (n) => {
          if (!available()) return null;
          if (!n.qualified) qualify([n]);
          if (
            !n.qualified ||
            n.assessment.right.entry?.status === 'unresolved-budget' ||
            !certifyContinuation(n)
          )
            return null;
          const advice = options[supportedSLAdmission](
            describeNode(cloneNode(n), false),
          );
          base.metrics.nodes = advice.metrics?.nodes ?? base.metrics.nodes;
          return advice.target && available() ? advice : null;
        };
        const visibleL = ordinaryVisibleL;
        // A small late proof, not a second unbounded beam. Only complete-layer
        // alternatives at the incumbent's horizon may enter. Extensions stay within
        // the original seven literal-known-piece envelope and residual budget.
        const alternatives = orderContinuations(
          ordinaryAllocationSeeds.filter(
            (n) => admissible(n) && scoringReplacement(n, best, best).allowed,
          ),
        ).slice(0, 4);
        telemetry.candidates = alternatives.length;
        const completedAllocations = [];
        for (const alternative of alternatives) {
          if (!available()) break;
          const children = extend(alternative);
          if (!children) {
            telemetry.reason = 'candidate-extension-unknown';
            return finish(incumbent);
          }
          const starts = orderContinuations(
            children.filter((n) => {
              const p = n.path.at(-1),
                piece = placedResource(alternative.resources, p.witness);
              return (
                p.event.type === 'S' &&
                !p.event.lines &&
                p.event.cells.every(([x]) => x >= 4 && x <= 6) &&
                ordinaryLeftS.some((s) => s.sId === piece?.id) &&
                n.resources.pendingCenter.some(
                  (c) => c.family === 'SL' && c.rootId === piece.id,
                ) &&
                supportedCenterPattern(n.assessment.structure.center)
              );
            }),
          );
          for (const start of starts) {
            if (!available()) break;
            const proof = M.repair(start.state, start.resources, {
              notches: start.notches,
              depth: Math.max(0, 7 - start.path.length),
              maxNodes: Math.max(0, limit - base.metrics.nodes),
              deadline,
              now,
              acceptStep: stepAllowed,
            });
            base.metrics.nodes += proof.visited;
            if (proof.valid !== true) {
              telemetry.unfinished += Number(proof.valid === null);
              telemetry.reason =
                proof.valid === null
                  ? 'SL-completion-proof-unknown'
                  : 'SL-completion-proof-rejected';
              continue;
            }
            let candidate = start;
            for (const step of proof.path ?? []) {
              if (
                !candidate ||
                !available() ||
                base.metrics.nodes + step.witness.length > limit
              ) {
                candidate = null;
                break;
              }
              base.metrics.nodes += step.witness.length;
              const replay = R.replay(candidate.state, step.witness);
              if (
                !replay.valid ||
                replay.events.length !== 1 ||
                JSON.stringify(replay.events[0]) !==
                  JSON.stringify(step.event) ||
                stateKey(replay.state) !== stateKey(step.state)
              ) {
                candidate = null;
                break;
              }
              candidate = append(candidate, {
                ...step,
                state: replay.state,
                event: replay.events[0],
              });
            }
            if (
              !candidate ||
              candidate.path.length > 7 ||
              !candidate.slAllocation.paid.some(
                (p) =>
                  visibleL.has(p.lId) &&
                  ordinaryLeftS.some((s) => s.sId === p.sId),
              ) ||
              candidate.resources.pendingCenter.length
            )
              continue;
            if (publicDrawHorizon(literal, candidate.path, summary))
              completedAllocations.push(candidate);
          }
        }
        // Rank whole completed allocations, not their shorter pre-S prefixes. This
        // avoids choosing a worse Left arrangement merely because its first inputs
        // were cheaper before the common S/L completion was included.
        telemetry.completedCandidates = completedAllocations.length;
        for (const candidate of orderContinuations(completedAllocations)) {
          if (!available()) break;
          const draw = publicDrawHorizon(literal, candidate.path, summary);
          if (!draw) continue;
          // Certify the strongest exact-prefix reference at the same used inventory.
          // A failed/unfinished reference cannot be replaced by an easier opponent.
          let layer = [best];
          for (
            let depth = best.path.length;
            depth < candidate.path.length;
            depth++
          ) {
            const next = [];
            for (const n of layer) {
              const children = extend(n);
              telemetry.referenceScans++;
              if (!children) {
                telemetry.reason = 'reference-extension-unknown';
                return finish(incumbent);
              }
              next.push(...children);
            }
            const used = new Set(draw.placed);
            layer = orderContinuations(
              next.filter((n) => {
                const d = publicDrawHorizon(literal, n.path, summary);
                return d && d.placed.every((id) => used.has(id));
              }),
            ).slice(0, 8);
            if (!layer.length) break;
          }
          const sameInventory = (d) =>
            d &&
            JSON.stringify({
              placed: d.placed.slice().sort((a, b) => a - b),
              active: d.active,
              hold: d.hold,
              queue: d.queue,
              drawn: d.drawn,
            }) ===
              JSON.stringify({
                placed: draw.placed.slice().sort((a, b) => a - b),
                active: draw.active,
                hold: draw.hold,
                queue: draw.queue,
                drawn: draw.drawn,
              });
          const references = orderContinuations(
            layer.filter(
              (n) =>
                n.path.length === candidate.path.length &&
                sameInventory(publicDrawHorizon(literal, n.path, summary)),
            ),
          );
          const reference = references[0];
          if (!reference) {
            telemetry.reason = 'no-equal-inventory-reference';
            continue;
          }
          const referenceAdvice = certify(reference);
          if (!referenceAdvice) {
            telemetry.reason = 'reference-certificate-unavailable';
            return finish(incumbent);
          }
          const candidateAdvice = certify(candidate);
          if (!candidateAdvice) {
            telemetry.reason = 'candidate-certificate-unavailable';
            return finish(incumbent);
          }
          const comparison = ordinarySAllocationComparison(
            candidate,
            reference,
            {
              candidateDraw: draw,
              referenceDraw: publicDrawHorizon(
                literal,
                reference.path,
                summary,
              ),
              original: best,
              initialResources: initial.resources,
            },
          );
          telemetry.comparisons.push(comparison);
          telemetry.reason = comparison.reason;
          if (!comparison.allowed) continue;
          telemetry.selected = true;
          telemetry.candidatePrefix = prefix(candidate);
          telemetry.referencePrefix = prefix(reference);
          telemetry.comparison = comparison;
          telemetry.referenceAdmission = admission(referenceAdvice);
          telemetry.candidateAdmission = admission(candidateAdvice);
          // Finish the old selection first. Optional tail work may never replace
          // this private, fully checked result by the earlier S-Left incumbent.
          if (options.disableVisibleSLTail) return finish(candidateAdvice);
          const remaining = [
              candidate.resources.active,
              candidate.resources.hold,
              ...candidate.resources.queue,
            ].filter(Boolean),
            io = remaining.filter((p) => 'IO'.includes(p.type));
          if (
            io.length < 1 ||
            io.length > 2 ||
            !io.some((p) => p.type === 'O') ||
            io.some((p) => !Number.isInteger(p.id) || p.id <= 0) ||
            remaining.some((p) => !'IOTZ'.includes(p.type)) ||
            candidate.path.length + io.length > 7
          )
            return finish(candidateAdvice);
          const tailStart = base.metrics.nodes,
            tail = {
              attempted: true,
              selected: false,
              reason: 'no-certified-tail-gain',
              nodes: 0,
              prefixLimit: 4,
              width: 2,
              prefixes: [],
              priorAdmission: admission(candidateAdvice),
              priorPrefix: prefix(candidate),
              literalTailIds: io.map((p) => p.id),
              scope:
                'same paid SL and literal I/O tail; strongest bounded exact-prefix extension; selected SL fallback on unknown',
            };
          telemetry.visibleTail = tail;
          const tailFinish = (result) => {
            tail.nodes = base.metrics.nodes - tailStart;
            return finish(result);
          };
          const inventory = (d) =>
            d &&
            JSON.stringify({
              placed: d.placed.slice().sort((a, b) => a - b),
              active: d.active,
              hold: d.hold,
              queue: d.queue,
              drawn: d.drawn,
            });
          const startingInventory = inventory(draw),
            paid = (n) =>
              JSON.stringify(
                n.slAllocation.paid
                  .map((p) => [p.sId, p.lId])
                  .sort((a, b) => a[0] - b[0] || a[1] - b[1]),
              );
          const seen = new Set([nodeKey(candidate)]),
            tailPrefixes = [candidate];
          let compatiblePrefixCount = 1;
          for (const n of orderContinuations(completedAllocations)) {
            const key = nodeKey(n);
            if (
              seen.has(key) ||
              n.path.length !== candidate.path.length ||
              inventory(publicDrawHorizon(literal, n.path, summary)) !==
                startingInventory ||
              paid(n) !== paid(candidate)
            )
              continue;
            seen.add(key);
            compatiblePrefixCount++;
            if (tailPrefixes.length < 4) tailPrefixes.push(n);
          }
          tail.compatiblePrefixes = compatiblePrefixCount;
          tail.retainedPrefixes = tailPrefixes.length;
          tail.omittedPrefixes = compatiblePrefixCount - tailPrefixes.length;
          const tailIds = new Set(io.map((p) => p.id)),
            tailEndpoints = [];
          for (const start of tailPrefixes) {
            if (!available()) {
              tail.reason = 'tail-budget-unknown';
              return tailFinish(candidateAdvice);
            }
            const prefixAdmission =
              start === candidate ? candidateAdvice : certify(start);
            if (!prefixAdmission) {
              tail.reason = 'tail-prefix-certificate-unavailable';
              return tailFinish(candidateAdvice);
            }
            const record = {
              prefix: prefix(start),
              prefixAdmission: admission(prefixAdmission),
              startNodes: base.metrics.nodes,
              layers: [],
            };
            tail.prefixes.push(record);
            let layer = [start];
            for (let depth = 0; depth < io.length; depth++) {
              const next = [];
              for (const n of layer) {
                const children = extend(n);
                if (!children) {
                  tail.reason = 'tail-extension-unknown';
                  return tailFinish(candidateAdvice);
                }
                // Never hide an actual scoring competitor by declaring its T/Z outside
                // this I/O comparison. Decline the optional stage instead.
                if (
                  children.some(
                    (v) =>
                      v.path.at(-1).event.lines &&
                      !tailIds.has(
                        placedResource(n.resources, v.path.at(-1).witness)?.id,
                      ),
                  )
                ) {
                  tail.reason = 'tail-competing-score';
                  return tailFinish(candidateAdvice);
                }
                next.push(
                  ...children.filter((v) =>
                    tailIds.has(
                      placedResource(n.resources, v.path.at(-1).witness)?.id,
                    ),
                  ),
                );
              }
              const unique = new Map();
              for (const n of next.sort(compareSLTail)) {
                const key = nodeKey(n);
                if (!unique.has(key)) unique.set(key, n);
              }
              record.layers.push({
                nodes: base.metrics.nodes,
                generated: next.length,
                distinct: unique.size,
                retained: Math.min(2, unique.size),
              });
              layer = [...unique.values()].slice(0, 2);
              if (!layer.length) break;
            }
            if (!layer.length) {
              tail.reason = 'tail-no-compatible-extension';
              return tailFinish(candidateAdvice);
            }
            // Entry qualification can change the structural band. Resolve every
            // retained final endpoint before ordering; unknown is not a low score.
            const ordered = qualifiedSLTailOrder(layer, (n) => {
              if (!available()) return false;
              if (!n.qualified) qualify([n]);
              return (
                n.qualified &&
                n.assessment.right.entry?.status !== 'unresolved-budget'
              );
            });
            if (!ordered) {
              tail.reason = 'tail-qualification-unknown';
              return tailFinish(candidateAdvice);
            }
            record.qualifiedEndpoints = ordered.length;
            record.endpointOrder = ordered.map((n) => ({
              prefix: prefix(n),
              rank: n.rank.slice(),
              leftScore: n.assessment.leftContext?.score,
              centerContinuity: n.centerContinuity,
              structuralScore: n.structuralScore,
              entry: n.assessment.right.entry ?? null,
            }));
            // Certify the strongest bounded endpoint, never an easier weaker one.
            const endpoint = ordered[0];
            record.endNodes = base.metrics.nodes;
            record.endpointPrefix = prefix(endpoint);
            record.draw = publicDrawHorizon(literal, endpoint.path, summary);
            tailEndpoints.push({ node: endpoint, record });
          }
          const tailReference = tailEndpoints[0],
            choice = tailEndpoints
              .slice(1)
              .sort((a, b) => compareSLTail(a.node, b.node))[0];
          if (!choice) {
            tail.reason = 'tail-no-competing-prefix';
            return tailFinish(candidateAdvice);
          }
          // Certify only the strongest bounded reference and challenger. A failed
          // strongest certificate never causes selection of an easier weaker one.
          tailReference.advice = certify(tailReference.node);
          if (!tailReference.advice) {
            tail.reason = 'tail-reference-certificate-unavailable';
            return tailFinish(candidateAdvice);
          }
          choice.advice = certify(choice.node);
          if (!choice.advice) {
            tail.reason = 'tail-candidate-certificate-unavailable';
            return tailFinish(candidateAdvice);
          }
          tail.referencePrefix = prefix(tailReference.node);
          tail.referenceAdmission = admission(tailReference.advice);
          tailReference.record.endpointAdmission = admission(
            tailReference.advice,
          );
          choice.record.endpointAdmission = admission(choice.advice);
          const result = visibleSLTailComparison(
            choice.node,
            tailReference.node,
            {
              candidateDraw: publicDrawHorizon(
                literal,
                choice.node.path,
                summary,
              ),
              referenceDraw: publicDrawHorizon(
                literal,
                tailReference.node.path,
                summary,
              ),
              original: candidate,
              initialResources: initial.resources,
            },
          );
          tail.comparison = result;
          tail.reason = result.reason;
          if (!result.allowed) return tailFinish(candidateAdvice);
          tail.selected = true;
          tail.candidatePrefix = prefix(choice.node);
          tail.candidateAdmission = admission(choice.advice);
          // Keep the original S-allocation comparison describing its real five-lock
          // proof; the selected seven-lock admission is separately replayable here.
          return tailFinish(choice.advice);
        }
        return finish(incumbent);
      }
      // An S already on the board needs surrounding allocation, not another S
      // bonus. Keep its actual L payment last so the existing Center goal retains
      // the whole finite route, including an intervening canonical score.
      const pendingSL = ordinaryRootResources.pendingCenter.filter(
          (p) => p.family === 'SL',
        ),
        pendingPair =
          pendingSL.length === 1 &&
          pendingSL[0].rootId > 0 &&
          !pendingSL[0].lost
            ? best.slAllocation?.paid.find(
                (p) =>
                  p.sId === pendingSL[0].rootId && ordinaryVisibleL.has(p.lId),
              )
            : null;
      if (
        !options.disablePendingSLAllocation &&
        pendingPair &&
        ordinaryRootResources.pendingCenter.length === 1 &&
        !ordinaryLeftS.length &&
        options.openingPhase === false &&
        resourceSupplied(raw, options) &&
        resourceAvailable(raw, options) &&
        options.allowHold !== false &&
        !options.commitment &&
        !options.constructionPrevious &&
        !commitment &&
        !cleanupCommitment &&
        best.path.length >= 2 &&
        options[supportedSLAdmission]
      ) {
        const prefix = (n) =>
          n.path.map((p) => ({
            witness: p.witness.slice(),
            event: clone(p.event),
            resultContext: context(p.state),
          }));
        const admission = (a) => ({
          continuation: clone(a.continuation),
          evidence: clone(a.evidence),
          assessment: clone(a.assessment),
        });
        const horizon = Math.min(7, best.path.length + 2),
          seedDepth = best.path.length - 1;
        const incumbent = options[supportedSLAdmission](
          describeNode(cloneNode(best)),
        );
        base.metrics.nodes = incumbent.metrics?.nodes ?? base.metrics.nodes;
        if (!incumbent.target) return incumbent;
        const startNodes = base.metrics.nodes,
          optionalLimit = Math.min(limit, startNodes + 18000);
        const telemetry = {
          attempted: true,
          selected: false,
          reason: 'no-certified-surrounding-gain',
          nodes: 0,
          startNodes,
          nodeLimit: optionalLimit,
          nodeCap: 18000,
          prefixLimit: 2,
          width: 2,
          horizon,
          seedDepth,
          unfinished: 0,
          enumerations: 0,
          prefixes: [],
          comparisons: [],
          pendingPair: clone(pendingPair),
          resourceAvailability: summary.availability,
          incumbentPrefix: prefix(best),
          incumbentAdmission: admission(incumbent),
          scope:
            'existing observed pending SL; actual L goal last; strongest bounded exact-incumbent extension; equal literal final inventory/accounting; exact incumbent on unknown',
        };
        const finish = (result) => {
          telemetry.nodes = base.metrics.nodes - startNodes;
          result.metrics = {
            ...result.metrics,
            nodes: base.metrics.nodes,
            elapsedMs: Date.now() - started,
            pendingSLAllocation: telemetry,
          };
          return result;
        };
        const available = () =>
          now() < deadline && base.metrics.nodes < optionalLimit;
        const admissible = (n) =>
          n.notchValid &&
          !n.cycleDebt &&
          certifiedCavities(n) &&
          n.assessment.maxHeight < 20 &&
          n.assessment.regionalSupport;
        const live = (n) =>
          n.resources.pendingCenter.length === 1 &&
          n.resources.pendingCenter.some(
            (p) => p.family === 'SL' && p.rootId === pendingPair.sId && !p.lost,
          ) &&
          [n.resources.active, n.resources.hold, ...n.resources.queue].some(
            (p) => p?.id === pendingPair.lId,
          ) &&
          !n.slAllocation.paid.length &&
          !n.slAllocation.left.length;
        const inventory = (d) =>
          d &&
          JSON.stringify({
            placed: d.placed.slice().sort((a, b) => a - b),
            drawn: d.drawn,
            active: d.active,
            hold: d.hold,
            queue: d.queue,
          });
        const seeds = completedSLLayers
          .flat()
          .filter(
            (n) =>
              n.path.length === seedDepth &&
              admissible(n) &&
              live(n) &&
              n.path.every((p) => !['S', 'L'].includes(p.event.type)) &&
              publicDrawHorizon(literal, n.path, summary),
          );
        const uniqueSeeds = [
            ...new Map(seeds.map((n) => [nodeKey(n), n])).values(),
          ],
          starts = diversify(uniqueSeeds, 2).map(cloneNode);
        telemetry.eligiblePrefixes = uniqueSeeds.length;
        telemetry.retainedPrefixes = starts.length;
        telemetry.omittedPrefixes = uniqueSeeds.length - starts.length;
        if (!starts.length) {
          telemetry.reason = 'no-completed-pending-prefix';
          return finish(incumbent);
        }
        const policyCache = new Map(),
          flags = (state) => {
            const key = stateKey(state);
            if (!policyCache.has(key))
              policyCache.set(key, policyWitnesses(state));
            return policyCache.get(key);
          };
        const extend = (n, candidate, used = null) => {
          if (!available()) return null;
          const e = R.placements(n.state, {
            allowHold: true,
            deadline,
            now,
            maxNodes: Math.max(0, optionalLimit - base.metrics.nodes),
          });
          base.metrics.nodes += e.visited;
          telemetry.enumerations++;
          if (!e.complete) {
            telemetry.unfinished++;
            return null;
          }
          const children = [];
          for (const p of e.placements) {
            if (!available()) {
              telemetry.unfinished++;
              return null;
            }
            if (
              !S.canonicalClear(p.event) ||
              p.event.topOut ||
              !ordinaryRightEligible(p.event) ||
              !ordinaryCenterEligible(n.state, p, n.notches)
            )
              continue;
            const piece = placedResource(n.resources, p.witness);
            if (!piece || piece.id <= 0 || (used && !used.has(piece.id)))
              continue;
            if (
              candidate &&
              (p.event.type === 'S' ||
                (p.event.type === 'L' &&
                  (n.path.length + 1 !== horizon ||
                    piece.id !== pendingPair.lId)))
            )
              continue;
            const child = nodeFor(
              { ...p, ...flags(n.state) },
              n,
              initial,
              n.rootIndex,
              readAssessment,
            );
            if (
              !admissible(child) ||
              !publicDrawHorizon(literal, child.path, summary)
            )
              continue;
            if (candidate) {
              if (child.path.length < horizon && !live(child)) continue;
              if (
                child.path.length === horizon &&
                (p.event.type !== 'L' ||
                  piece.id !== pendingPair.lId ||
                  child.resources.pendingCenter.length ||
                  !child.slAllocation.paid.some(
                    (pair) =>
                      pair.sId === pendingPair.sId &&
                      pair.lId === pendingPair.lId,
                  ))
              )
                continue;
            }
            children.push(child);
          }
          return children;
        };
        const endpointRecord = (n) => ({
          prefix: prefix(n),
          rank: n.rank.slice(),
          leftContext: clone(n.assessment.leftContext),
          leftScore: n.assessment.leftContext?.score,
          structuralScore: n.structuralScore,
          centerContinuity: n.centerContinuity,
          entry: clone(n.assessment.right.entry ?? null),
          draw: publicDrawHorizon(literal, n.path, summary),
          resourceBinding: M.allocationBinding(n.resources),
        });
        const boundedLayer = (nodes, final) => {
          // Deduplication merges the same physical/resource endpoint, whose entry
          // qualification is identical. Never truncate distinct FINAL endpoints by
          // optimistic rank: every compatible one is qualified before ordering.
          const unique = new Map();
          for (const n of nodes.sort(compareSLTail)) {
            const key = nodeKey(n);
            if (!unique.has(key)) unique.set(key, n);
          }
          const distinct = [...unique.values()],
            ordered = final ? qualifyAll(distinct) : distinct;
          return ordered
            ? {
                layer: ordered.slice(0, 2),
                distinct: unique.size,
                ...(final
                  ? {
                      qualified: ordered.length,
                      endpointOrder: ordered.map(endpointRecord),
                    }
                  : {}),
              }
            : null;
        };
        const grow = (start, candidate, used = null, compatibleEnd = null) => {
          const record = {
            kind: candidate ? 'challenger' : 'exact-incumbent-reference',
            prefix: prefix(start),
            layers: [],
          };
          telemetry.prefixes.push(record);
          let layer = [start];
          for (let depth = start.path.length; depth < horizon; depth++) {
            const next = [];
            for (const n of layer) {
              const children = extend(n, candidate, used);
              if (!children) return null;
              next.push(...children);
            }
            const final = depth + 1 === horizon,
              compatible =
                final && compatibleEnd ? next.filter(compatibleEnd) : next,
              selected = boundedLayer(compatible, final);
            if (!selected) {
              telemetry.reason = candidate
                ? 'candidate-qualification-unknown'
                : 'reference-qualification-unknown';
              return null;
            }
            layer = selected.layer;
            record.layers.push({
              depth: depth + 1,
              generated: next.length,
              compatible: compatible.length,
              distinct: selected.distinct,
              retained: layer.length,
              ...(final
                ? {
                    qualified: selected.qualified,
                    endpointOrder: selected.endpointOrder,
                  }
                : {}),
            });
            if (!layer.length) break;
          }
          return layer.filter((n) => n.path.length === horizon);
        };
        const qualifyAll = (nodes) =>
          qualifiedSLTailOrder(nodes, (n) => {
            if (!available()) return false;
            if (!n.qualified) qualify([n], optionalLimit);
            return (
              n.qualified &&
              n.assessment.right.entry?.status !== 'unresolved-budget' &&
              available()
            );
          });
        const certify = (n) => {
          if (!available()) return null;
          const previousLimit = screeningLimit;
          screeningLimit = optionalLimit;
          let checked;
          try {
            checked = certifyContinuation(n);
          } finally {
            screeningLimit = previousLimit;
          }
          if (!checked || !available()) return null;
          const result = options[supportedSLAdmission](
            describeNode(cloneNode(n), false),
            optionalLimit,
          );
          base.metrics.nodes = result.metrics?.nodes ?? base.metrics.nodes;
          return result.target && available() ? result : null;
        };
        const endpoints = [];
        for (const start of starts) {
          const found = grow(start, true);
          if (!found) {
            if (telemetry.reason !== 'candidate-qualification-unknown')
              telemetry.reason = 'candidate-extension-unknown';
            return finish(incumbent);
          }
          endpoints.push(...found);
        }
        if (!endpoints.length) {
          telemetry.reason = 'no-complete-goal-last-endpoint';
          return finish(incumbent);
        }
        const ordered = qualifyAll(endpoints);
        if (!ordered) {
          telemetry.reason = 'candidate-qualification-unknown';
          return finish(incumbent);
        }
        // Pick once from the declared bounded pool. Neither a failed strongest
        // candidate nor a missing matching reference authorizes an easier opponent.
        const candidate = ordered[0],
          candidateDraw = publicDrawHorizon(literal, candidate.path, summary);
        telemetry.candidateOrder = ordered.map(endpointRecord);
        const sameEndpointClass = (n) =>
          inventory(publicDrawHorizon(literal, n.path, summary)) ===
            inventory(candidateDraw) &&
          M.allocationBinding(n.resources) ===
            M.allocationBinding(candidate.resources);
        const referenceEndpoints = grow(
          cloneNode(best),
          false,
          new Set(candidateDraw.placed),
          sameEndpointClass,
        );
        if (!referenceEndpoints) {
          if (telemetry.reason !== 'reference-qualification-unknown')
            telemetry.reason = 'reference-extension-unknown';
          return finish(incumbent);
        }
        const compatible = referenceEndpoints.filter(sameEndpointClass);
        if (!compatible.length) {
          telemetry.reason = 'no-equal-inventory-reference';
          return finish(incumbent);
        }
        const references = qualifyAll(compatible);
        if (!references) {
          telemetry.reason = 'reference-qualification-unknown';
          return finish(incumbent);
        }
        const reference = references[0];
        telemetry.referenceOrder = references.map(endpointRecord);
        telemetry.referencePrefix = prefix(reference);
        telemetry.candidatePrefix = prefix(candidate);
        const referenceAdvice = certify(reference);
        if (!referenceAdvice) {
          telemetry.reason = 'reference-certificate-unavailable';
          return finish(incumbent);
        }
        telemetry.referenceAdmission = admission(referenceAdvice);
        const candidateAdvice = certify(candidate);
        if (!candidateAdvice) {
          telemetry.reason = 'candidate-certificate-unavailable';
          return finish(incumbent);
        }
        telemetry.candidateAdmission = admission(candidateAdvice);
        const comparison = pendingSLAllocationComparison(candidate, reference, {
          candidateDraw,
          referenceDraw: publicDrawHorizon(literal, reference.path, summary),
          original: best,
          initialResources: ordinaryRootResources,
        });
        telemetry.comparisons.push(comparison);
        telemetry.comparison = comparison;
        telemetry.reason = comparison.reason;
        if (!comparison.allowed) return finish(incumbent);
        telemetry.selected = true;
        return finish(candidateAdvice);
      }
      // Compare a genuinely executable S/L allocation only after the unchanged
      // filler incumbent has passed the final boundary. This is not a beam bonus,
      // a new ordinary admission rule, or permission to postpone an existing goal.
      const literalResource = resourceRoot(raw, options),
        visibleLIds = new Set(
          [
            literalResource.active,
            literalResource.hold,
            ...literalResource.queue,
          ]
            .filter(
              (p) => p?.type === 'L' && Number.isInteger(p.id) && p.id > 0,
            )
            .map((p) => p.id),
        );
      if (
        !options.disableSupportedSLPreference &&
        resourceSupplied(raw, options) &&
        resourceAvailable(raw, options) &&
        options.openingPhase === false &&
        options.allowHold !== false &&
        !options.commitment &&
        !options.constructionPrevious &&
        !commitment &&
        !cleanupCommitment &&
        !resourceGoal(best.path) &&
        [literal.active?.type, literal.hold].includes('S') &&
        visibleLIds.size &&
        options[supportedSLAdmission]
      ) {
        const prefix = (n) =>
          n.path.map((p) => ({
            witness: p.witness.slice(),
            event: clone(p.event),
            resultContext: context(p.state),
          }));
        const startNodes = base.metrics.nodes,
          preference = {
            comparisons: [],
            reason: 'no-admissible-paid-pair',
            attempted: true,
            selected: false,
            checked: 0,
            proofs: 0,
            unfinishedProofs: 0,
            nodes: 0,
            retainedDepths: completedSLLayers
              .map((layer) => layer[0]?.path.length)
              .filter(Number.isInteger),
            repairProofLocks: 0,
            resourceAvailability: summary.availability,
            incumbentPrefix: prefix(best),
            scope:
              'late actual visible S/L payment versus certified equal-lock/equal-public-draw incumbent; strict Left or actual-score gain; exact incumbent on tie/unknown',
          };
        const incumbent = options[supportedSLAdmission](
          describeNode(cloneNode(best)),
        );
        base.metrics.nodes = incumbent.metrics?.nodes ?? base.metrics.nodes;
        if (!incumbent.target) return incumbent;
        best.continuationChecked = true;
        const admission = (a) => ({
          continuation: clone(a.continuation),
          evidence: clone(a.evidence),
          assessment: clone(a.assessment),
        });
        preference.incumbentAdmission = admission(incumbent);
        const finish = (result) => {
          preference.nodes = base.metrics.nodes - startNodes;
          result.metrics = {
            ...result.metrics,
            nodes: base.metrics.nodes,
            elapsedMs: Date.now() - started,
            supportedSLPreference: preference,
          };
          return result;
        };
        const policyCache = new Map(),
          flags = (before) => {
            const key = JSON.stringify(observe(before));
            if (!policyCache.has(key))
              policyCache.set(key, policyWitnesses(before));
            return policyCache.get(key);
          };
        // Restrict this newly preferred finite path, never the ordinary fallback.
        // Otherwise a Center pair could hide an unrelated unsupported Right filler.
        const acceptStep = (before, p, notches) => {
          if (
            !S.canonicalClear(p.event) ||
            p.event.topOut ||
            !ordinaryRightEligible(p.event) ||
            !ordinaryCenterEligible(before, p, notches)
          )
            return false;
          const transition = S.transition(
            before,
            { ...p, ...flags(before) },
            undefined,
            { notches },
          );
          if (
            transition.cycleViolations.length ||
            readAssessment(p.state.board).maxHeight >= 20
          )
            return false;
          if (!p.event.lines && p.event.cells.some(([x]) => x >= 7))
            return (
              (p.event.type === 'I' &&
                transition.allocation === 'quad-preparation') ||
              (p.event.type === 'Z' &&
                transition.allocation === 'right-cap-preparation')
            );
          return true;
        };
        const placed = (resource, witness) => {
          let active = resource.active,
            hold = resource.hold,
            queue = resource.queue.slice();
          for (const action of witness)
            if (action === 'HOLD') {
              if (hold) {
                const prior = active;
                active = hold;
                hold = prior;
              } else {
                hold = active;
                active = queue.shift() ?? null;
              }
            }
          return active;
        };
        const cellKey = (cells) =>
          JSON.stringify(
            cells.slice().sort(([x, y], [u, v]) => x - u || y - v),
          );
        const pairFacts = (path) => {
          if (
            !path.length ||
            path[0].event.type !== 'S' ||
            path[0].event.lines ||
            !path[0].event.cells.every(([x]) => x >= 4 && x <= 6)
          )
            return null;
          let state = s,
            resource = initial.resources,
            notches = initial.notches,
            reservation = null,
            firstS = null,
            paidL = null,
            paymentLock = null;
          for (const [i, p] of path.entries()) {
            if (!acceptStep(state, p, notches)) return null;
            const piece = placed(resource, p.witness);
            if (!piece || piece.type !== p.event.type) return null;
            const pending =
              reservation &&
              resource.pendingCenter.find(
                (c) => c.rootId === reservation.rootId && c.family === 'SL',
              );
            const completion =
              pending &&
              p.event.type === 'L' &&
              p.event.lines === 0 &&
              pending.alternatives.some(
                (c) =>
                  c.piece === 'L' &&
                  cellKey(c.cells) === cellKey(p.event.cells),
              ) &&
              S.geometry(state.board, { notches }).center.completions.some(
                (c) =>
                  c.piece === 'L' &&
                  c.patternSupport === 'reference-supported' &&
                  c.resultStatus === 'level' &&
                  cellKey(c.cells) === cellKey(p.event.cells),
              );
            const next = M.step(state, p, resource);
            if (next.violations.length) return null;
            const phase = S.advanceNotches(state.board, p, notches);
            if (!phase.valid) return null;
            if (i === 0) {
              reservation = next.pendingCenter.find(
                (c) =>
                  c.rootId === piece.id &&
                  c.family === 'SL' &&
                  !resource.pendingCenter.some(
                    (old) => old.rootId === c.rootId,
                  ),
              );
              if (
                !reservation ||
                !Number.isInteger(piece.id) ||
                piece.id <= 0 ||
                !supportedCenterPattern(
                  S.geometry(p.state.board, { notches: phase.pattern }).center,
                )
              )
                return null;
              firstS = { id: piece.id, bag: piece.bag };
            }
            if (completion) {
              if (!visibleLIds.has(piece.id)) return null;
              paidL = { id: piece.id, bag: piece.bag };
              paymentLock = i + 1;
            }
            resource = next;
            state = p.state;
            notches = phase.pattern;
          }
          return {
            firstS,
            paidL,
            paymentLock,
            reservation: reservation.rootId,
            pending: resource.pendingCenter.some(
              (c) => c.rootId === reservation.rootId,
            ),
            endpointSupported:
              supportedCenterPattern(
                S.geometry(state.board, { notches }).center,
              ) &&
              S.geometry(state.board, { notches }).center.status === 'level',
          };
        };
        const alternatives = [];
        for (const n of new Set(completedSLLayers.flat())) {
          if (now() >= deadline || base.metrics.nodes >= limit) break;
          if (
            n.cycleDebt === 0 &&
            n.notchValid &&
            certifiedCavities(n) &&
            n.assessment.maxHeight < 20 &&
            n.assessment.regionalSupport &&
            pairFacts(n.path)
          )
            alternatives.push(n);
        }
        // Prefer already paid candidates so speculative long repair cannot hide a
        // directly comparable complete-layer pair. No weight changes ordinary search.
        alternatives.sort(
          (a, b) =>
            Number(Boolean(pairFacts(b.path)?.paidL)) -
              Number(Boolean(pairFacts(a.path)?.paidL)) ||
            Math.abs(a.path.length - best.path.length) -
              Math.abs(b.path.length - best.path.length) ||
            compareConstruction(a, b),
        );
        preference.candidates = alternatives.length;
        for (const n of alternatives) {
          if (now() >= deadline || base.metrics.nodes >= limit) break;
          // No caller flag can waive repair grammar. The optional callback only
          // rejects steps which violate actual cap/cleanup or this finite Right role.
          const proof = M.repair(n.state, n.resources, {
            notches: n.notches,
            depth: 4,
            maxNodes: Math.max(0, limit - base.metrics.nodes),
            deadline,
            now,
            acceptStep,
          });
          base.metrics.nodes += proof.visited;
          preference.proofs++;
          preference.lastProofStatus = proof.status;
          preference.unfinishedProofs += Number(proof.valid === null);
          if (proof.valid !== true) {
            preference.reason =
              proof.valid === null
                ? 'optional-repair-unknown'
                : 'optional-repair-rejected';
            continue;
          }
          const repair = proof.path || [];
          if (n.path.length + repair.length > 7) continue;
          let completed = n;
          for (const step of repair) {
            if (
              now() >= deadline ||
              base.metrics.nodes + step.witness.length > limit
            ) {
              completed = null;
              break;
            }
            base.metrics.nodes += step.witness.length;
            const r = R.replay(completed.state, step.witness);
            if (
              !r.valid ||
              r.events.length !== 1 ||
              JSON.stringify(r.events[0]) !== JSON.stringify(step.event) ||
              stateKey(r.state) !== stateKey(step.state)
            ) {
              completed = null;
              break;
            }
            completed = nodeFor(
              {
                state: r.state,
                event: r.events[0],
                target: r.events[0].target,
                witness: step.witness.slice(),
                hold: step.witness.includes('HOLD'),
                holdCount: holdCount(step),
                ...flags(completed.state),
              },
              completed,
              initial,
              n.rootIndex,
              readAssessment,
            );
            if (
              completed.cycleDebt ||
              !completed.notchValid ||
              completed.assessment.maxHeight >= 20
            ) {
              completed = null;
              break;
            }
          }
          const paid = completed && pairFacts(completed.path);
          if (
            !paid?.paidL ||
            paid.pending ||
            !paid.endpointSupported ||
            !certifiedCavities(completed) ||
            !completed.assessment.regionalSupport
          )
            continue;
          // A shorter paid pair needs an already searched exact-prefix descendant;
          // never pad it or truncate the incumbent to manufacture equal horizons.
          if (completed.path.length < best.path.length) {
            const descendants = completedSLLayers
              .flat()
              .filter(
                (v) =>
                  v.path.length === best.path.length &&
                  exactAllocationPrefix(v, completed),
              );
            completed = orderContinuations(descendants)[0] ?? null;
            if (!completed) {
              preference.reason = 'missing-paid-candidate-descendant';
              preference.comparisons.push({
                allowed: false,
                reason: preference.reason,
                candidateHorizon: paid.paymentLock,
                referenceHorizon: best.path.length,
              });
              return finish(incumbent);
            }
          }
          const facts = pairFacts(completed.path),
            candidateDraw = publicDrawHorizon(literal, completed.path, summary);
          if (!facts?.paidL || facts.pending || !facts.endpointSupported)
            continue;
          const referenceCandidates =
            completed.path.length === best.path.length
              ? [best]
              : completedSLLayers
                  .flat()
                  .filter(
                    (v) =>
                      v.path.length === completed.path.length &&
                      exactAllocationPrefix(v, best),
                  );
          // Do not filter away unproved safety/entry/resource facts before choosing
          // the strongest compatible reference. Its unknown proof cannot authorize
          // substitution of an easier, weaker opponent.
          const compatible = referenceCandidates.filter((v) => {
            const draw = publicDrawHorizon(literal, v.path, summary);
            return (
              candidateDraw &&
              draw &&
              candidateDraw.draws === draw.draws &&
              JSON.stringify(candidateDraw.drawn) === JSON.stringify(draw.drawn)
            );
          });
          if (!compatible.length) {
            preference.reason = referenceCandidates.length
              ? 'unequal-or-unknown-public-draw-horizon'
              : 'missing-equal-horizon-reference';
            preference.comparisons.push({
              allowed: false,
              reason: preference.reason,
              candidateHorizon: completed.path.length,
              referenceHorizon: best.path.length,
              candidateDraw,
              referenceDraws: referenceCandidates.map((v) =>
                publicDrawHorizon(literal, v.path, summary),
              ),
            });
            return finish(incumbent);
          }
          const reference = certifyStrongestAllocation(
            compatible,
            (reference) => {
              preference.referencePrefix = prefix(reference);
              preference.referenceSource =
                reference === best
                  ? 'exact-incumbent'
                  : 'completed-layer-exact-prefix-descendant';
              if (reference === best)
                preference.referenceAdmission = admission(incumbent);
              if (now() >= deadline || base.metrics.nodes >= limit) {
                preference.reason = 'optional-comparison-budget';
                return false;
              }
              // The exact incumbent already passed final admission. A descendant needs
              // every ordinary certificate under the original residual request budget.
              if (reference !== best) {
                if (!reference.qualified) qualify([reference]);
                if (
                  !reference.qualified ||
                  reference.assessment.right.entry?.status ===
                    'unresolved-budget' ||
                  reference.cycleDebt ||
                  !reference.notchValid ||
                  !certifiedCavities(reference) ||
                  !certifyContinuation(reference)
                ) {
                  preference.reason = 'reference-certificate-unavailable';
                  preference.comparisons.push({
                    allowed: false,
                    reason: preference.reason,
                    candidateHorizon: completed.path.length,
                    referenceHorizon: reference.path.length,
                  });
                  return false;
                }
                const admitted = options[supportedSLAdmission](
                  describeNode(cloneNode(reference), false),
                );
                base.metrics.nodes =
                  admitted.metrics?.nodes ?? base.metrics.nodes;
                if (
                  !admitted.target ||
                  now() >= deadline ||
                  base.metrics.nodes > limit
                ) {
                  preference.reason = 'reference-final-admission-unavailable';
                  return false;
                }
                preference.referenceAdmission = admission(admitted);
              }
              return true;
            },
          );
          if (!reference) return finish(incumbent);
          if (!completed.qualified) qualify([completed]);
          if (
            !completed.qualified ||
            completed.assessment.right.entry?.status === 'unresolved-budget' ||
            !certifyContinuation(completed)
          ) {
            preference.reason = 'candidate-certificate-unavailable';
            preference.comparisons.push({
              allowed: false,
              reason: preference.reason,
              candidateHorizon: completed.path.length,
              referenceHorizon: reference.path.length,
            });
            return finish(incumbent);
          }
          const comparison = supportedSLComparison(completed, reference, {
            candidateDraw,
            referenceDraw: publicDrawHorizon(literal, reference.path, summary),
            original: best,
            initialResources: initial.resources,
          });
          preference.comparisons.push(comparison);
          preference.reason = comparison.reason;
          preference.checked++;
          if (!comparison.allowed) continue;
          const candidate = options[supportedSLAdmission](
            describeNode(cloneNode(completed), false),
          );
          base.metrics.nodes = candidate.metrics?.nodes ?? base.metrics.nodes;
          if (
            candidate.target &&
            now() < deadline &&
            base.metrics.nodes <= limit
          ) {
            preference.selected = true;
            preference.comparison = comparison;
            preference.repairProofLocks = repair.length;
            preference.firstS = facts.firstS;
            preference.paidL = facts.paidL;
            preference.paymentLock = facts.paymentLock;
            return finish(candidate);
          }
          preference.reason = 'candidate-final-admission-unavailable';
          return finish(incumbent);
        }
        return finish(incumbent);
      }
      return describeNode(best);
      function describeNode(best, retained = best === commitment) {
        const first = best.path[0],
          verified = R.replay(s, first.witness);
        if (!verified.valid)
          return {
            ...base,
            status: 'invalid-witness',
            reason:
              'The suggested input sequence failed validation, so it is not shown.',
          };
        const tsdAt = best.path.findIndex(
          (p) => p.event.spin === 'full' && p.event.lines === 2,
        );
        const facts = first.structuralEvidence;
        // Describe the selected executed sequence, not the union of hypothetical
        // pieces that could complete different center surfaces. Pair order matters.
        const orderedPartner = S.CENTER_PAIRS[first.event.type];
        const centerOnly = (p) =>
          p.event.cells.every(([x]) => x >= 4 && x <= 6);
        const cellKey = (cells) =>
          JSON.stringify(
            cells.slice().sort(([ax, ay], [bx, by]) => ax - bx || ay - by),
          );

        if (
          centerOnly(first) &&
          first.event.lines === 0 &&
          orderedPartner &&
          facts.structure?.center.patternSupport === 'reference-supported'
        ) {
          for (let i = 1; i < best.path.length; i++) {
            const next = best.path[i];
            if (next.event.lines !== 0) break;
            if (next.event.cells.some(([x]) => x >= 4 && x <= 6)) {
              const completion = facts.structure.center.completions.find(
                (c) =>
                  S.centerPairCompletion(first.event.type, c) &&
                  c.resultStatus === 'level' &&
                  c.patternSupport === 'reference-supported' &&
                  cellKey(c.cells) === cellKey(next.event.cells),
              );
              if (
                centerOnly(next) &&
                next.event.type === orderedPartner &&
                completion
              ) {
                facts.pairProgress = {
                  ...facts.pairProgress,
                  orderedPieces: [first.event.type, orderedPartner],
                  step: 1,
                  status: 'completed-in-checked-prefix',
                  completionLock: i + 1,
                };
                next.structuralEvidence.pairFamily = S.centerPairFamily(
                  first.event.type,
                  orderedPartner,
                );
                next.structuralEvidence.pairProgress = {
                  orderedPieces: [first.event.type, orderedPartner],
                  step: 2,
                  status: 'completed',
                  preparationCells: first.event.cells,
                  completionCells: next.event.cells,
                };
              }
              break;
            }
          }
        }
        const preparationProof =
          preparation &&
          preparation.path.every(
            (p, i) =>
              best.path[i] &&
              p.event.type === best.path[i].event.type &&
              p.event.lines === best.path[i].event.lines &&
              p.event.spin === best.path[i].event.spin &&
              JSON.stringify(p.state.board) ===
                JSON.stringify(best.path[i].state.board) &&
              p.state.hold === best.path[i].state.hold &&
              JSON.stringify(p.state.queue) ===
                JSON.stringify(best.path[i].state.queue),
          )
            ? {
                kind: preparationKind,
                locks: preparation.path.length,
                claim:
                  'Executed preparation preserves an available T for a checked double.',
              }
            : null;
        if (usage) {
          usage.families.earlyCapFallback.selected = Number(
            fallbackMetrics.selected,
          );
          usage.families.visibleCyclePreparation.selected = Number(
            Boolean(
              preparationProof && preparationKind !== 'visible-I-Z-held-T',
            ),
          );
          usage.selected = {
            path: fallbackMetrics.selected
              ? 'early-cap-fallback'
              : retained
                ? 'retained-commitment'
                : preparationProof
                  ? 'preparation:' + preparationKind
                  : 'ordinary',
            locks: best.path.length,
            rank: best.rank.slice(),
          };
        }
        const presentation = advicePresentation(best.path, best.assessment);
        const described = {
          ...base,
          status: 'recommended-with-verified-prefix',
          target: first.target,
          hold: first.hold,
          holdCount: holdCount(first),
          witness: first.witness,
          ...presentation,
          continuation: best.path.map((p) => ({
            target: p.target,
            hold: p.hold,
            holdCount: holdCount(p),
            witness: p.witness,
            event: p.event,
            resultContext: context(p.state),
            structuralEvidence: p.structuralEvidence,
          })),
          evidence: {
            pendingLSelection: best.pendingLSelection ?? null,
            resetSelection: resetDecision,
            strategy: 'canonical-right-ST',
            cycleResources: cycleResources(best.path),
            commitmentRetained: retained,
            futureNotches: best.notches,
            preparationProof,
            cycleDebt: best.cycleDebt,
            cavityRepair: {
              status: 'verified-prefix-repaired',
              outstandingCells: best.cavityDebt,
            },
            clearPolicy: 'right-region full T-spin doubles and I tetrises only',
            verifiedLocks: best.path.length,
            tsdAt: tsdAt >= 0 ? tsdAt + 1 : null,
            knownPieceHorizon: s.queue.length + 1,
            rootEnumerationComplete: root.complete,
            budgetExhausted:
              stopped ||
              Boolean(
                base.metrics.proofScheduling?.unfinished ||
                base.metrics.proofScheduling?.budgetStops,
              ),
            searchIncomplete: Boolean(
              base.metrics.proofScheduling?.unfinished ||
              base.metrics.proofScheduling?.budgetStops,
            ),
            informationBoundary: !best.state.active,
            initialSealed: initial.sealed,
            endpointSealed: best.assessment.sealed,
            regionalSupport: best.assessment.regionalSupport,
            channel: best.assessment.channel,
            endpointTEntry:
              best.assessment.right.entry?.status ?? 'not-established',
            unresolvedObligations: best.assessment.obligations,
            structuralScore: best.structuralScore,
            structuralRank: best.rank,
            structure: best.assessment.structure,
            dependencyDebt: best.dependencyDebt,
            claim:
              'Finite executable prefix; endpoint estimates are not a sustainability guarantee.',
          },
          assessment: best.assessment,
        };
        if (best.pendingLSelection) pendingLSelections.add(described);
        return described;
      }
    }
    function plan(raw, options = {}) {
      return withLookupDiagnostics(raw, () =>
        queryRequest(() => planRequest(raw, options)),
      );
    }
    function queryRequest(run) {
      const execute = () => {
        if (!R.withQueries) return run();
        return R.withQueries(() => {
          const result = run();
          result.metrics = { ...result.metrics, queries: R.queryMetrics() };
          return result;
        });
      };
      return R.withCoachNoClear ? R.withCoachNoClear(execute) : execute();
    }
    // A height-risk trigger permits consideration; it does not revoke an actual
    // public scoring proof or a checked repair that removes the deficit.
    function resetOrdinaryPreference(
      raw,
      advice,
      summary,
      retained,
      options,
      tracker,
      allowFreshRepair = false,
    ) {
      if (
        !advice?.target ||
        advice.evidence?.strategy === 'reset-coach' ||
        advice.recommendation?.kind === 'risky'
      )
        return null;
      let state = observe(raw),
        tsd = false;
      for (const step of advice.continuation || []) {
        if (options.allowHold === false && step.witness?.includes('HOLD'))
          return null;
        const cost = step.witness?.length || 0;
        if (
          options.now() >= options.deadline ||
          tracker.nodes + cost > options.maxNodes
        )
          return null;
        tracker.nodes += cost;
        const replay = R.replay(state, step.witness);
        if (!replay.valid || replay.events.length !== 1) return null;
        const event = replay.events[0];
        if (event.type === 'T' && !(event.lines === 2 && event.spin === 'full'))
          return null;
        if (event.type === 'T') tsd = true;
        state = replay.state;
      }
      if (tsd) return { kind: 'certified-visible-TSD', retained };
      // A fresh one-lock repair can wait when it keeps the currently
      // available T in Hold and closes both deficits. This is not a proof of
      // T-spin access, nor permission to displace a saved commitment.
      const freshRepair =
        allowFreshRepair &&
        advice.continuation?.length === 1 &&
        advice.continuation[0].event?.lines === 0 &&
        (raw.active?.type === 'T' || raw.hold === 'T') &&
        state.hold === 'T';
      const after =
        retained || freshRepair ? Reset.consider(state, summary) : null;
      return after?.status === 'ordinary-preferred' &&
        after.deficit?.left === 0 &&
        after.deficit?.center === 0
        ? {
            kind: retained ? 'retained-support-repair' : 'fresh-support-repair',
            retained,
            afterDeficit: after.deficit,
          }
        : null;
    }
    function resetDispatch(raw, options = {}) {
      if (options.openingPhase === true) return null;
      const summary = resourceSummary(raw, options),
        decision = Reset.consider(raw, summary);
      if (summary.reset?.status === 'active') return Reset.plan(raw, options);
      if (!['candidate', 'active'].includes(decision.status)) return null;
      if (decision.status === 'active') return Reset.plan(raw, options);
      const now = options.now || (() => Date.now()),
        began = now(),
        deadline =
          options.deadline ??
          (options.timeMs === undefined ? Infinity : began + options.timeMs),
        limit = options.maxNodes ?? 45000;
      // Reserve 20% of nodes and one third of the available time for Reset. This
      // is a bounded pre-entry comparison, never a new budget or hidden future.
      const ordinaryLimit = Math.floor(limit * 0.8),
        ordinaryDeadline = Number.isFinite(deadline)
          ? Math.min(deadline, began + (Math.max(0, deadline - began) * 2) / 3)
          : Infinity,
        tracker = { nodes: 0 };
      const probe = {
          ...options,
          now,
          deadline: ordinaryDeadline,
          maxNodes: ordinaryLimit,
        },
        saved = options.commitment?.advice || options.previous;
      const finish = (result, preference = null) => ({
        ...result,
        metrics: {
          ...result.metrics,
          nodes: tracker.nodes,
          elapsedMs: now() - began,
          resetOrdinaryProbe: {
            nodes: ordinaryUsed,
            limit: ordinaryLimit,
            budgetExhausted: ordinaryExhausted,
            selected: Boolean(preference),
            preference,
          },
        },
        evidence: {
          ...result.evidence,
          ...(preference
            ? {
                resetConsideration: {
                  ...decision,
                  status: 'ordinary-proof-preferred',
                  preference,
                },
              }
            : {}),
        },
      });
      let ordinaryUsed = 0,
        ordinaryExhausted = false;
      if (
        saved?.evidence?.strategy !== 'reset-coach' &&
        saved?.target &&
        now() < ordinaryDeadline &&
        ordinaryLimit > 0
      ) {
        const retained = revalidate(raw, saved, {
          ...probe,
          budgetTracker: tracker,
        });
        const preference =
          retained &&
          resetOrdinaryPreference(raw, retained, summary, true, probe, tracker);
        ordinaryUsed = tracker.nodes;
        if (preference) return finish(retained, preference);
      }
      const freshBegan = now();
      if (freshBegan < ordinaryDeadline && tracker.nodes < ordinaryLimit) {
        // Reserve time as well as nodes for the literal verification. A
        // cooperative search stop must not consume its verifier's whole slice.
        const verifyMs = Number.isFinite(ordinaryDeadline)
          ? Math.min(50, (ordinaryDeadline - freshBegan) * 0.05)
          : 0;
        const ordinary = ordinaryPlanRequest(raw, {
          ...probe,
          [resetScoringExtension]: true,
          deadline: ordinaryDeadline - verifyMs,
          maxNodes: Math.max(0, ordinaryLimit - tracker.nodes - 256),
        });
        tracker.nodes += ordinary.metrics?.nodes || 0;
        ordinaryExhausted =
          Boolean(ordinary.evidence?.budgetExhausted) ||
          ordinary.status === 'budget-exhausted';
        const preference = resetOrdinaryPreference(
          raw,
          ordinary,
          summary,
          false,
          probe,
          tracker,
          !saved?.target,
        );
        ordinaryUsed = tracker.nodes;
        if (preference) return finish(ordinary, preference);
      }
      ordinaryExhausted =
        ordinaryExhausted ||
        now() >= ordinaryDeadline ||
        tracker.nodes >= ordinaryLimit;
      const reset = Reset.plan(raw, {
        ...options,
        now,
        deadline,
        maxNodes: Math.max(0, limit - tracker.nodes),
      });
      tracker.nodes += reset.metrics?.nodes || 0;
      return finish(reset);
    }
    function planRequest(raw, options = {}) {
      let state;
      try {
        state = observe(raw);
      } catch {
        return planCore(raw, options);
      }
      if (
        R.validate(state).length ||
        (state.bag && B.validate(state.bag).length)
      )
        return planCore(raw, options);
      try {
        options = prepareResourceOptions(state, options);
      } catch (error) {
        return unavailableResources(raw, error.message);
      }
      if (!resourceAvailable(state, options))
        return unavailableResources(raw, resourceInput(state, options).reason);
      const reset = resetDispatch(raw, options);
      return reset || ordinaryPlanRequest(raw, options);
    }
    function ordinaryPlanRequest(raw, options = {}) {
      options = {
        ...options,
        [resourceRepairCache]: new Map(),
        [pendingLHint]:
          options.previous?.evidence?.pendingLStage ??
          options.commitment?.advice?.evidence?.pendingLStage ??
          options.pendingLHint,
      };
      const now = options.now || (() => Date.now()),
        deadline =
          options.deadline ??
          (options.timeMs === undefined ? Infinity : now() + options.timeMs);
      // Only this synchronous invocation can reuse its own fully checked ordinary
      // fallback. Serialized evidence, caller callbacks and imported advice carry
      // no authority. The exact returned object AND continuation remain bound.
      let ordinaryFallback = null,
        ordinarySignature = null,
        retainedFallback = null,
        retainedSignature = null,
        openingRepairFallback = null,
        openingRepairSignature = null,
        maintenanceFallback = null,
        maintenanceSignature = null,
        capRepair = null,
        repairBinding = null,
        capCycle = null,
        cycleBinding = null;
      const signature = (r) =>
        JSON.stringify([observe(raw), { ...r, metrics: undefined }]);
      const capAdmissions = new WeakMap(),
        capSignature = (r) =>
          JSON.stringify([
            observe(raw),
            resourceBinding(raw, options),
            options.patternHistory ?? null,
            { ...r, metrics: undefined },
          ]);
      const admitRightCap = (candidate) => {
        const checked = finalCheck(candidate);
        if (!checked?.target) return checked;
        const result = clone(checked);
        capAdmissions.set(result, capSignature(result));
        return result;
      };
      const slAdmissions = new WeakMap(),
        slSignature = (r) =>
          JSON.stringify([
            observe(raw),
            resourceBinding(raw, options),
            options.patternHistory ?? null,
            { ...r, metrics: undefined },
          ]);
      const admitSupportedSL = (candidate, nodeLimit) => {
        const checked = finalCheck(candidate, nodeLimit);
        if (!checked?.target) return checked;
        const result = clone(checked);
        slAdmissions.set(result, slSignature(result));
        return result;
      };
      const contourAdmissions = new WeakSet();
      const admitContour = (candidate, nodeLimit, proofDeadline) => {
        const checked = finalCheck(candidate, nodeLimit, proofDeadline);
        if (checked?.target) contourAdmissions.add(checked);
        return checked;
      };
      const doubles = new Map();
      let wellProof = null,
        wellBinding = null,
        wellColumn = null;
      function verticalLeft(route) {
        const first = route.continuation[0]?.event;
        if (first?.type !== 'I' || first.lines) return null;
        const x = first.cells[0][0];
        return x < 4 && first.cells.every(([col]) => col === x) ? x : null;
      }
      function wellDepth(route, x) {
        const h = route.assessment.heights;
        return Math.min(x ? h[x - 1] : Infinity, h[x + 1]) - h[x];
      }
      function paysLeftWell(route) {
        const x = verticalLeft(route);
        if (x === null || wellDepth(route, x) >= 3) return null;
        return leftWellColumn(observe(raw).board, route.continuation[0].event);
      }
      const admitMaintenance = (candidate) => {
        const checked = finalCheck(candidate);
        if (checked?.target) {
          maintenanceFallback = clone(checked);
          maintenanceSignature = signature(maintenanceFallback);
          // Only this invocation can save a checked repair after the cap.
          // A J landing is credited by identity and cells in leftRepairStep.
          if (options[supportedMaintenanceOnly]) {
            const path = checked.continuation,
              resources = checked.evidence?.resourceObligations;
            if (
              path[0]?.structuralEvidence?.allocation ===
                'right-cap-preparation' &&
              path[1]?.structuralEvidence?.leftRepair &&
              path
                .slice(1)
                .every(
                  (p) =>
                    p.structuralEvidence?.allocation === 'left-filler' &&
                    !p.event.lines,
                ) &&
              checked.assessment?.right?.entry?.status ===
                'reachable-if-T-available' &&
              resources?.status === 'checked' &&
              resources.extraZ === 'available' &&
              [
                'pendingCenter',
                'hangingS',
                'hangingL',
                'unclassifiedS',
                'unclassifiedL',
              ].every((k) => resources[k]?.length === 0)
            ) {
              capRepair = maintenanceFallback;
              repairBinding = capSignature(capRepair);
            }
          }
          // A fresh handoff can already have a checked Z cap and full double
          // before the ordinary beam reaches its last completed depth.
          if (
            options[supportedMaintenanceOnly] &&
            !capCycle &&
            checked.evidence?.preparationProof?.kind ===
              'visible-cycle-T-conservation' &&
            checked.evidence.resourceObligations?.status === 'checked' &&
            checked.evidence.resourceObligations.extraZ === 'available' &&
            checked.evidence.cycleResources?.tsds &&
            checked.continuation[0]?.structuralEvidence?.allocation ===
              'right-cap-preparation'
          ) {
            capCycle = maintenanceFallback;
            cycleBinding = capSignature(capCycle);
          }
          // Retain the latest fully checked double that pays a Left well
          // without needing a second filler I or another Center partner.
          const cycle = checked.evidence?.cycleResources;
          if (
            !options[supportedMaintenanceOnly] &&
            options.openingPhase === false &&
            !options.previous &&
            !options.commitment &&
            !options.constructionPrevious &&
            checked.evidence?.strategy === 'canonical-right-ST' &&
            checked.evidence.resourceObligations?.status === 'checked' &&
            checked.evidence.resourceObligations.pendingCenter?.length === 0 &&
            cycle?.tsds &&
            cycle.quads === 0 &&
            cycle.iFillers === 1
          ) {
            const paid = paysLeftWell(checked);
            if (paid !== null) {
              wellColumn = paid;
              wellProof = maintenanceFallback;
              wellBinding = capSignature(wellProof);
            }
          }
        }
        // Only a full admission from this call can narrow a later commitment.
        // A search layer or an imported certificate cannot supply this proof.
        const resources = checked?.evidence?.resourceObligations;
        if (
          checked?.target &&
          !options.commitment &&
          !options.previous &&
          !options.constructionPrevious &&
          !options[supportedMaintenanceOnly] &&
          !options[resetScoringExtension] &&
          options.openingPhase === false &&
          checked.evidence?.strategy === 'canonical-right-ST' &&
          checked.evidence.cycleResources?.tsds &&
          !checked.evidence.pendingLStage &&
          resources?.status === 'checked' &&
          [
            'pendingCenter',
            'hangingS',
            'hangingL',
            'unclassifiedS',
            'unclassifiedL',
          ].every((k) => resources[k]?.length === 0)
        )
          doubles.set(checked.continuation.length, {
            advice: maintenanceFallback,
            binding: capSignature(maintenanceFallback),
          });
        return checked;
      };
      const admitOpeningRepair = (candidate, nodeLimit, proofDeadline) => {
        const checked = finalCheck(candidate, nodeLimit, proofDeadline);
        if (checked?.target && checked.metrics.nodes <= nodeLimit) {
          openingRepairFallback = clone(checked);
          openingRepairSignature = capSignature(openingRepairFallback);
        }
        return checked;
      };
      const normalOpeningDecision = () => {
        const result = plan(raw, {
          ...options,
          deadline,
          disableSourceScoring: true,
          openingSource: null,
        });
        ordinaryFallback = result;
        ordinarySignature = JSON.stringify([
          observe(raw),
          { ...result, metrics: undefined },
        ]);
        return result;
      };
      const sameOrdinary = () =>
        ordinaryFallback &&
        ordinarySignature ===
          JSON.stringify([
            observe(raw),
            { ...ordinaryFallback, metrics: undefined },
          ]);
      const sameRetained = () =>
        retainedFallback &&
        retainedSignature ===
          JSON.stringify([
            observe(raw),
            { ...retainedFallback, metrics: undefined },
          ]);
      // Only an internal producer can register a fallback, and registration itself
      // performs the full final boundary check within this request's shared budget.
      const checkOpeningFallback = (candidate) => {
        const checked = finalCheck(candidate);
        if (checked?.target) {
          retainedFallback = checked;
          retainedSignature = JSON.stringify([
            observe(raw),
            { ...checked, metrics: undefined },
          ]);
        }
        return checked;
      };
      let handoffResult = null;
      const result = planCore(raw, {
        ...options,
        deadline,
        normalOpeningDecision,
        checkOpeningFallback,
        admitOpeningRepair,
        admitMaintenance,
        [contourRouteAdmission]: admitContour,
        [rightCapAdmission]: admitRightCap,
        [supportedSLAdmission]: admitSupportedSL,
        [openingHandoffBoundary]: (candidate) => {
          handoffResult = candidate;
        },
      });
      // Only the actual opening producer in this invocation can carry its boundary
      // into outer final admission. Imported/copied phase labels cannot opt into it.
      if (result === handoffResult && resourceAvailable(raw, options)) {
        const marked = Provider.projectHandoff(resourceInput(raw, options));
        options = Provider.withOptions(observe(raw), {
          ...options,
          resourceInput: marked,
          resource: Provider.startRoute(marked, { horizon: 14 }),
        });
      }
      if (
        contourAdmissions.has(result) ||
        (result === ordinaryFallback && sameOrdinary()) ||
        (result === retainedFallback && sameRetained()) ||
        (capAdmissions.has(result) &&
          capAdmissions.get(result) === capSignature(result)) ||
        (slAdmissions.has(result) &&
          slAdmissions.get(result) === slSignature(result))
      )
        return result;
      const checked = finalCheck(result);
      if (
        !checked?.target &&
        openingRepairFallback &&
        capSignature(openingRepairFallback) === openingRepairSignature
      ) {
        // A failed final admission for a different route cannot erase an Opening
        // repair already admitted against this exact incoming request. Do not
        // give a hypothetical post-clear handoff authority over that repair.
        const repair = openingRepairFallback,
          metrics = { ...checked.metrics },
          usage = metrics.usage;
        for (const name of [
          'visibleClosure',
          'allocationCompletion',
          'tieExtension',
        ])
          if (metrics[name]?.selected)
            metrics[name] = { ...metrics[name], selected: false };
        return {
          ...repair,
          metrics: {
            ...metrics,
            certifiedHorizon: repair.continuation.length,
            openingAllocation: {
              ...checked.metrics?.openingAllocation,
              selectedRank: repair.metrics.openingAllocation?.selectedRank,
            },
            repairRetained: true,
            openingRepairFallback: { selected: true },
            ...(usage
              ? {
                  usage: {
                    ...usage,
                    selected: repair.metrics.usage?.selected ?? null,
                    families: Object.fromEntries(
                      Object.entries(usage.families).map(([name, family]) => [
                        name,
                        'selected' in family
                          ? {
                              ...family,
                              selected: Number(name === 'retainedRepair'),
                            }
                          : family,
                      ]),
                    ),
                  },
                }
              : {}),
          },
          evidence: {
            ...repair.evidence,
            budgetExhausted: checked.status === 'budget-exhausted',
            searchIncomplete: true,
          },
        };
      }
      if (
        !checked?.target &&
        maintenanceFallback &&
        signature(maintenanceFallback) === maintenanceSignature
      ) {
        // Only this invocation's admitted clone can survive later interrupted work.
        // Preserve actual spent nodes and search-depth completeness, not the old
        // incumbent's cheaper metrics. No imported certificate supplies authority.
        return {
          ...maintenanceFallback,
          metrics: {
            ...checked.metrics,
            ...(checked.metrics?.usage
              ? {
                  usage: {
                    ...checked.metrics.usage,
                    selected:
                      maintenanceFallback.metrics.usage?.selected ?? null,
                  },
                }
              : {}),
            firstCertified: result.metrics?.firstCertified,
            admissionAttempts: result.metrics?.admissionAttempts,
            admissionFailures: result.metrics?.admissionFailures,
            certifiedHorizon: maintenanceFallback.continuation.length,
            certifiedFallback: {
              selected: true,
              locks: maintenanceFallback.continuation.length,
            },
          },
          evidence: {
            ...maintenanceFallback.evidence,
            budgetExhausted:
              checked.status === 'budget-exhausted' ||
              Boolean(result.evidence?.budgetExhausted),
            searchIncomplete: true,
          },
        };
      }
      // Compare both rules against the original admission. A repair
      // requires the spare Z to be available, a cycle requires it spent.
      const repaired = keepLeftRepair(checked);
      const preferred = repaired === checked ? keepCapCycle(checked) : repaired;
      const chosen = preferred === checked ? beforeNewWait(checked) : preferred;
      // Only compare the original admission if no earlier selector changed it.
      const paid =
        chosen === checked && wellProof ? keepPaidWell(checked) : chosen;
      return handoffPreference(supportPreference(scoringPreference(paid)));
      function beforeNewWait(current) {
        const path = current?.continuation,
          stage = current?.evidence?.pendingLStage,
          resources = current?.evidence?.resourceObligations,
          saved = path && doubles.get(path.length - 2);
        if (
          !saved ||
          !current.target ||
          current.evidence.strategy !== 'canonical-right-ST' ||
          stage?.arrival !== 'not-established' ||
          !stage.publicDrawsExhausted ||
          stage.waiting?.length !== 0 ||
          resources?.status !== 'checked' ||
          resources.pendingCenter?.length !== 1
        )
          return current;
        const [debt] = resources.pendingCenter,
          earlier = saved.advice,
          filler = path.at(-2),
          setup = path.at(-1);
        // The scoring play and Hold choices are already certified. Spending
        // the last L as filler then staging a new S adds no clear or repair.
        // Let the next reveal inform those two moves. Never trim a longer
        // certificate. Reuse the entire earlier admission with its own inputs.
        if (
          !debt.created ||
          debt.family !== 'SL' ||
          debt.rootId !== stage.rootId ||
          resources.extraZ !== earlier.evidence.resourceObligations.extraZ ||
          filler.event.type !== 'L' ||
          filler.structuralEvidence?.allocation !== 'left-filler' ||
          setup.event.type !== 'S' ||
          setup.structuralEvidence?.allocation !==
            'center-partner-preparation' ||
          setup.structuralEvidence.pairFamily !== 'SL' ||
          [filler, setup].some(
            (p) =>
              p.event.lines ||
              p.structuralEvidence.leftRepair ||
              p.structuralEvidence.coveredRepair?.required ||
              p.structuralEvidence.hangingSAccommodation,
          ) ||
          !earlier.continuation.every(
            (p, i) =>
              holdCount(p) === holdCount(path[i]) &&
              JSON.stringify(p.event) === JSON.stringify(path[i].event) &&
              p.resultContext === path[i].resultContext,
          ) ||
          capSignature(earlier) !== saved.binding
        )
          return current;
        return chooseAdmission(current, earlier, 'protectedDouble');
      }
      function keepLeftRepair(current) {
        if (!capRepair || !current?.target) return current;
        const saved = capRepair.continuation,
          path = current.continuation,
          horizon = saved.length,
          cycle = current.evidence?.cycleResources;
        // Compare at the same draw frontier. The longer proof sends the
        // same J elsewhere and still owes a Center J at this boundary.
        // It really pays that debt later. The alternative keeps the Center
        // free and its scoring entrance accessible, without claiming a clear.
        if (
          current.evidence?.strategy !== 'canonical-right-ST' ||
          current.evidence.resourceObligations?.status !== 'checked' ||
          current.evidence.resourceObligations.extraZ !== 'available' ||
          !cycle?.tsds ||
          cycle.quads ||
          cycle.leftRepairs ||
          cycle.centerPreparations !== 1 ||
          cycle.centerCompletions !== 1 ||
          path.length <= horizon ||
          JSON.stringify(current.witness) !==
            JSON.stringify(capRepair.witness) ||
          !saved.every(
            (step, i) =>
              step.event.type === path[i].event.type &&
              holdCount(step) === holdCount(path[i]) &&
              !path[i].event.lines,
          ) ||
          !path
            .slice(0, horizon)
            .some(
              (p) =>
                p.structuralEvidence?.pairFamily === 'OJ' &&
                p.structuralEvidence.allocation ===
                  'center-partner-preparation',
            ) ||
          !path
            .slice(horizon)
            .some(
              (p) =>
                p.event.type === 'J' &&
                p.structuralEvidence?.allocation === 'center-completion',
            ) ||
          capSignature(capRepair) !== repairBinding
        )
          return current;
        return chooseAdmission(current, capRepair, 'protectedRepair');
      }
      function chooseAdmission(current, prior, key) {
        const horizon = prior.continuation.length;
        const metrics = {
          ...current.metrics,
          certifiedHorizon: horizon,
          [key]: {
            selected: true,
            proofWork: prior.metrics.nodes,
            chosen: horizon,
            alternative: current.continuation.length,
            total: current.metrics.nodes,
          },
        };
        if (metrics.usage) {
          const u = prior.metrics.usage;
          metrics.usage = {
            ...metrics.usage,
            selected: u?.selected ?? null,
            families: Object.fromEntries(
              Object.entries(metrics.usage.families).map(([k, v]) => [
                k,
                'selected' in v
                  ? { ...v, selected: u?.families[k]?.selected ?? 0 }
                  : v,
              ]),
            ),
          };
        }
        return {
          ...prior,
          metrics,
          evidence: {
            ...prior.evidence,
            searchIncomplete: current.evidence.searchIncomplete,
            budgetExhausted: current.evidence.budgetExhausted,
          },
        };
      }
      function keepCapCycle(current) {
        // Both plans start with the same cap. A deeper non-scoring route
        // can spend the spare Z in Center instead of saving it to rebuild
        // after the double. Protect only this invocation's admitted cycle.
        if (
          !capCycle ||
          !current?.target ||
          current.evidence?.strategy !== 'canonical-right-ST' ||
          current.evidence.resourceObligations?.status !== 'checked' ||
          current.evidence.resourceObligations.extraZ !== 'used' ||
          current.evidence.cycleResources?.lines !== 0 ||
          current.continuation.length <= capCycle.continuation.length ||
          JSON.stringify(current.witness) !==
            JSON.stringify(capCycle.witness) ||
          capSignature(capCycle) !== cycleBinding
        )
          return current;
        // Charge every explored node. Only the selected proof and its
        // presentation come from the earlier admission.
        const metrics = {
          ...current.metrics,
          certifiedHorizon: capCycle.continuation.length,
          protectedCycle: {
            selected: true,
            initialProofWork: capCycle.metrics.nodes,
            chosen: capCycle.continuation.length,
            alternative: current.continuation.length,
            total: current.metrics.nodes,
          },
        };
        if (metrics.usage) {
          const { families } = metrics.usage;
          metrics.usage = {
            ...metrics.usage,
            selected: capCycle.metrics.usage?.selected ?? null,
            families: {
              ...families,
              visibleCyclePreparation: {
                ...families.visibleCyclePreparation,
                selected: 1,
              },
            },
          };
        }
        return {
          ...capCycle,
          metrics,
          evidence: {
            ...capCycle.evidence,
            searchIncomplete: current.evidence.searchIncomplete,
            budgetExhausted: current.evidence.budgetExhausted,
          },
        };
      }
      function keepPaidWell(current) {
        // A longer certificate can consume both Is and leave the same
        // slot deep. Keep the earlier admission only for equal scoring.
        if (!current?.target) return current;
        const other = verticalLeft(current),
          cycle = current.evidence?.cycleResources;
        if (
          other === null ||
          other === wellColumn ||
          current.evidence?.strategy !== 'canonical-right-ST' ||
          current.evidence.resourceObligations?.status !== 'checked' ||
          cycle?.lines !== wellProof.evidence.cycleResources.lines ||
          cycle.tsds !== wellProof.evidence.cycleResources.tsds ||
          !(cycle.iFillers > 1) ||
          current.continuation.length <= wellProof.continuation.length ||
          wellDepth(current, wellColumn) < 3 ||
          capSignature(wellProof) !== wellBinding
        )
          return current;
        const metrics = {
          ...current.metrics,
          certifiedHorizon: wellProof.continuation.length,
          protectedWell: {
            selected: true,
            column: wellColumn,
            alternativeColumn: other,
            proofWork: wellProof.metrics.nodes,
            total: current.metrics.nodes,
            chosen: wellProof.continuation.length,
            alternative: current.continuation.length,
          },
        };
        if (metrics.usage)
          metrics.usage = {
            ...metrics.usage,
            selected: wellProof.metrics.usage?.selected ?? null,
          };
        return {
          ...wellProof,
          metrics,
          evidence: {
            ...wellProof.evidence,
            searchIncomplete: current.evidence.searchIncomplete,
            budgetExhausted: current.evidence.budgetExhausted,
          },
        };
      }
      function handoffPreference(incumbent) {
        // Only this invocation's opening producer can authorize the transition. The
        // fallback has already passed final admission against the marked ledger.
        // A serialized handoff label cannot opt into fresh planning or proof reuse.
        if (
          result !== handoffResult ||
          !incumbent?.target ||
          options.disableFreshHandoff ||
          incumbent.evidence?.openingHandoff?.recovery
        )
          return incumbent;
        const limit = options.maxNodes ?? 45000,
          spent = incumbent.metrics?.nodes || 0,
          remaining = Math.max(0, limit - spent),
          started = now();
        const telemetry = {
          attempted: false,
          selected: false,
          nodes: 0,
          remainingNodes: remaining,
          deadline: Number.isFinite(deadline) ? deadline : null,
          reason: 'shared-budget',
        };
        const finish = (chosen) => ({
          ...chosen,
          metrics: {
            ...chosen.metrics,
            nodes: spent + telemetry.nodes,
            elapsedMs:
              (incumbent.metrics?.elapsedMs || 0) +
              Math.max(0, now() - started),
            ...(incumbent.metrics?.usage
              ? {
                  usage: {
                    ...incumbent.metrics.usage,
                    selected: {
                      ...incumbent.metrics.usage.selected,
                      locks: chosen.continuation.length,
                    },
                  },
                }
              : {}),
            handoffWork: {
              ...incumbent.metrics?.handoffWork,
              fresh: telemetry,
            },
          },
        });
        if (!remaining || now() >= deadline) return finish(incumbent);
        telemetry.attempted = true;
        const fresh = supportedMaintenanceDecision(raw, {
          ...options,
          maxNodes: remaining,
          deadline,
          now,
        });
        telemetry.nodes = fresh.metrics?.nodes || 0;
        telemetry.status = fresh.status;
        if (fresh.metrics?.usage) telemetry.usage = fresh.metrics.usage;
        if (
          !fresh.target ||
          fresh.recommendation?.kind !== 'supported' ||
          fresh.evidence?.strategy === 'reset-coach' ||
          telemetry.nodes > remaining ||
          now() >= deadline
        ) {
          telemetry.reason = 'fresh-decision-unavailable';
          return finish(incumbent);
        }
        // This is a fresh decision, not a ranking claim against a short forecast.
        // Ordinary maintenance owns its priorities and exact finite repair goals.
        const handoff = {
          ...incumbent.evidence.openingHandoff,
          decision: 'fresh-supported-maintenance',
        };
        delete handoff.forecast;
        telemetry.selected = true;
        telemetry.reason = 'fresh-supported-maintenance';
        return finish({
          ...fresh,
          phase: 'maintenance',
          evidence: { ...fresh.evidence, openingHandoff: handoff },
          reason:
            (handoff.event
              ? 'Opening handoff checked after the clear. '
              : 'Opening handoff checked after observed allocation and quality completion. ') +
            fresh.reason,
        });
      }
      function scoringPreference(checked) {
        // This separate finite goal is considered only AFTER the ordinary incumbent
        // has passed final admission. Optional work cannot starve or revoke it.
        if (
          !checked?.target ||
          options.openingPhase !== false ||
          options.disableLeftScoringFoundation ||
          options.disableConstruction ||
          options.commitment ||
          options.constructionPrevious ||
          checked.evidence?.opening ||
          checked.evidence?.construction ||
          checked.evidence?.commitmentRetained ||
          !resourceSupplied(raw, options)
        )
          return checked;
        const goal = cycleResources(checked.continuation || []),
          first = checked.continuation?.[0];
        if (
          goal.tsds ||
          goal.quads ||
          goal.centerPreparations ||
          goal.centerCompletions ||
          goal.leftFoundations ||
          goal.leftRepairs ||
          goal.outstandingPocket !== 1 ||
          first?.event.type !== 'I' ||
          first.structuralEvidence?.allocation !== 'quad-preparation' ||
          !Y.scoringEligibility(raw, options)
        )
          return checked;
        const scoringSignature = (r) =>
          JSON.stringify([
            signature(r),
            resourceBinding(raw, options),
            options.patternHistory,
          ]);
        const incumbent = clone(checked),
          bound = scoringSignature(incumbent),
          limit = options.maxNodes ?? 45000,
          optionalStarted = now();
        let used = checked.metrics?.nodes || 0;
        const telemetry = {
          attempted: true,
          selected: false,
          nodes: 0,
          reason: 'not-certified',
          scope:
            'exact-visible-I-Left-Z-Right-TSD; prospective preparation only; existing cleanup and retained goals protected',
          incumbentPrefix: clone(incumbent.continuation),
          incumbentAdmission: {
            evidence: clone(incumbent.evidence),
            assessment: clone(incumbent.assessment),
          },
        };
        const finish = (result) => {
          telemetry.nodes = used - (checked.metrics?.nodes || 0);
          return {
            ...result,
            metrics: {
              ...result.metrics,
              nodes: used,
              elapsedMs:
                (checked.metrics?.elapsedMs || 0) +
                Math.max(0, now() - optionalStarted),
              leftScoringFoundation: telemetry,
            },
          };
        };
        const fallback = () =>
          scoringSignature(incumbent) === bound
            ? finish(incumbent)
            : {
                ...checked,
                target: null,
                witness: [],
                continuation: [],
                status: 'invalid-input',
                reason:
                  'The public request changed during optional scoring verification.',
                metrics: {
                  ...checked.metrics,
                  nodes: used,
                  certifiedHorizon: 0,
                },
              };
        if (now() >= deadline || used >= limit) {
          telemetry.reason = 'shared-budget';
          return fallback();
        }
        const found = Y.scoringSearch(observe(raw), {
          ...options,
          deadline,
          now,
          maxNodes: Math.max(0, limit - used),
        });
        used += found.visited;
        telemetry.reason = found.reason;
        if (!found.candidate || now() >= deadline || used >= limit)
          return fallback();
        found.candidate.obligationContext = Provider.exportActual(
          resourceInput(raw, options),
        );
        const tracker = { nodes: 0 },
          candidate = constructionAdvice(
            observe(raw),
            found.candidate,
            deadline,
            now,
            Math.max(0, limit - used),
            tracker,
            options,
          );
        used += tracker.nodes;
        if (!candidate || now() >= deadline || used >= limit) {
          telemetry.reason = 'construction-not-certified';
          return fallback();
        }
        const a = candidate.assessment,
          b = checked.assessment;
        if (
          a.maxHeight > b.maxHeight ||
          a.sealed > b.sealed ||
          a.leftSealed > b.leftSealed
        ) {
          telemetry.reason = 'endpoint-quality-regression';
          return fallback();
        }
        candidate.metrics = {
          ...incumbent.metrics,
          ...candidate.metrics,
          nodes: used,
          stageProofLocks: candidate.continuation.length,
        };
        const admitted = finalCheck(candidate);
        used = admitted.metrics?.nodes ?? used;
        if (!admitted.target || now() >= deadline || used > limit) {
          telemetry.reason =
            admitted.evidence?.resourceObligations?.reason ||
            'final-admission-unavailable';
          return fallback();
        }
        telemetry.selected = true;
        telemetry.reason = 'actual-scoring-row-foundation';
        telemetry.scoreLock = 3;
        telemetry.foundationCells = clone(
          candidate.continuation[0].structuralEvidence.scoringFoundation.cells,
        );
        return finish(admitted);
      }
      function supportPreference(checked) {
        // Optional work starts only after the unchanged ordinary result is fully
        // admitted. It cannot consume the incumbent's proof budget or revoke it.
        if (
          !checked?.target ||
          options.openingPhase !== false ||
          options.allowHold === false ||
          options.disableLeftSupport ||
          options.disableConstruction ||
          options.commitment ||
          options.constructionPrevious ||
          checked.evidence?.opening ||
          checked.evidence?.construction ||
          checked.evidence?.commitmentRetained
        )
          return checked;
        const goal = cycleResources(checked.continuation || []),
          first = checked.continuation?.[0];
        if (
          goal.tsds ||
          goal.quads ||
          goal.centerPreparations ||
          goal.centerCompletions ||
          goal.leftFoundations ||
          goal.leftRepairs ||
          goal.outstandingPocket !== 1 ||
          first?.event.type !== 'I' ||
          first.structuralEvidence?.allocation !== 'quad-preparation' ||
          !resourceSupplied(raw, options) ||
          !resourceKnown(raw, options) ||
          !Y.supportEligibility(raw)
        )
          return checked;
        const incumbent = clone(checked),
          bound = signature(incumbent),
          limit = options.maxNodes ?? 45000,
          optionalStarted = now();
        let used = checked.metrics?.nodes || 0;
        const telemetry = {
          attempted: true,
          selected: false,
          nodes: 0,
          scope:
            'finite-open-Left-support-with-actual-visible-Right-I-replacement',
          incumbentRightCells: clone(first.event.cells),
          incumbentFirst: {
            witness: first.witness.slice(),
            event: clone(first.event),
          },
        };
        const finish = (result) => {
          telemetry.nodes = used - (checked.metrics?.nodes || 0);
          return {
            ...result,
            metrics: {
              ...result.metrics,
              nodes: used,
              elapsedMs:
                (checked.metrics?.elapsedMs || 0) +
                Math.max(0, now() - optionalStarted),
              leftSupportPreference: telemetry,
            },
          };
        };
        const fallback = () =>
          signature(incumbent) === bound
            ? finish(incumbent)
            : {
                ...checked,
                target: null,
                witness: [],
                continuation: [],
                status: 'invalid-input',
                reason:
                  'The public request changed during optional support verification.',
                metrics: {
                  ...checked.metrics,
                  nodes: used,
                  certifiedHorizon: 0,
                },
              };
        if (now() >= deadline || used >= limit) return fallback();
        const found = Y.supportSearch(observe(raw), {
          deadline,
          now,
          maxNodes: Math.max(0, limit - used),
        });
        used += found.visited;
        if (!found.candidate || now() >= deadline || used >= limit)
          return fallback();
        found.candidate.obligationContext = Provider.exportActual(
          resourceInput(raw, options),
        );
        const tracker = { nodes: 0 },
          candidate = constructionAdvice(
            observe(raw),
            found.candidate,
            deadline,
            now,
            Math.max(0, limit - used),
            tracker,
            options,
          );
        used += tracker.nodes;
        const sameCells = (a, b) =>
          a.length === b.length &&
          a.every(([x, y]) => b.some(([u, v]) => x === u && y === v));
        if (
          !candidate ||
          !sameCells(
            candidate.continuation.at(-1).event.cells,
            first.event.cells,
          ) ||
          now() >= deadline ||
          used >= limit
        )
          return fallback();
        candidate.metrics = {
          ...incumbent.metrics,
          ...candidate.metrics,
          nodes: used,
          stageProofLocks: candidate.continuation.length,
        };
        const admitted = finalCheck(candidate);
        used = admitted.metrics?.nodes ?? used;
        if (!admitted.target || now() >= deadline || used > limit)
          return fallback();
        telemetry.selected = true;
        telemetry.locks = admitted.continuation.length;
        return finish(admitted);
      }
      function finalCheck(
        result,
        nodeLimit = options.maxNodes ?? 45000,
        proofDeadline = deadline,
      ) {
        if (!result?.target) return result;
        const pendingLSelected = pendingLSelections.has(result);
        const finalLimit = Math.min(options.maxNodes ?? 45000, nodeLimit);
        if (result.evidence?.opening) {
          const check = Provider.checkOpeningZPrefix(
            resourceInput(raw, options),
            result.continuation || [],
            {
              now,
              deadline: proofDeadline,
              maxNodes: Math.max(0, finalLimit - (result.metrics?.nodes || 0)),
            },
          );
          result = {
            ...result,
            metrics: {
              ...result.metrics,
              nodes: (result.metrics?.nodes || 0) + check.visited,
            },
          };
          if (!check.valid)
            return {
              ...result,
              status:
                check.reason === 'opening-Z-check-budget'
                  ? 'budget-exhausted'
                  : 'no-supported-continuation-found',
              target: null,
              witness: [],
              continuation: [],
              metrics: { ...result.metrics, certifiedHorizon: 0 },
              reason:
                'No opening continuation preserving the pending extra-Z allowance was verified.',
              evidence: {
                ...result.evidence,
                resourceObligations: {
                  status: 'rejected',
                  reason: check.reason,
                },
              },
            };
        }
        if (!result.evidence?.opening) {
          const resource = checkedResourceEndpoint(
            raw,
            result.continuation || [],
            constructionPolicyOptions(result, {
              ...options,
              deadline: proofDeadline,
              maxNodes: Math.max(0, finalLimit - (result.metrics?.nodes || 0)),
            }),
          );
          result = {
            ...result,
            metrics: {
              ...result.metrics,
              nodes: (result.metrics?.nodes || 0) + (resource.visited || 0),
              resourceProofNodes: resource.visited || 0,
            },
          };
          if (resource.repair?.waitingStage && !pendingLSelected)
            return {
              ...result,
              status: 'no-supported-continuation-found',
              target: null,
              witness: [],
              continuation: [],
              metrics: { ...result.metrics, certifiedHorizon: 0 },
              reason:
                'A safe pending-L wait was not selected by a completed same-horizon comparison.',
            };
          if (!resource.valid) {
            for (const name of [
              'sourceConstruction',
              'earlyCapFallback',
              'levelBaseReentry',
              'tieExtension',
            ])
              if (result.metrics[name])
                result.metrics[name] = {
                  ...result.metrics[name],
                  selected: false,
                };
            if (result.metrics.usage?.scope === 'maintenance')
              result.metrics.usage = {
                ...result.metrics.usage,
                selected: null,
                families: Object.fromEntries(
                  Object.entries(result.metrics.usage.families).map(
                    ([name, family]) => [
                      name,
                      'selected' in family
                        ? { ...family, selected: 0 }
                        : family,
                    ],
                  ),
                ),
              };
            return {
              ...result,
              status: 'no-supported-continuation-found',
              metrics: { ...result.metrics, certifiedHorizon: 0 },
              target: null,
              witness: [],
              continuation: [],
              reason:
                resource.reason === 'unresolved-covered-cells'
                  ? 'No supported restoration plan for the actual newly covered cells was verified.'
                  : 'No ordinary-midgame route preserving the observed T, Z and Center obligations was verified.',
              evidence: {
                ...result.evidence,
                ...(resource.coveredRepair
                  ? { coveredRepair: resource.coveredRepair }
                  : {}),
                resourceObligations: {
                  status: 'rejected',
                  reason: resource.reason,
                },
              },
            };
          }
          result = {
            ...result,
            reason:
              result.reason +
              (resource.checkedIExits.length
                ? ' A visible I has a checked exit from Left D, with headroom and no competing Right-I demand.'
                : '') +
              (resource.delayedDPlans.length
                ? ' A public Center completion followed by J Left has been checked for the D surface.'
                : '') +
              (resource.repair?.waitingStage
                ? ' The exact Center L target remains pending; the visible intervening pieces have a checked waiting route. L arrival is not yet established.'
                : ''),
            evidence: {
              ...result.evidence,
              pendingLStage: pendingLProof(resource.repair),
              resourceObligations: {
                status: 'checked',
                binding: M.rootBinding(resource.resource),
                delayedDPlans: resource.delayedDPlans,
                checkedIExits: resource.checkedIExits,
                ...resourceFacts(resource.resource),
              },
            },
          };
        }
        if (!result.evidence?.opening) {
          const repair = checkedCoveredRepair(
            raw,
            result.continuation || [],
            { ...options, deadline: proofDeadline },
            result.evidence?.coveredRepairPlan,
          );
          if (!repair)
            return {
              ...result,
              status: 'no-supported-continuation-found',
              target: null,
              witness: [],
              continuation: [],
              metrics: { ...result.metrics, certifiedHorizon: 0 },
              reason:
                'No supported restoration plan for the actual newly covered cells was verified.',
              evidence: {
                ...result.evidence,
                coveredRepair: { status: 'unresolved-covered-cells' },
              },
            };
          result = {
            ...result,
            continuation: repair.steps,
            evidence: {
              ...result.evidence,
              coveredRepair: repair.proof,
              coveredRepairPlan: result.evidence?.construction
                ? null
                : repair.plan,
            },
          };
        }
        const state = observe(raw),
          scoring = Boolean(result.evidence?.opening?.scoringPlan),
          replayUnits = scoring
            ? (result.continuation || []).reduce(
                (n, p) => n + p.witness.length,
                0,
              )
            : 0,
          used = result.metrics?.nodes || 0,
          limit = finalLimit;
        const canCheck =
          !scoring || (now() < proofDeadline && used + replayUnits <= limit);
        const check = canCheck
          ? A.prefix(state, result.continuation || [], {
              notches: H.resolve(state, options.patternHistory),
              deadline: proofDeadline,
              now,
              maxNodes: Math.max(0, limit - used - replayUnits),
            })
          : { reachable: null, visited: 0, status: 'unknown-access-budget' };
        const finalMetrics = {
          ...result.metrics,
          certifiedHorizon: 0,
          nodes: used + (canCheck ? replayUnits : 0) + (check?.visited || 0),
        };
        if (
          check?.reachable === true &&
          (!scoring || (now() < proofDeadline && finalMetrics.nodes <= limit))
        )
          return {
            ...result,
            evidence: { ...result.evidence, gapAccess: check },
            metrics: {
              ...finalMetrics,
              certifiedHorizon: result.continuation.length,
            },
          };
        // Failed experimental final validation cannot erase the unchanged ordinary
        // decision already proved in this exact invocation. Never trust copied flags.
        const checkedFallback = sameRetained()
          ? retainedFallback
          : sameOrdinary()
            ? ordinaryFallback
            : null;
        if (scoring && checkedFallback) {
          checkedFallback.metrics = {
            ...checkedFallback.metrics,
            nodes: finalMetrics.nodes,
            elapsedMs: finalMetrics.elapsedMs,
            sourceScoring: {
              ...finalMetrics.sourceScoring,
              selected: null,
              finalValidationFallback: true,
            },
          };
          return checkedFallback;
        }
        if (finalMetrics.sourceConstruction)
          finalMetrics.sourceConstruction.selected = false;
        if (
          finalMetrics.usage?.scope === 'opening' &&
          finalMetrics.usage.selected?.path === 'verified-source-pattern'
        ) {
          finalMetrics.usage.selected = null;
          if (finalMetrics.usage.families.sourcePattern)
            finalMetrics.usage.families.sourcePattern.selected = 0;
        }
        if (finalMetrics.earlyCapFallback)
          finalMetrics.earlyCapFallback.selected = false;
        if (finalMetrics.levelBaseReentry)
          finalMetrics.levelBaseReentry.selected = false;
        if (finalMetrics.tieExtension)
          finalMetrics.tieExtension.selected = false;
        if (finalMetrics.usage?.scope === 'maintenance') {
          finalMetrics.usage.selected = null;
          for (const family of Object.values(finalMetrics.usage.families))
            if ('selected' in family) family.selected = 0;
        }
        return {
          ...result,
          metrics: finalMetrics,
          status:
            check?.reachable === false
              ? 'no-supported-continuation-found'
              : 'budget-exhausted',
          target: null,
          witness: [],
          continuation: [],
          reason:
            'No move with checked access to its newly covered construction cells was found. A different repair may exist.',
          evidence: { gapAccess: check },
        };
      }
    }
    // Keep a committed target through an exactly followed input, including HOLD.
    // The entire remaining prefix is replayed from the new observation, so a newly
    // revealed piece cannot silently preserve an obsolete proof.
    function advance(raw, previous, action, options = {}) {
      try {
        options = prepareResourceOptions(raw, options);
      } catch {
        return null;
      }
      if (!resourceAvailable(raw, options)) return null;
      if (previous?.evidence?.strategy === 'reset-coach')
        return Reset.retain(
          raw,
          previous,
          {
            ...options,
            deadline: options.deadline ?? Date.now() + 150,
            maxNodes: options.maxNodes ?? 12000,
          },
          action,
        );
      if (
        previous?.recommendation?.kind === 'risky' ||
        previous?.status === 'recommended-risky-placement'
      )
        return null;
      if (previous?.recommendation?.kind === 'immediate')
        return action === 'HD' || previous.witness?.[0] !== action
          ? null
          : retainImmediate(raw, previous, options, previous.witness.slice(1));
      options = {
        ...options,
        [pendingLHint]: previous?.evidence?.pendingLStage,
      };
      if (previous?.evidence?.opening?.scoringPlan)
        return openingModule().retainScoring(raw, previous, options, action);
      if (previous?.evidence?.opening?.sourcePlan)
        return openingModule().retainSource(raw, previous, options, action);
      if (previous?.evidence?.opening) return null;
      if (previous?.evidence?.cycleDebt > 0) return null;
      if (
        !previous?.target ||
        action === 'HD' ||
        previous.witness?.[0] !== action
      )
        return null;
      let state;
      try {
        state = observe(raw);
      } catch {
        return null;
      }
      if (
        R.validate(state).length ||
        (state.bag && B.validate(state.bag).length)
      )
        return null;
      const witness = previous.witness.slice(1);
      if (!witness.length) return null;
      if (previous.evidence?.construction) {
        // Recreate every shared construction proof before assigning its scope.
        // A copied kind/progress flag cannot exempt ordinary locks during movement.
        const now = options.now || (() => Date.now()),
          deadline = options.deadline ?? now() + 150,
          limit = options.maxNodes ?? 12000,
          tracker = { nodes: 0 };
        const refreshed = constructionAdvice(
          state,
          previous.evidence.construction,
          deadline,
          now,
          limit,
          tracker,
          options,
        );
        if (
          !refreshed ||
          JSON.stringify(refreshed.witness) !== JSON.stringify(witness) ||
          JSON.stringify(refreshed.continuation.map((p) => p.event)) !==
            JSON.stringify(previous.continuation.map((p) => p.event))
        )
          return null;
        const bounds = {
            ...options,
            now,
            deadline,
            maxNodes: Math.max(0, limit - tracker.nodes),
          },
          resources = checkedResourceEndpoint(
            state,
            refreshed.continuation,
            constructionPolicyOptions(refreshed, bounds),
          );
        tracker.nodes += resources.visited || 0;
        if (!resources.valid) return null;
        const access = A.prefix(state, refreshed.continuation, {
          ...bounds,
          notches: H.resolve(state, options.patternHistory),
          maxNodes: Math.max(0, limit - tracker.nodes),
        });
        tracker.nodes += access.visited;
        if (
          access.reachable !== true ||
          (['left-support', 'left-scoring-foundation'].includes(
            previous.evidence.construction.kind,
          ) &&
            (now() >= deadline || tracker.nodes > limit))
        )
          return null;
        return {
          ...refreshed,
          retained: true,
          metrics: {
            ...refreshed.metrics,
            certifiedHorizon: refreshed.continuation.length,
            revalidationNodes: tracker.nodes,
          },
          evidence: {
            ...refreshed.evidence,
            resourceObligations: {
              status: 'checked',
              binding: resourceBinding(state, options),
              delayedDPlans: resources.delayedDPlans,
              checkedIExits: resources.checkedIExits,
              ...resourceFacts(resources.resource),
            },
          },
        };
      }
      let steps = previous.continuation.map((step, i) => ({
        ...step,
        witness: i ? step.witness : witness,
        hold: i ? step.hold : witness.includes('HOLD'),
        holdCount: i
          ? holdCount(step)
          : witness.filter((a) => a === 'HOLD').length,
      }));
      let current = extendForced(state),
        notches = H.resolve(state, options.patternHistory);
      if (notches.status === 'invalid-history' || notches.status === 'broken')
        return null;
      for (const step of steps) {
        const replay = R.replay(current, step.witness);
        if (
          !replay.valid ||
          replay.events.length !== 1 ||
          !S.canonicalClear(replay.events[0]) ||
          !ordinaryRightEligible(replay.events[0]) ||
          JSON.stringify(replay.events[0]) !== JSON.stringify(step.event) ||
          (step.resultContext && context(replay.state) !== step.resultContext)
        )
          return null;
        const check = S.advanceNotches(
          current.board,
          { event: replay.events[0], state: replay.state },
          notches,
        );
        if (!check.valid) return null;
        notches = check.pattern;
        current = replay.state;
      }
      steps = refreshLeftRepairs(state, steps, options);
      if (!steps) return null;
      const bounds = {
          ...options,
          maxNodes: options.maxNodes ?? 12000,
          deadline: options.deadline ?? Date.now() + 150,
        },
        resources = checkedResourceEndpoint(state, steps, bounds);
      if (!resources.valid) return null;
      if (!repairedPrefix(state, steps)) return null;
      const access = A.prefix(state, steps, {
        ...bounds,
        maxNodes: Math.max(0, bounds.maxNodes - resources.visited),
        notches: H.resolve(state, options.patternHistory),
      });
      if (access.reachable !== true) return null;
      const repair = checkedCoveredRepair(
        state,
        steps,
        options,
        previous.evidence?.coveredRepairPlan,
      );
      if (!repair) return null;
      return {
        ...previous,
        revision: state.revision,
        context: context(state),
        witness,
        hold: witness.includes('HOLD'),
        holdCount: witness.filter((a) => a === 'HOLD').length,
        continuation: repair.steps,
        ...pendingLPresentation(
          steps,
          previous.assessment,
          previous.evidence?.construction,
          resources.repair,
          resources.delayedDPlans,
        ),
        retained: true,
        metrics: {
          ...previous.metrics,
          certifiedHorizon: steps.length,
          revalidationNodes: resources.visited + access.visited,
        },
        evidence: {
          ...previous.evidence,
          checkedIAllocation: null,
          cycleResources: cycleResources(repair.steps),
          pendingLSelection: null,
          coveredRepair: repair.proof,
          coveredRepairPlan: repair.plan,
          pendingLStage: pendingLProof(resources.repair),
          knownPieceHorizon: state.queue.length + 1,
          resourceObligations: {
            status: 'checked',
            binding: resourceBinding(state, options),
            delayedDPlans: resources.delayedDPlans,
            checkedIExits: resources.checkedIExits,
            ...resourceFacts(resources.resource),
          },
        },
      };
    }
    function revalidate(raw, previous, options = {}) {
      try {
        options = prepareResourceOptions(raw, options);
      } catch {
        return null;
      }
      if (!resourceAvailable(raw, options)) return null;
      if (previous?.evidence?.strategy === 'reset-coach')
        return Reset.retain(raw, previous, options);
      if (
        previous?.recommendation?.kind === 'risky' ||
        previous?.status === 'recommended-risky-placement'
      )
        return null;
      if (previous?.recommendation?.kind === 'immediate')
        return context(observe(raw)) === previous.context
          ? retainImmediate(raw, previous, options, previous.witness)
          : null;
      options = {
        ...options,
        [pendingLHint]: previous?.evidence?.pendingLStage,
      };
      const now = options.now || (() => Date.now());
      options = {
        ...options,
        deadline:
          options.deadline ??
          (options.timeMs === undefined ? Infinity : now() + options.timeMs),
        now,
      };
      if (previous?.evidence?.opening?.scoringPlan)
        return openingModule().retainScoring(raw, previous, options);
      if (previous?.evidence?.opening?.sourcePlan)
        return openingModule().retainSource(raw, previous, options);
      if (previous?.evidence?.opening) return null;
      let s;
      try {
        s = observe(raw);
      } catch {
        return null;
      }
      if (
        previous?.evidence?.cycleDebt > 0 ||
        previous?.continuation?.some((p) => !S.canonicalClear(p.event))
      )
        return null;
      if (
        !previous?.target ||
        context(s) !== previous.context ||
        R.validate(s).length
      )
        return null;
      if (
        previous.evidence?.resourceObligations?.binding &&
        previous.evidence.resourceObligations.binding !==
          resourceBinding(s, options)
      )
        return null;

      if (previous.evidence?.construction) {
        const tracker = { nodes: 0 },
          refreshed = constructionAdvice(
            s,
            previous.evidence.construction,
            options.deadline,
            now,
            options.maxNodes ?? 8000,
            tracker,
            options,
          );
        if (options.budgetTracker) options.budgetTracker.nodes += tracker.nodes;
        if (
          !refreshed ||
          JSON.stringify(refreshed.continuation.map((p) => p.event)) !==
            JSON.stringify(previous.continuation.map((p) => p.event))
        )
          return null;
        const resource = checkedResourceEndpoint(
          s,
          refreshed.continuation,
          constructionPolicyOptions(refreshed, {
            ...options,
            maxNodes: Math.max(0, (options.maxNodes ?? 8000) - tracker.nodes),
          }),
        );
        tracker.nodes += resource.visited || 0;
        if (!resource.valid) return null;
        const access = A.prefix(s, refreshed.continuation, {
          ...options,
          notches: H.resolve(s, options.patternHistory),
          maxNodes: Math.max(0, (options.maxNodes ?? 8000) - tracker.nodes),
        });
        if (options.budgetTracker)
          options.budgetTracker.nodes += access.visited;
        if (
          ['left-support', 'left-scoring-foundation'].includes(
            previous.evidence.construction.kind,
          ) &&
          (now() >= options.deadline ||
            tracker.nodes + access.visited > (options.maxNodes ?? 8000))
        )
          return null;
        return access.reachable === true
          ? {
              ...refreshed,
              retained: true,
              metrics: {
                ...refreshed.metrics,
                certifiedHorizon: refreshed.continuation.length,
                nodes: tracker.nodes + access.visited,
                revalidationNodes: tracker.nodes,
                gapAccessNodes: access.visited,
              },
              evidence: {
                ...refreshed.evidence,
                resourceObligations: {
                  status: 'checked',
                  binding: resourceBinding(s, options),
                  delayedDPlans: resource.delayedDPlans,
                  checkedIExits: resource.checkedIExits,
                  ...resourceFacts(resource.resource),
                },
              },
            }
          : null;
      }

      const enumeration = R.placements(extendForced(s), {
        maxNodes: options.maxNodes ?? 8000,
        deadline: options.deadline,
        now: options.now,
      });
      if (options.budgetTracker)
        options.budgetTracker.nodes += enumeration.visited;
      const p = enumeration.placements.find(
        (p) =>
          S.canonicalClear(p.event) &&
          holdCount(p) === holdCount(previous) &&
          JSON.stringify(p.target) === JSON.stringify(previous.target) &&
          p.event.spin === previous.continuation?.[0]?.event.spin &&
          p.event.lines === previous.continuation?.[0]?.event.lines,
      );
      if (!p) return null;
      let continuation = [
        {
          ...previous.continuation[0],
          target: p.target,
          hold: p.hold,
          holdCount: holdCount(p),
          witness: p.witness,
          event: p.event,
        },
        ...previous.continuation.slice(1),
      ];
      let current = extendForced(s),
        notches = H.resolve(s, options.patternHistory);
      if (notches.status === 'invalid-history' || notches.status === 'broken')
        return null;
      for (const step of continuation) {
        const replay = R.replay(current, step.witness);
        if (
          !replay.valid ||
          replay.events.length !== 1 ||
          !S.canonicalClear(replay.events[0]) ||
          !ordinaryRightEligible(replay.events[0]) ||
          JSON.stringify(replay.events[0]) !== JSON.stringify(step.event) ||
          (step.resultContext && context(replay.state) !== step.resultContext)
        )
          return null;
        const check = S.advanceNotches(
          current.board,
          { event: replay.events[0], state: replay.state },
          notches,
        );
        if (!check.valid) return null;
        // Ordinary retention must not certify an I spend that continuation
        // rejects. Certified construction exceptions are validated above.
        const transition = S.transition(
          current,
          { event: replay.events[0], state: replay.state },
          S.assess(replay.state, { notches: check.pattern }),
          { notches },
        );
        if (
          transition.cycleViolations.includes(
            'spent-cleanup-I-on-optional-work',
          )
        )
          return null;
        notches = check.pattern;
        current = replay.state;
      }
      continuation = refreshLeftRepairs(s, continuation, options);
      if (!continuation) return null;
      const resources = checkedResourceEndpoint(s, continuation, {
        ...options,
        maxNodes: Math.max(0, (options.maxNodes ?? 8000) - enumeration.visited),
      });
      if (!resources.valid) return null;
      if (!repairedPrefix(s, continuation)) return null;
      const access = A.prefix(s, continuation, {
        ...options,
        notches: H.resolve(s, options.patternHistory),
        maxNodes: Math.max(
          0,
          (options.maxNodes ?? 8000) - enumeration.visited - resources.visited,
        ),
      });
      if (options.budgetTracker) options.budgetTracker.nodes += access.visited;
      if (access.reachable !== true) return null;
      const repair = checkedCoveredRepair(
        s,
        continuation,
        options,
        previous.evidence?.coveredRepairPlan,
      );
      if (!repair) return null;
      return {
        ...previous,
        revision: s.revision,
        hold: p.hold,
        holdCount: holdCount(p),
        witness: p.witness,
        continuation: repair.steps,
        evidence: {
          ...previous.evidence,
          checkedIAllocation: null,
          cycleResources: cycleResources(repair.steps),
          pendingLSelection: null,
          coveredRepair: repair.proof,
          coveredRepairPlan: repair.plan,
          pendingLStage: pendingLProof(resources.repair),
          resourceObligations: {
            status: 'checked',
            binding: resourceBinding(s, options),
            delayedDPlans: resources.delayedDPlans,
            checkedIExits: resources.checkedIExits,
            ...resourceFacts(resources.resource),
          },
        },
        ...pendingLPresentation(
          continuation,
          previous.assessment,
          previous.evidence?.construction,
          resources.repair,
          resources.delayedDPlans,
        ),
        metrics: {
          ...previous.metrics,
          certifiedHorizon: continuation.length,
          nodes: enumeration.visited + resources.visited + access.visited,
          revalidationNodes: enumeration.visited + resources.visited,
          gapAccessNodes: access.visited,
        },
        retained: true,
      };
    }
    // A forecast transports an ordinary route, never a saved certificate. Rebuild
    // every policy fact from the actual public root and authenticated histories.
    // This checks one bounded candidate; it does not search for another route.
    function revalidateOpeningForecast(raw, steps, options = {}, work = {}) {
      try {
        options = prepareResourceOptions(raw, options);
      } catch {
        Object.assign(work, {
          attempted: true,
          retained: false,
          nodes: 0,
          reason: 'resource-context',
        });
        return null;
      }
      Object.assign(work, {
        attempted: true,
        retained: false,
        nodes: 0,
        reason: 'not-checked',
      });
      const now = options.now || (() => Date.now()),
        deadline =
          options.deadline ??
          (options.timeMs === undefined ? Infinity : now() + options.timeMs),
        limit = options.maxNodes ?? 45000;
      const tracker = { nodes: 0 },
        external = options.budgetTracker;
      const left = () => Math.max(0, limit - tracker.nodes),
        fail = (reason) => {
          work.reason = reason;
          return null;
        };
      const spend = (units) => {
        if (now() >= deadline || units > left()) return false;
        tracker.nodes += units;
        return true;
      };
      try {
        if (now() >= deadline || limit <= 0) return fail('shared-budget');
        if (!Array.isArray(steps) || !steps.length || steps.length > 7)
          return fail('candidate-shape');
        for (const p of steps) {
          if (
            !p ||
            !Array.isArray(p.witness) ||
            !p.witness.length ||
            p.witness.length > 256 ||
            p.witness.at(-1) !== 'HD' ||
            p.witness.slice(0, -1).includes('HD') ||
            p.witness.some((a) => typeof a !== 'string')
          )
            return fail('candidate-shape');
          if (options.allowHold === false && p.witness.includes('HOLD'))
            return fail('hold-disabled');
          // These families require their own origin-bound construction certificates.
          if (
            p.structuralEvidence?.leftFoundation ||
            p.structuralEvidence?.leftSupport ||
            p.structuralEvidence?.scoringFoundation ||
            p.construction
          )
            return fail('construction-candidate');
        }
        const state = observe(raw);
        if (
          R.validate(state).length ||
          (state.bag && B.validate(state.bag).length) ||
          state.topOut ||
          !state.active ||
          state.queue.length > 6
        )
          return fail('observation');
        const summary = resourceSummary(state, options),
          pattern = H.resolve(state, options.patternHistory);
        if (!resourceAvailable(state, options)) return fail('resource-context');
        if (['invalid-history', 'broken'].includes(pattern.status))
          return fail('pattern-history');
        options = {
          ...options,
          resource: resourceRoot(state, options, { extendForced: false }),
        };
        // Do not materialize speculative future draws. Each replay starts with the
        // real active/hold/preview and stops naturally at that public boundary.
        const readAssessment = createAssessmentReader(),
          initial = readAssessment(state.board);
        Object.assign(initial, {
          state,
          notches: pattern,
          coveredRepair: summary.coveredRepair,
          coveredStages: summary.center?.pending,
          resources: resourceRoot(state, options, { extendForced: false }),
          ordinarySAllocationEnabled: !options.disableOrdinarySAllocation,
          protectHangingSGoals: options[iAllocationGoals] === true,
        });
        if (!initial.maintenanceScope) return fail('ordinary-scope');
        let node = null;
        for (const saved of steps) {
          if (!spend(saved.witness.length)) return fail('shared-budget');
          const before = node?.state ?? state,
            witness = saved.witness.slice(),
            r = R.replay(before, witness);
          if (
            !r.valid ||
            r.events.length !== 1 ||
            r.state.topOut ||
            !S.canonicalClear(r.events[0])
          )
            return fail('candidate-replay');
          if (
            saved.event &&
            JSON.stringify(saved.event) !== JSON.stringify(r.events[0])
          )
            return fail('candidate-event');
          const p = {
            state: r.state,
            event: r.events[0],
            target: r.events[0].target,
            witness,
            hold: witness.includes('HOLD'),
            holdCount: witness.filter((a) => a === 'HOLD').length,
            ...policyWitnesses(before),
          };
          if (
            !ordinaryRightEligible(p.event) ||
            !ordinaryCenterEligible(before, p, node?.notches ?? pattern)
          )
            return fail('ordinary-placement');
          node = nodeFor(p, node, initial, 0, readAssessment);
          if (
            !node.notchValid ||
            node.cycleDebt ||
            node.assessment.maxHeight >= 20
          )
            return fail('ordinary-policy');
        }
        if (!certifiedCavities(node) || !node.assessment.regionalSupport)
          return fail('ordinary-endpoint');
        if (!node.qualified) {
          if (now() >= deadline || !left()) return fail('shared-budget');
          const access = R.tDoubleAccess(node.state.board, {
            now,
            deadline,
            maxNodes: left(),
          });
          tracker.nodes += access.visited;
          if (!access.complete || now() >= deadline || tracker.nodes > limit)
            return fail('endpoint-entry-budget');
          node.qualified = true;
          node.assessment.right.entry = {
            status:
              access.reachable === true
                ? 'reachable-if-T-available'
                : 'unreachable',
            witness: access.witness || null,
            target: access.event?.target || null,
          };
          if (access.reachable === false) {
            node.structuralScore -= 16;
            node.rank[3] = Math.floor(node.structuralScore / 4);
            node.assessment.structure.blockedEntryRepair = 16;
          }
          node.rank[4] =
            node.baseEstimateRank + (access.reachable === true ? 1 : 0);
          node.assessment.obligations = node.assessment.obligations.map((o) =>
            o.kind !== 'T-slot'
              ? o
              : {
                  ...o,
                  status:
                    access.reachable === true &&
                    o.at[0] === access.event.target.x &&
                    o.at[1] === access.event.target.y
                      ? 'entry-verified-arrival-unresolved'
                      : access.reachable === false
                        ? 'entry-blocked'
                        : 'unresolved',
                  note: 'Counterfactual T entry is checked separately from whether a T arrives in time.',
                },
          );
        }
        const replayUnits = steps.reduce((n, p) => n + p.witness.length, 0);
        if (!spend(replayUnits)) return fail('shared-budget');
        const repair = checkedCoveredRepair(
          state,
          node.path,
          { ...options, now, deadline },
          null,
        );
        if (!repair) return fail('covered-repair');
        node.path = repair.steps;
        const continuation = node.path.map((p) => ({
            target: p.target,
            hold: p.hold,
            holdCount: holdCount(p),
            witness: p.witness,
            event: p.event,
            resultContext: context(p.state),
            structuralEvidence: p.structuralEvidence,
          })),
          first = continuation[0];
        const evidence = {
          strategy: 'canonical-right-ST',
          cycleDebt: node.cycleDebt,
          cycleResources: cycleResources(node.path),
          futureNotches: node.notches,
          verifiedLocks: continuation.length,
          knownPieceHorizon: state.queue.length + 1,
          regionalSupport: node.assessment.regionalSupport,
          cavityRepair: {
            status: 'verified-prefix-repaired',
            outstandingCells: node.cavityDebt,
          },
          structure: node.assessment.structure,
          claim: 'Finite executable prefix; continued play is not guaranteed.',
        };
        const candidate = {
          status: 'recommended-with-verified-prefix',
          revision: state.revision,
          context: context(state),
          target: first.target,
          witness: first.witness,
          hold: first.hold,
          holdCount: first.holdCount,
          continuation,
          assessment: node.assessment,
          evidence,
          metrics: {
            nodes: 0,
            depth: continuation.length,
            completeDepth: 0,
            certifiedHorizon: 0,
          },
          ...advicePresentation(continuation, node.assessment),
        };
        // Reserve the bounded replay passes in revalidate as well as charging its
        // enumeration/resource/access work, including unsuccessful proof attempts.
        if (!spend(replayUnits * 6)) return fail('shared-budget');
        const checked = revalidate(state, candidate, {
          ...options,
          now,
          deadline,
          maxNodes: left(),
          budgetTracker: tracker,
        });
        if (!checked)
          return fail(
            now() >= deadline || !left()
              ? 'shared-budget'
              : 'ordinary-revalidation',
          );
        // Pending-L waiting is admitted only by an actual same-horizon comparison.
        // A transported forecast contains no authority for that special selection.
        if (checked.evidence?.pendingLStage)
          return fail('pending-L-selection-required');
        if (now() >= deadline || tracker.nodes > limit)
          return fail('shared-budget');
        checked.metrics = {
          ...checked.metrics,
          nodes: tracker.nodes,
          revalidationNodes: tracker.nodes,
        };
        work.retained = true;
        work.reason = 'ordinary-prefix-revalidated';
        return checked;
      } catch {
        return fail('invalid-candidate');
      } finally {
        work.nodes = tracker.nodes;
        if (external) external.nodes += tracker.nodes;
      }
    }
    // Shared UI/simulator transport helper. This bounded copy is only a routing
    // candidate: no resource identity, historical status or certificate is trusted.
    function captureHandoffRecovery(raw, advice, obligationContext) {
      try {
        if (
          advice?.evidence?.openingHandoff?.recovery !==
            'shared-after-legacy-budget-miss' ||
          !Array.isArray(advice.continuation) ||
          advice.continuation.length !== 2
        )
          return null;
        // Capture only before the real handoff mark; a mid-piece worker reply must
        // not overwrite the original observation/history binding with a later one.
        if (
          !obligationContext ||
          obligationContext.status !== 'available' ||
          obligationContext.state?.sl?.handoff
        )
          return null;
        const observation = observe(raw);
        if (observation.queue.length > 6) return null;
        const value = { observation, advice, obligationContext },
          seen = new Set();
        let nodes = 0,
          characters = 0;
        const bounded = (v, depth) => {
          if (++nodes > 50000 || depth > 64)
            throw Error('Recovery candidate exceeds structural bounds');
          if (typeof v === 'string') {
            characters += v.length;
            if (characters > 1048576)
              throw Error('Recovery candidate exceeds text bounds');
            return;
          }
          if (
            v === null ||
            v === undefined ||
            typeof v === 'boolean' ||
            typeof v === 'number'
          )
            return;
          if (
            typeof v !== 'object' ||
            seen.has(v) ||
            (Array.isArray(v) && v.length > 4096)
          )
            throw Error('Invalid recovery candidate');
          seen.add(v);
          for (const [key, item] of Object.entries(v)) {
            if (['__proto__', 'constructor', 'prototype'].includes(key))
              throw Error('Invalid recovery property');
            characters += key.length;
            bounded(item, depth + 1);
          }
          seen.delete(v);
        };
        bounded(value, 0);
        const encoded = JSON.stringify(value);
        return encoded.length <= 1048576 ? JSON.parse(encoded) : null;
      } catch {
        return null;
      }
    }
    // A recovered handoff may supply a candidate, never a trusted goal flag. Only
    // one immediate payment of the same replay-known Hanging S is retained here.
    // All work belongs to the next decide request; ordinary goal/rank policy is unchanged.
    function retainHandoffRecovery(raw, options, work) {
      const tracker = options.budgetTracker,
        limit = options.maxNodes,
        now = options.now,
        deadline = options.deadline,
        start = tracker.nodes;
      const same = (a, b) => JSON.stringify(a) === JSON.stringify(b),
        left = () => Math.max(0, limit - tracker.nodes);
      const fail = (reason) => {
        work.reason = reason;
        return null;
      };
      const spend = (n) => {
        if (now() >= deadline || n > left()) return false;
        tracker.nodes += n;
        return true;
      };
      try {
        if (now() >= deadline || left() <= 0) return fail('shared-budget');
        const candidate = options.handoffRecovery,
          advice = candidate?.advice,
          steps = advice?.continuation;
        if (
          options.openingPhase !== false ||
          advice?.evidence?.openingHandoff?.recovery !==
            'shared-after-legacy-budget-miss' ||
          advice.evidence.opening ||
          advice.evidence.construction ||
          !Array.isArray(steps) ||
          steps.length !== 2
        )
          return fail('candidate-shape');
        if (
          !same(advice.witness, steps[0].witness) ||
          !same(advice.target, steps[0].target) ||
          advice.hold !== steps[0].hold ||
          holdCount(advice) !== holdCount(steps[0])
        )
          return fail('candidate-shape');
        for (const step of steps)
          if (
            !Array.isArray(step.witness) ||
            !step.witness.length ||
            step.witness.length > 256 ||
            step.witness.at(-1) !== 'HD' ||
            step.witness.slice(0, -1).includes('HD') ||
            !same(step.target, step.event?.target) ||
            step.hold !== step.witness.includes('HOLD') ||
            holdCount(step) !== step.witness.filter((a) => a === 'HOLD').length
          )
            return fail('candidate-shape');
        const pay = steps[1];
        if (
          pay.event?.type !== 'S' ||
          pay.event.lines !== 0 ||
          !Array.isArray(pay.event.cells) ||
          pay.event.cells.length !== 4 ||
          !pay.event.cells.every(([x]) => x >= 0 && x < 4)
        )
          return fail('not-immediate-left-S');
        const origin = observe(candidate.observation),
          state = observe(raw);
        if (
          R.validate(origin).length ||
          R.validate(state).length ||
          origin.queue.length > 6 ||
          state.queue.length > 6 ||
          !origin.active ||
          !state.active ||
          origin.topOut ||
          state.topOut ||
          (origin.bag && B.validate(origin.bag).length) ||
          (state.bag && B.validate(state.bag).length) ||
          advice.context !== context(origin)
        )
          return fail('observation');
        const priorContext = candidate.obligationContext,
          priorInput = Provider.prepare(origin, {
            obligationContext: priorContext,
          }),
          currentInput = resourceInput(state, options);
        const priorSummary = Provider.facts(priorInput),
          summary = Provider.facts(currentInput);
        if (
          priorInput.status !== 'available' ||
          currentInput.status !== 'available' ||
          priorSummary.availability !== 'known' ||
          summary.availability !== 'known'
        )
          return fail('resource-state');
        // The controller supplies a finite actual connection; the original and
        // current compact snapshots supply obligations, never a history tape.
        const continuity = candidate.continuity;
        if (
          priorInput.frame.state.sl.handoff ||
          !currentInput.frame.state.sl.handoff ||
          !HC.connected(
            continuity,
            origin,
            state,
            priorSummary.instances,
            summary.instances,
          )
        )
          return fail('history-not-connected');
        if (
          priorSummary.openingAllocation?.status !== 'verified-first-tsd' ||
          priorSummary.openingAllocation.requiredNonRightZ !== 0 ||
          !priorSummary.extraZ?.baseline ||
          !['available', 'used'].includes(priorSummary.extraZ.status) ||
          !openingModule().handoffGeometry(origin)
        )
          return fail('source-eligibility');
        const boundaryFrame = Provider.projectHandoff(priorInput),
          boundaryOptions = Provider.withFrame(boundaryFrame, {}),
          boundarySummary = Provider.facts(boundaryFrame);
        const known = boundarySummary.hangingS?.evidence?.[0];
        const live = (view, id) =>
          [
            view.instances?.active,
            view.instances?.hold,
            ...(view.instances?.queue || []),
          ].find((p) => p?.id === id && p.type === 'S');
        if (
          boundarySummary.hangingS?.status !== 'hanging' ||
          boundarySummary.hangingS.evidence.length !== 1 ||
          boundarySummary.hangingS.unclassifiedCount ||
          !Number.isInteger(known?.sId) ||
          known.sId <= 0 ||
          !Number.isInteger(known.bag) ||
          known.bag < 0 ||
          !live(boundarySummary, known.sId) ||
          summary.hangingS?.status !== 'hanging' ||
          summary.hangingS.unclassifiedCount ||
          !summary.hangingS.evidence.some(
            (s) =>
              s.sId === known.sId && s.bag === known.bag && s.lId === known.lId,
          ) ||
          !live(summary, known.sId)
        )
          return fail('known-S-identity');
        if (
          advice.evidence.resourceObligations?.status !== 'checked' ||
          advice.evidence.resourceObligations.binding !==
            resourceBinding(origin, boundaryOptions)
        )
          return fail('origin-resource-binding');
        const rootPattern = H.resolve(origin, null),
          currentPattern = H.resolve(state, options.patternHistory);
        if (
          rootPattern.status !== 'established' ||
          currentPattern.status !== 'established'
        )
          return fail('pattern-history');
        if (
          !spend(
            continuity.actions +
              steps.reduce((n, p) => n + p.witness.length, 0),
          )
        )
          return fail('shared-budget');
        // Reconstruct ordinary structural and resource policy, rather than accepting
        // serialized cycleDebt, pair or gapAccess claims from the old advice.
        const makeInitial = (s, inputOptions, notches) => {
          const a = assess(s.board);
          a.resources = resourceRoot(s, inputOptions);
          a.state = M.position(a.resources);
          a.notches = notches;
          return a;
        };
        const initial = makeInitial(origin, boundaryOptions, rootPattern);
        let node = null,
          first = null;
        for (const step of steps) {
          const before = node?.state ?? initial.state,
            r = R.replay(before, step.witness);
          if (
            !r.valid ||
            r.events.length !== 1 ||
            !same(r.events[0], step.event) ||
            !S.canonicalClear(r.events[0]) ||
            step.resultContext !== context(r.state)
          )
            return fail('origin-prefix');
          node = nodeFor(
            {
              state: r.state,
              event: r.events[0],
              target: r.events[0].target,
              witness: step.witness,
              hold: step.hold,
              holdCount: holdCount(step),
              ...policyWitnesses(before),
            },
            node,
            initial,
            0,
          );
          if (!first) first = node;
          if (
            !node.notchValid ||
            node.cycleDebt ||
            node.assessment.maxHeight >= 20
          )
            return fail('origin-policy');
        }
        if (!certifiedCavities(node) || !node.assessment.regionalSupport)
          return fail('origin-policy');
        if (
          !HC.matchesEndpoint(continuity, state, candidate.actualEvent) ||
          !same(first.path[0].event, continuity.event) ||
          !sameConstructionResult(first.state, state)
        )
          return fail('actual-lock');
        const phase = first.notches;
        if (
          phase.status !== currentPattern.status ||
          phase.anchorRow !== currentPattern.anchorRow ||
          !same(phase.protectedRows, currentPattern.protectedRows)
        )
          return fail('pattern-history');
        const priorOptions = Provider.withFrame(boundaryFrame, {
          ...options,
          resource: undefined,
          resourceInput: undefined,
          obligationContext: undefined,
          resourceContext: undefined,
          patternHistory: null,
          maxNodes: left(),
        });
        const oldResource = checkedResourceEndpoint(
          origin,
          steps,
          priorOptions,
        );
        if (!oldResource.valid) return fail('origin-resource-proof');
        const oldAccess = A.prefix(origin, steps, {
          now,
          deadline,
          maxNodes: left(),
          notches: rootPattern,
        });
        tracker.nodes += oldAccess.visited;
        if (oldAccess.reachable !== true) return fail('origin-access');
        if (now() >= deadline || left() <= 0) return fail('shared-budget');
        const actualInitial = makeInitial(state, options, currentPattern),
          supply = actualInitial.resources;
        let active = supply.active,
          held = supply.hold,
          queue = supply.queue.slice();
        for (const action of pay.witness)
          if (action === 'HOLD') {
            if (held) {
              const swap = active;
              active = held;
              held = swap;
            } else {
              held = active;
              active = queue.shift();
            }
          }
        if (active?.id !== known.sId || active?.bag !== known.bag)
          return fail('different-S-identity');
        if (!spend(pay.witness.length)) return fail('shared-budget');
        const replay = R.replay(actualInitial.state, pay.witness);
        if (
          !replay.valid ||
          replay.events.length !== 1 ||
          !same(replay.events[0], pay.event)
        )
          return fail('current-suffix');
        const suffixNode = nodeFor(
          {
            state: replay.state,
            event: replay.events[0],
            target: replay.events[0].target,
            witness: pay.witness,
            hold: pay.hold,
            holdCount: holdCount(pay),
            ...policyWitnesses(actualInitial.state),
          },
          null,
          actualInitial,
          0,
        );
        if (
          !suffixNode.notchValid ||
          suffixNode.cycleDebt ||
          !certifiedCavities(suffixNode) ||
          !suffixNode.assessment.regionalSupport ||
          suffixNode.assessment.maxHeight >= 20 ||
          suffixNode.resources.hangingS.some((s) => s.id === known.sId) ||
          suffixNode.resources.unclassifiedS.some((s) => s.sId === known.sId)
        )
          return fail('current-payment-policy');
        const step = {
          ...suffixNode.path[0],
          resultContext: context(replay.state),
        };
        delete step.state;
        const evidence = {
          strategy: 'canonical-right-ST',
          cycleDebt: 0,
          resourceObligations: {
            status: 'checked',
            binding: resourceBinding(state, options),
          },
          handoffRecovery: {
            status: 'observed-S-payment-candidate',
            sId: known.sId,
            bag: known.bag,
          },
        };
        const next = {
          status: 'recommended-with-verified-prefix',
          revision: state.revision,
          context: context(state),
          target: step.target,
          witness: step.witness,
          hold: step.hold,
          holdCount: holdCount(step),
          continuation: [step],
          metrics: {
            nodes: 0,
            depth: 1,
            completeDepth: 0,
            certifiedHorizon: 0,
          },
          assessment: suffixNode.assessment,
          evidence,
          ...advicePresentation([step], suffixNode.assessment),
        };
        const checked = revalidate(state, next, {
          ...options,
          maxNodes: left(),
        });
        if (!checked || now() >= deadline || tracker.nodes > limit)
          return fail('current-revalidation');
        checked.evidence.handoffRecovery.status = 'observed-S-payment-retained';
        work.retained = true;
        work.reason = 'same-observed-S-paid';
        return checked;
      } catch {
        return fail('invalid-candidate');
      } finally {
        work.nodes = tracker.nodes - start;
      }
    }
    function captureOpeningForecast(raw, advice) {
      return openingModule().captureForecast(raw, advice);
    }
    function advanceOpeningForecast(candidate, before, after, action) {
      return openingModule().advanceForecast(candidate, before, after, action);
    }
    function openingModule() {
      return typeof module === 'object' && module.exports
        ? require('./st-opening.js')
        : globalThis.STOpening;
    }
    function startOpeningSession(raw, options) {
      return openingModule().startSession(raw, options);
    }
    function updateOpeningSession(session, before, after, event, effects) {
      return openingModule().updateSession(
        session,
        before,
        after,
        event,
        effects,
      );
    }
    function acceptOpeningResult(session, result) {
      return openingModule().acceptResult(session, result);
    }
    // Risk is a separate one-lock recommendation, never a weaker supported proof.
    // The collector is private to a decide request and only holds already enumerated
    // placements at its exact public root. Nested planning cannot consume a risky
    // result as a certificate. No supported-search budget is reserved or enlarged.
    const riskRootCollector = Symbol('risk-root-collector');
    // A local maintenance admission is deliberately NOT a continuation certificate.
    // Only canonical Right Z caps and actual full Right TSDs use this lane. Existing
    // obligations survive through the ordinary factual reducer; no repair search,
    // future piece assumption, serialized claim or unknown-history credit is used.
    function immediateMaintenance(raw, options = {}, onlyWitness = null) {
      const now = options.now || (() => Date.now()),
        deadline = options.deadline ?? Infinity,
        limit = options.maxNodes ?? 45000;
      const telemetry = {
        attempted: false,
        selected: false,
        checked: 0,
        nodes: 0,
        rejections: {},
      };
      const finish = (candidate) => ({
        candidate,
        nodes: telemetry.nodes,
        telemetry,
      });
      const reject = (reason) => {
        telemetry.rejections[reason] = (telemetry.rejections[reason] || 0) + 1;
      };
      if (
        options.disableImmediateMaintenance ||
        options.openingPhase !== false ||
        options.commitment ||
        options.handoffRecovery ||
        options.previous?.evidence?.strategy === 'reset-coach' ||
        !resourceKnown(raw, options) ||
        !resourceAvailable(raw, options)
      )
        return finish(null);
      const summary = resourceSummary(raw, options);
      if (summary.reset?.status === 'active') return finish(null);
      const state = extendForced(observe(raw));
      if (
        R.validate(state).length ||
        state.topOut ||
        !state.active ||
        now() >= deadline ||
        limit <= 0
      )
        return finish(null);
      const phase = H.resolve(raw, options.patternHistory);
      if (['invalid-history', 'broken'].includes(phase.status))
        return finish(null);
      const geometry = S.geometry(state.board, { notches: phase }),
        resources = resourceRoot(raw, options);
      const available = [
        state.active.type,
        ...(options.allowHold === false
          ? []
          : [state.hold, ...(!state.hold ? [state.queue[0]] : [])]),
      ];
      if (
        !available.includes('T') &&
        !(available.includes('Z') && geometry.right.completions.length)
      )
        return finish(null);
      telemetry.attempted = true;
      const sameCap = (cells, cap) =>
        cells.length === cap.cells.length &&
        cells.every(([x, y]) => cap.cells.some(([u, v]) => x === u && y === v));
      const targets = LR.landingTargets(
        state,
        (p) =>
          (p.event.type === 'Z' &&
            !p.event.lines &&
            geometry.right.completions.some((cap) =>
              sameCap(p.event.cells, cap),
            )) ||
          (p.event.type === 'T' &&
            p.event.spin === 'full' &&
            p.event.lines === 2 &&
            S.canonicalClear(p.event)) ||
          (p.event.type === 'I' &&
            geometry.right.cycle.prepareColumn !== null &&
            p.event.cells.every(
              ([x]) => x === geometry.right.cycle.prepareColumn,
            )),
        {
          types: ['Z', 'T', 'I'],
          allowHold: options.allowHold !== false,
          maxNodes: limit,
          deadline,
          now,
        },
      );
      const enumeration = targets.complete
        ? R.targetedPlacements(state, targets.targets, {
            allowHold: options.allowHold !== false,
            maxNodes: Math.max(0, limit - targets.visited),
            deadline,
            now,
          })
        : { placements: [], visited: 0, complete: false };
      telemetry.nodes += targets.visited + enumeration.visited;
      telemetry.targetedLandings = {
        targets: targets.targets.length,
        geometryNodes: targets.visited,
        direct: enumeration.directCount || 0,
        fallbackNodes: enumeration.fallbackNodes || 0,
      };
      // Complete enumeration establishes whether an executable cleanup I must be
      // preserved before a cap. A partial scan is not evidence that no I exists.
      if (!enumeration.complete || now() >= deadline) {
        reject('incomplete-root-enumeration');
        return finish(null);
      }
      const cleanup =
        geometry.right.cycle.prepareColumn !== null &&
        enumeration.placements.some(
          (p) =>
            p.event.type === 'I' &&
            p.event.cells.every(
              ([x]) => x === geometry.right.cycle.prepareColumn,
            ) &&
            S.transition(state, p, undefined, { notches: phase }).allocation ===
              'quad-preparation',
        );
      const sameCells = (a, b) =>
        a.length === b.length &&
        a.every(([x, y]) => b.some(([u, v]) => x === u && y === v));
      let retainedReplay = null;
      if (onlyWitness) {
        if (
          !onlyWitness.length ||
          (options.allowHold === false && onlyWitness.includes('HOLD')) ||
          now() >= deadline ||
          telemetry.nodes + onlyWitness.length > limit
        )
          return finish(null);
        telemetry.nodes += onlyWitness.length;
        retainedReplay = R.replay(state, onlyWitness);
        if (!retainedReplay.valid || retainedReplay.events.length !== 1)
          return finish(null);
      }
      const candidates = enumeration.placements
        .filter(
          (p) =>
            !retainedReplay ||
            JSON.stringify(p.event) ===
              JSON.stringify(retainedReplay.events[0]),
        )
        .sort(
          (a, b) =>
            b.event.lines - a.event.lines ||
            a.witness.length - b.witness.length,
        );
      for (const original of candidates) {
        const witness = onlyWitness || original.witness,
          cost = retainedReplay ? 0 : witness.length;
        if (now() >= deadline || telemetry.nodes + cost > limit) break;
        const p = { ...original, witness },
          event = p.event,
          tsd =
            event.type === 'T' &&
            event.spin === 'full' &&
            event.lines === 2 &&
            S.canonicalClear(event);
        const cap =
          event.type === 'Z' &&
          !event.lines &&
          event.cells.every(([x]) => x >= 7) &&
          geometry.right.completions.some((c) =>
            sameCells(c.cells, event.cells),
          );
        if (!cap && !tsd) continue;
        telemetry.checked++;
        telemetry.nodes += cost;
        const replay = retainedReplay || R.replay(state, witness);
        if (
          !replay.valid ||
          replay.events.length !== 1 ||
          JSON.stringify(replay.events[0]) !== JSON.stringify(event)
        ) {
          reject('invalid-witness');
          continue;
        }
        p.state = replay.state;
        if (cap && cleanup) {
          reject('cleanup-I-before-cap');
          continue;
        }
        const initial = {
          ...assess(state.board),
          state,
          notches: phase,
          resources,
          coveredRepair: summary.coveredRepair,
        };
        const node = nodeFor(p, null, initial, 0),
          next = node.resources;
        if (
          event.topOut ||
          p.state.topOut ||
          node.assessment.maxHeight >= 19 ||
          node.cycleDebt ||
          !node.notchValid ||
          !certifiedCavities(node) ||
          !node.assessment.regionalSupport
        ) {
          if (
            tsd &&
            p.structuralEvidence.futureNotches.violation ===
              'filled-protected-column-seven-notch'
          )
            reject('tsd-uses-protected-notch');
          else reject('structural-damage');
          continue;
        }
        if (
          cap &&
          p.structuralEvidence.allocation !== 'right-cap-preparation'
        ) {
          reject('not-canonical-cap');
          continue;
        }
        // No new or invalidated obligations. Clears use the shared reducer's target
        // transforms rather than comparing raw cell coordinates across row removal.
        if (
          next.violations.length ||
          M.resetLosesObligation(resources, next) ||
          next.pendingCenter.some((o) => o.lost) ||
          M.newUnclassified(next) ||
          ['S', 'L'].some(
            (k) =>
              next.uncertainty[k].count > resources.uncertainty[k].count ||
              next.uncertainty[k].severeCount >
                resources.uncertainty[k].severeCount,
          ) ||
          next.pendingCenter.some(
            (o) => !resources.pendingCenter.some((q) => q.rootId === o.rootId),
          )
        ) {
          reject('worsened-resource-obligation');
          continue;
        }
        if (
          ['hangingS', 'hangingL'].some((k) =>
            next[k].some((o) => !resources[k].some((q) => q.id === o.id)),
          )
        ) {
          reject('new-hanging-obligation');
          continue;
        }
        if (
          A.newlyCovered(state.board, p.state.board, event, node.notches)
            .length ||
          node.coveredRepairDebt.length >
            (summary.coveredRepair?.cells?.length || 0)
        ) {
          reject('new-covered-cells');
          continue;
        }
        // The Z roof must retain an actual geometric/SRS T entry. This checks one
        // hypothetical T placement only; it promises neither T supply nor a plan.
        let entry = null;
        if (cap) {
          const hypothetical = R.createState({
            board: p.state.board,
            active: 'T',
            canHold: false,
          });
          const tTargets = LR.landingTargets(
            hypothetical,
            (q) =>
              q.event.type === 'T' &&
              q.event.spin === 'full' &&
              q.event.lines === 2 &&
              S.canonicalClear(q.event),
            {
              allowHold: false,
              maxNodes: Math.max(0, limit - telemetry.nodes),
              deadline,
              now,
            },
          );
          telemetry.nodes += tTargets.visited;
          const direct = tTargets.complete
            ? R.targetedPlacements(hypothetical, tTargets.targets, {
                allowHold: false,
                search: false,
                maxNodes: Math.max(0, limit - telemetry.nodes),
                deadline,
                now,
              })
            : { placements: [], visited: 0 };
          telemetry.nodes += direct.visited;
          if (direct.placements.length) {
            const q = direct.placements[0];
            entry = {
              reachable: true,
              witness: q.witness,
              event: q.event,
              visited: tTargets.visited + direct.visited,
              complete: true,
            };
          } else {
            entry = R.tDoubleAccess(p.state.board, {
              deadline,
              now,
              maxNodes: Math.max(0, limit - telemetry.nodes),
            });
            telemetry.nodes += entry.visited || 0;
          }
          if (entry.reachable !== true) {
            reject('cap-T-entry-unverified');
            continue;
          }
        }
        if (now() >= deadline || telemetry.nodes > limit) break;
        const step = {
          target: event.target,
          witness: witness.slice(),
          event: clone(event),
          hold: witness.includes('HOLD'),
          holdCount: witness.filter((a) => a === 'HOLD').length,
          resultContext: context(p.state),
        };
        const kind = cap ? 'right-Z-cap' : 'T-spin-double',
          claim =
            'Immediate placement checked; follow-up remains to be planned.';
        return finish({
          status: 'recommended-immediate-placement',
          revision: state.revision,
          context: context(observe(raw)),
          target: step.target,
          witness: step.witness,
          hold: step.hold,
          holdCount: step.holdCount,
          continuation: [step],
          assessment: node.assessment,
          reason:
            (cap ? 'Build the right Z cap.' : 'Take the T-spin double.') +
            ' ' +
            claim +
            ' Existing unresolved obligations remain tracked.',
          sources: [],
          recommendation: { kind: 'immediate', hazards: [], claim },
          evidence: {
            strategy: 'canonical-right-ST',
            immediatePlacement: { kind, followUp: 'not-certified' },
            verifiedLocks: 1,
            cycleResources: cycleResources([step]),
            knownPieceHorizon: state.queue.length + 1,
            cycleDebt: 0,
            resourceObligations: {
              status: 'carried-forward',
              binding: resourceBinding(raw, options),
              ...resourceFacts(next),
            },
            endpointTEntry: entry?.reachable
              ? 'reachable-if-T-available'
              : null,
            claim,
          },
          metrics: {
            nodes: telemetry.nodes,
            certifiedHorizon: 0,
            legalHorizon: 1,
            immediateMaintenance: telemetry,
          },
        });
      }
      return finish(null);
    }
    function retainImmediate(raw, previous, options, witness) {
      if (!previous?.target || previous.continuation?.length !== 1) return null;
      const now = options.now || (() => Date.now()),
        bounds = {
          ...options,
          now,
          deadline: options.deadline ?? now() + (options.timeMs ?? 150),
          maxNodes: options.maxNodes ?? 12000,
          commitment: null,
        };
      const checked = immediateMaintenance(raw, bounds, witness);
      if (options.budgetTracker) options.budgetTracker.nodes += checked.nodes;
      if (
        !checked.candidate ||
        JSON.stringify(checked.candidate.continuation[0].event) !==
          JSON.stringify(previous.continuation[0].event)
      )
        return null;
      return {
        ...checked.candidate,
        retained: true,
        metrics: {
          ...checked.candidate.metrics,
          revalidationNodes: checked.nodes,
        },
      };
    }
    function classifySupported(result) {
      if (
        !result?.target ||
        ['risky', 'immediate'].includes(result.recommendation?.kind)
      )
        return result;
      return {
        ...result,
        recommendation: {
          kind: 'supported',
          hazards: [],
          claim:
            'A checked finite continuation, not a guarantee of continued survival.',
        },
      };
    }
    // A real, current O/J payment can survive the failure of a longer
    // continuation. Check that one movement under the ordinary risk policy
    // while there is still room. It buys no credit for the outstanding S.
    function checkCenterJPayment(raw, options, base, resource, notches) {
      const collector = options[riskRootCollector],
        [due] = resource.pendingCenter;
      if (
        due.family !== 'OJ' ||
        due.lost ||
        !Number.isInteger(due.rootId) ||
        due.rootId <= 0
      )
        return;
      const target = S.geometry(raw.board, { notches }).center.completions.find(
        (c) =>
          c.piece === 'J' &&
          S.supportedCenterCompletion(c) &&
          due.alternatives.some(
            (a) =>
              a.piece === 'J' &&
              centerCellsKey(a.cells) === centerCellsKey(c.cells),
          ),
      );
      if (!target) return;
      const match = collector.placements.find(
        (p) =>
          p.event.type === 'J' &&
          !p.event.lines &&
          !p.witness.includes('HOLD') &&
          centerCellsKey(p.event.cells) === centerCellsKey(target.cells),
      );
      if (!match) return;
      const probe = { placements: [match], complete: false, checkOnly: true },
        checked = riskyFallback(raw, base, options, probe),
        work = checked.metrics.riskFallback,
        hit = probe.checked;
      base.metrics.nodes += work.nodes;
      const accepted = Boolean(
        hit?.paid.includes(due.rootId) &&
        hit.hazards.length === 1 &&
        hit.hazards[0].code === 'continuation-unverified',
      );
      base.metrics.centerJPayment = {
        rootId: due.rootId,
        nodes: work.nodes,
        accepted,
      };
      if (accepted)
        collector.checkedJ = { hit, binding: M.rootBinding(resource) };
    }
    function riskyFallback(
      raw,
      supported,
      options,
      collector,
      comparison = null,
    ) {
      const now = options.now || (() => Date.now()),
        deadline = options.deadline ?? Infinity,
        limit = options.maxNodes ?? 45000;
      const fallbackStarted = Date.now(),
        spent = supported.metrics?.nodes || 0,
        telemetry = {
          attempted: false,
          considered: 0,
          nodes: 0,
          source: 'existing-root-enumeration',
          supportedStatus: supported.status,
          truncated: false,
          proofIncomplete: false,
          dProofNodes: 0,
          rejections: {},
        };
      const finish = (result) => {
        telemetry.elapsedMs = Math.max(0, Date.now() - fallbackStarted);
        return {
          ...result,
          metrics: {
            ...result.metrics,
            nodes: spent + telemetry.nodes,
            elapsedMs:
              collector.started === undefined
                ? (supported.metrics?.elapsedMs || 0) + telemetry.elapsedMs
                : Math.max(0, Date.now() - collector.started),
            riskFallback: telemetry,
          },
        };
      };
      // Only this synchronous request may reuse the prechecked payment.
      // Its replay cost is already in the supported search total. Give
      // normal support, immediate advice and any funded risk scan priority.
      const backup =
        collector.checkedJ &&
        !comparison &&
        !supported.target &&
        supported.status === 'budget-exhausted' &&
        spent === limit &&
        supported.metrics?.centerJPayment?.accepted &&
        collector.checkedJ.binding === resourceBinding(raw, options)
          ? collector.checkedJ.hit
          : null;
      if (
        (supported.target && !comparison) ||
        !collector.placements?.length ||
        now() >= deadline ||
        (spent >= limit && !backup)
      )
        return finish(supported);
      let state;
      try {
        state = extendForced(observe(raw));
      } catch {
        return finish(supported);
      }
      if (
        R.validate(state).length ||
        (state.bag && B.validate(state.bag).length) ||
        state.topOut ||
        !state.active ||
        options.openingPhase === true
      )
        return finish(supported);
      const summary = resourceSummary(observe(raw), options),
        notches = H.resolve(observe(raw), options.patternHistory);
      if (
        !resourceAvailable(raw, options) ||
        ['invalid-history', 'broken'].includes(notches.status)
      )
        return finish(supported);
      const resource = resourceRoot(raw, options),
        beforeCavities = S.cavityFacts(state.board),
        initialDebt = summary.coveredRepair?.cells || [];
      const incomplete =
        supported.status === 'budget-exhausted' ||
        Boolean(
          supported.evidence?.searchIncomplete ||
          supported.evidence?.budgetExhausted ||
          supported.metrics?.proofScheduling?.unfinished ||
          supported.metrics?.queries?.unfinished ||
          !collector.complete,
        );
      const candidates = backup ? [backup] : [];
      if (backup) {
        telemetry.source = 'prechecked-center-J';
        telemetry.considered = 1;
        telemetry.truncated = collector.placements.length > 1;
      }
      telemetry.attempted = true;
      const reject = (reason) => {
        telemetry.rejections[reason] = (telemetry.rejections[reason] || 0) + 1;
      };
      for (const p of backup ? [] : collector.placements.slice(0, 64)) {
        const cost = p.witness.length;
        if (now() >= deadline || spent + telemetry.nodes + cost > limit) {
          telemetry.truncated = true;
          break;
        }
        telemetry.nodes += cost;
        telemetry.considered++;
        const replay = R.replay(state, p.witness);
        if (
          !replay.valid ||
          replay.events.length !== 1 ||
          JSON.stringify(replay.events[0]) !== JSON.stringify(p.event)
        ) {
          reject('invalid-witness');
          continue;
        }
        const event = replay.events[0],
          nextState = replay.state;
        if (
          !S.leftCenterJAllowed(state, { state: nextState, event }, notches)
        ) {
          reject('unsupported-left-center-J-intrusion');
          continue;
        }
        if (
          event.topOut ||
          nextState.topOut ||
          !S.canonicalClear(event) ||
          !ordinaryRightEligible(event)
        ) {
          reject('hard-cycle-or-topout');
          continue;
        }
        const phase = S.advanceNotches(
          state.board,
          { state: nextState, event },
          notches,
        );
        if (!phase.valid) {
          reject(phase.violation);
          continue;
        }
        const next = M.step(state, { ...p, state: nextState, event }, resource);
        if (next.violations.length) {
          reject('resource-permission');
          continue;
        }
        const facts = assess(nextState.board),
          afterCavities = S.cavityFacts(nextState.board);
        // Conservative prototype bounds, not source claims: reject sealed damage,
        // near-topout targets and large new repair burdens rather than risk every stop.
        const sealedDebt = S.cavityRepairDebt(
          beforeCavities,
          afterCavities,
          event,
        );
        const created = A.newlyCovered(
            state.board,
            nextState.board,
            event,
            phase.pattern,
          ),
          debt = A.repairStep(
            state.board,
            nextState.board,
            event,
            initialDebt,
            phase.pattern,
          );
        if (
          sealedDebt.length ||
          facts.maxHeight >= 19 ||
          created.length > 4 ||
          debt.length > 6
        ) {
          reject('conservative-structural-bound');
          continue;
        }
        const hazards = [];
        if (debt.length)
          hazards.push({
            code: 'unresolved-covered-cells',
            cells: debt,
            detail: `${debt.length} covered cell(s) remain without a verified restoration plan.`,
            downside:
              'The needed repair pieces may be unavailable or the gaps may become inaccessible.',
          });
        const lost = next.pendingCenter.filter((p) => p.lost),
          live = next.pendingCenter.filter((p) => !p.lost);
        if (lost.length)
          hazards.push({
            code: 'lost-center-target',
            detail:
              'An exact recorded Center partner target is no longer supported or reachable; its repair is unverified.',
            downside:
              'A later partner piece alone may not restore the lost target.',
          });
        if (live.length) {
          const pieces = [
              ...new Set(
                live.flatMap((p) => p.alternatives.map((a) => a.piece)),
              ),
            ],
            supply = [next.active, next.hold, ...next.queue].filter(Boolean),
            counts = Object.fromEntries(
              pieces.map((type) => [
                type,
                supply.filter((p) => p.type === type).length,
              ]),
            );
          hazards.push({
            code: 'pending-center-partner',
            pieces,
            publicCounts: counts,
            detail: `A Center ${pieces.join('/')} obligation remains; public supply has ${pieces.map((p) => counts[p] + ' ' + p).join(', ')} but no complete follow-up is certified.`,
            downside:
              'The partner may be inaccessible in time or compete with another region.',
          });
        }
        const unresolved = [
          ...(next.unclassifiedS || []),
          ...(next.unclassifiedL || []),
        ];
        if (
          M.hasSevereS(next) ||
          unresolved.some((p) => p.invalidated || p.requiresAccommodation)
        )
          hazards.push({
            code: 'unresolved-observed-accommodation',
            detail:
              'An observed S/L accommodation remains unresolved or was invalidated; no replacement repair is proved.',
            downside:
              'Later pieces may be needed to repair this known obligation, not available as spare pieces.',
          });
        else if (next.uncertainty.S.count + next.uncertainty.L.count)
          hazards.push({
            code: 'allocation-history-unknown',
            detail:
              'Some earlier S/L allocations remain unclassified; no spare-piece allowance is granted.',
            downside:
              'Using later S/L pieces elsewhere may leave an unmet partner obligation.',
          });
        if (!facts.regionalSupport)
          hazards.push({
            code: 'unsupported-stack-shape',
            detail:
              'The resulting regional stack is outside the checked continuation shapes.',
            downside:
              'Visible pieces may not fit while preserving the ST scoring channel.',
          });
        // A clean payment must not lose solely because it removes the last known
        // hazard. Uncertified continuation is disclosed without inventing damage.
        const paid = resourceAvailable(raw, options)
          ? resource.pendingCenter
              .filter(
                (o) =>
                  Number.isInteger(o.rootId) &&
                  o.rootId > 0 &&
                  !o.lost &&
                  !next.pendingCenter.some((n) => n.rootId === o.rootId) &&
                  o.alternatives.some(
                    (a) =>
                      a.piece === event.type &&
                      a.cells.length === event.cells.length &&
                      a.cells.every(([x, y]) =>
                        event.cells.some(([ex, ey]) => x === ex && y === ey),
                      ),
                  ),
              )
              .map((o) => o.rootId)
          : [];
        hazards.push({
          code: 'continuation-unverified',
          detail: comparison
            ? 'Only this risky placement is verified; its continuation is not certified.'
            : 'Only this placement is verified; no supported continuation was certified in this bounded search.',
          downside:
            'Further play may require an awkward repair or an early stop.',
        });
        const score = [
          debt.length,
          next.pendingCenter.filter((p) => p.lost).length,
          afterCavities.sealed,
          facts.maxHeight,
          -paid.length,
          -event.lines,
          -facts.estimate,
          p.witness.length,
        ];
        candidates.push({
          p: { ...p, state: nextState, event },
          hazards,
          facts,
          score,
          paid,
          resources: resourceFacts(next),
        });
      }
      telemetry.truncated =
        telemetry.truncated || collector.placements.length > 64;
      candidates.sort((a, b) => {
        for (let i = 0; i < a.score.length; i++)
          if (a.score[i] !== b.score[i]) return a.score[i] - b.score[i];
        return 0;
      });
      const chosen = candidates[0];
      if (collector.checkOnly) {
        collector.checked = chosen;
        return finish(supported);
      }
      if (!chosen && supported.target) return finish(supported);
      if (!chosen)
        return finish({
          ...supported,
          reason:
            supported.reason +
            ' No risky fallback passed the remaining-budget and conservative legality/resource/structure checks.',
        });
      const { p, hazards, facts, paid } = chosen,
        step = {
          target: p.event.target,
          witness: p.witness.slice(),
          event: p.event,
          hold: p.witness.includes('HOLD'),
          holdCount: p.witness.filter((a) => a === 'HOLD').length,
          resultContext: context(p.state),
        };
      const search = {
        status: supported.status,
        incomplete:
          incomplete || telemetry.truncated || telemetry.proofIncomplete,
        saferAlternative: comparison
          ? 'supported-finite-alternative-ranked-lower'
          : 'not-certified-within-bounded-search',
        candidateLimit: 64,
        ...(comparison ? { comparison } : {}),
      };
      const region = p.event.cells.every(([x]) => x < 4)
        ? 'Left'
        : p.event.cells.every(([x]) => x >= 4 && x < 7)
          ? 'Center'
          : p.event.cells.every(([x]) => x >= 7)
            ? 'Right'
            : 'across regions';
      return finish({
        status: 'recommended-risky-placement',
        revision: raw.revision,
        context: context(observe(raw)),
        target: step.target,
        witness: step.witness,
        hold: step.hold,
        holdCount: step.holdCount,
        continuation: [step],
        assessment: facts,
        reason: `Risky: ${holdPrompt(step)}Place ${p.event.type} in ${region}. ${hazards.map((h) => h.detail + ' ' + h.downside).join(' ')} ${comparison ? `A supported finite alternative was found but holds this S instead. Placing S now reduces the public S-minus-L surplus from ${comparison.excessBefore} to ${comparison.excessAfter}, accepting the stated D risk. This is not proof that the supported alternative is worse over future play.` : 'A safer move may exist; the search did not certify one.'}`,
        sources: [],
        recommendation: {
          kind: 'risky',
          riskBasis:
            hazards.length === 1 &&
            hazards[0].code === 'continuation-unverified'
              ? 'uncertified-follow-up-only'
              : 'identified-dependency',
          hazards,
          search,
          claim:
            'Legal current placement only; restoration, continued survival and future piece arrival are not proved.',
        },
        evidence: {
          strategy: comparison
            ? 'contextual-risk-allocation'
            : 'explicit-risk-fallback',
          ...(comparison ? { riskComparison: comparison } : {}),
          verifiedLocks: 1,
          resourcePermissions: 'unchanged',
          resourceObligations: { status: 'unverified', ...chosen.resources },
          actualPartnerPayments: paid,
          risk: { hazards, search },
          claim: 'No supported repair certificate is supplied.',
        },
        metrics: {
          ...(comparison
            ? {
                nodes: supported.metrics?.nodes || 0,
                elapsedMs: supported.metrics?.elapsedMs || 0,
                supportedSearch: clone(supported.metrics || {}),
              }
            : supported.metrics),
          certifiedHorizon: 0,
          legalHorizon: 1,
        },
      });
    }

    // Find a bounded ordinary route to one already visible, recognized J-Left
    // repair. Existing cap precedence and protected scoring goals remain intact.
    // Preparations may touch only Center/Right and may not clear or move the target;
    // this is a bounded certificate, not a new heuristic permission to grow Center.
    function visibleLeftRepair(raw, incumbent, options, collector) {
      if (
        !incumbent?.target ||
        incumbent.recommendation?.kind === 'risky' ||
        options.disableVisibleLeftRepair ||
        options.allowHold === false ||
        options.openingPhase !== false ||
        options.commitment ||
        incumbent.retained ||
        incumbent.evidence?.construction ||
        incumbent.evidence?.opening ||
        incumbent.evidence?.commitmentRetained ||
        leftRepairKeys(incumbent.continuation || []).length
      )
        return incumbent;
      const state = observe(raw),
        summary = resourceSummary(state, options);
      if (
        !resourceAvailable(raw, options) ||
        summary.coveredRepair?.cells.length
      )
        return incumbent;
      const phase = H.resolve(state, options.patternHistory),
        root = resourceRoot(raw, options, { extendForced: false }),
        targets = S.geometry(state.board, {
          notches: phase,
        }).left.completions.filter(
          (c) => c.piece === 'J' && c.resultStatus === 'partial-repair',
        );
      options = { ...options, resource: root };
      const visible = [root.active, root.hold, ...root.queue].filter(
        (p) => p?.type === 'J' && p.id > 0,
      );
      const goal = cycleResources(incumbent.continuation || []);
      if (
        !targets.length ||
        !visible.length ||
        goal.tsds ||
        goal.quads ||
        goal.pocket ||
        !collector.placements?.length
      )
        return incumbent;
      const now = options.now || (() => Date.now()),
        deadline = options.deadline ?? Infinity,
        total = options.maxNodes ?? 45000,
        spent = incumbent.metrics?.nodes || 0,
        cap = Math.min(12000, Math.max(0, total - spent));
      const started = Date.now(),
        initial = {
          ...assess(state.board),
          state,
          notches: phase,
          resources: root,
          coveredRepair: summary.coveredRepair,
        };
      let used = 0,
        incomplete = false;
      const telemetry = {
        attempted: true,
        selected: false,
        reason: 'no-complete-visible-J-repair',
        nodeCap: cap,
        width: 4,
        maxDepth: 7,
        scope:
          'literal visible J and recognized Left landing; non-scoring Center/Right preparations only; unchanged ordinary cap precedence',
      };
      const finish = (result) => ({
        ...result,
        metrics: {
          ...result.metrics,
          nodes: spent + used,
          elapsedMs: (incumbent.metrics?.elapsedMs || 0) + Date.now() - started,
          visibleLeftRepair: { ...telemetry, visited: used, incomplete },
        },
      });
      const available = () => now() < deadline && used < cap,
        spend = (n) => {
          if (!available() || used + n > cap) {
            incomplete = true;
            return false;
          }
          used += n;
          return true;
        };
      if (!available()) {
        telemetry.reason = 'shared-budget';
        return finish(incumbent);
      }
      // The root and every later state contain literal public inventory only.
      const live = (n) =>
          [n.resources.active, n.resources.hold, ...n.resources.queue].filter(
            Boolean,
          ),
        eligible = (n) =>
          visible.filter((p) => live(n).some((q) => q.id === p.id));
      let layer = [{ state, resources: root, notches: phase, path: [] }];
      for (let depth = 0; depth < 7 && layer.length && available(); depth++) {
        const children = [];
        for (const n of layer) {
          if (!available()) break;
          // Try recognized target witnesses before broad placement enumeration.
          // Real replay, HOLD flow, identity, policy and endpoint checks remain below.
          const direct = [];
          let held = n.state;
          for (let holds = 0; holds <= 2; holds++) {
            if (holds) {
              const next = R.move(held, 'HOLD');
              if (next === held || next.topOut) break;
              held = next;
            }
            if (held.active?.type !== 'J') continue;
            for (const target of targets) {
              const witness = [...Array(holds).fill('HOLD'), ...target.witness];
              if (!spend(witness.length)) break;
              const r = R.replay(n.state, witness);
              if (r.valid && r.events.length === 1)
                direct.push({
                  state: r.state,
                  event: r.events[0],
                  target: r.events[0].target,
                  witness,
                  hold: holds > 0,
                  holdCount: holds,
                });
            }
          }
          const inspect = (p) => {
            if (!available()) return null;
            const piece = placedResource(n.resources, p.witness),
              isReserved = visible.some((q) => q.id === piece?.id),
              payment =
                isReserved &&
                targets.some(
                  (t) =>
                    centerCellsKey(t.cells) === centerCellsKey(p.event.cells),
                );
            if (
              p.event.lines ||
              p.event.topOut ||
              !ordinaryRightEligible(p.event) ||
              !ordinaryCenterEligible(n.state, p, n.notches)
            )
              return null;
            if (
              (isReserved && !payment) ||
              (!payment && p.event.cells.some(([x]) => x < 4))
            )
              return null;
            // Root enumeration can include the ordinary planner's forced bag tail.
            // Replaying against this literal state removes that synthetic supply.
            if (!spend(p.witness.length)) return null;
            const replay = R.replay(n.state, p.witness);
            if (
              !replay.valid ||
              replay.events.length !== 1 ||
              JSON.stringify(replay.events[0]) !== JSON.stringify(p.event)
            )
              return null;
            p = { ...p, state: replay.state, event: replay.events[0] };
            const child = nodeFor(
              { ...p, ...policyWitnesses(n.state) },
              n.path.length ? n : null,
              initial,
              0,
            );
            if (
              child.cycleDebt ||
              !child.notchValid ||
              child.assessment.maxHeight >= 20 ||
              child.resources.pendingCenter.some((q) => q.lost) ||
              child.cavityDebt.length ||
              child.coveredRepairDebt.length
            )
              return null;
            if (payment) {
              const goal = child.path.at(-1).structuralEvidence.leftRepair;
              if (
                !goal ||
                goal.pieceId !== piece.id ||
                !certifiedCavities(child) ||
                !child.assessment.regionalSupport
              )
                return null;
              const a = child.assessment,
                b = incumbent.assessment;
              // A protected deficit is not permission for a higher or less safe stack.
              // Require an actual Left improvement over the incumbent, and a supported
              // Center endpoint. Existing committed goals were excluded at admission.
              if (
                !b ||
                a.maxHeight > b.maxHeight ||
                a.sealed > b.sealed ||
                a.leftSealed > b.leftSealed ||
                a.structure.left.covered > b.structure.left.covered ||
                a.left.height > b.left.height ||
                a.left.roughness >= b.left.roughness ||
                !supportedCenterPattern(a.structure.center) ||
                child.centerContinuityDebt
              )
                return null;
              const steps = child.path.map(({ state, ...p }) => ({
                  ...p,
                  resultContext: context(state),
                })),
                units = steps.reduce((n, p) => n + p.witness.length, 0);
              if (!spend(units * 3)) return null;
              const resources = checkedResourceEndpoint(state, steps, {
                ...options,
                maxNodes: cap - used,
                deadline,
                now,
              });
              used += resources.visited || 0;
              const repair =
                  resources.valid &&
                  checkedCoveredRepair(state, steps, options),
                access =
                  repair && available()
                    ? A.prefix(state, steps, {
                        notches: phase,
                        maxNodes: cap - used,
                        deadline,
                        now,
                      })
                    : null;
              used += access?.visited || 0;
              if (
                !resources.valid ||
                !repair ||
                access?.reachable !== true ||
                used > cap ||
                now() >= deadline
              )
                return null;
              const entry = R.tDoubleAccess(child.state.board, {
                maxNodes: cap - used,
                deadline,
                now,
              });
              used += entry.visited;
              if (
                !entry.complete ||
                used > cap ||
                now() >= deadline ||
                (b.right.entry?.status === 'reachable-if-T-available' &&
                  !entry.reachable)
              )
                return null;
              child.assessment.right.entry = {
                status: entry.reachable
                  ? 'reachable-if-T-available'
                  : 'unreachable',
                witness: entry.witness || null,
                target: entry.event?.target || null,
              };
              telemetry.selected = true;
              telemetry.reason = 'visible-J-repairs-recognized-Left-deficit';
              telemetry.pieceId = piece.id;
              telemetry.cells = clone(goal.cells);
              telemetry.paymentLock = steps.length;
              const first = steps[0],
                presentation = advicePresentation(steps, child.assessment);
              return finish({
                ...incumbent,
                ...presentation,
                target: first.target,
                witness: first.witness,
                hold: first.hold,
                holdCount: holdCount(first),
                continuation: repair.steps,
                assessment: child.assessment,
                reason: presentation.reason,
                evidence: {
                  strategy: 'canonical-right-ST',
                  cycleResources: cycleResources(steps),
                  verifiedLocks: steps.length,
                  cycleDebt: 0,
                  futureNotches: child.notches,
                  structure: child.assessment.structure,
                  knownPieceHorizon: state.queue.length + 1,
                  regionalSupport: true,
                  cavityRepair: {
                    status: 'verified-prefix-repaired',
                    outstandingCells: child.cavityDebt,
                  },
                  initialSealed: initial.sealed,
                  endpointSealed: child.assessment.sealed,
                  endpointTEntry: child.assessment.right.entry.status,
                  coveredRepair: repair.proof,
                  coveredRepairPlan: repair.plan,
                  resourceObligations: {
                    status: 'checked',
                    binding: resourceBinding(state, options),
                    delayedDPlans: resources.delayedDPlans,
                    checkedIExits: resources.checkedIExits,
                    ...resourceFacts(resources.resource),
                  },
                  gapAccess: access,
                  claim:
                    'Finite executable J-Left repair; continued play is not guaranteed.',
                },
                metrics: {
                  ...incumbent.metrics,
                  certifiedHorizon: steps.length,
                },
              });
            }
            if (eligible(child).length) children.push(child);
            return null;
          };
          for (const p of direct) {
            const result = inspect(p);
            if (result) return result;
          }
          if (!available()) break;
          const enumeration =
            depth === 0
              ? {
                  placements: collector.placements,
                  visited: 0,
                  complete: collector.complete,
                }
              : R.placements(n.state, { maxNodes: cap - used, deadline, now });
          used += enumeration.visited;
          if (!enumeration.complete) incomplete = true;
          for (const p of enumeration.placements) {
            const result = inspect(p);
            if (result) return result;
          }
        }
        const seen = new Set();
        layer = orderContinuations(children)
          .filter((n) => {
            const key = nodeKey(n);
            if (seen.has(key)) return false;
            seen.add(key);
            return true;
          })
          .slice(0, 4);
      }
      if (!available()) incomplete = true;
      return finish(incumbent);
    }

    // Optional exact-public repair search. It only extends the already selected
    // first placement, retaining one O instance until it actually repays covered
    // cells. Seven locks/width four are engineering bounds, not source criteria.
    function reservedPiecePlan(raw, incumbent, options, collector) {
      if (
        !incumbent?.target ||
        options.disableReservedPiecePlan ||
        options.allowHold === false ||
        options.openingPhase !== false ||
        options.commitment ||
        incumbent.evidence?.construction ||
        incumbent.evidence?.opening
      )
        return incumbent;
      const s = extendForced(observe(raw)),
        summary = resourceSummary(raw, options),
        root = resourceRoot(raw, options),
        pending = root.pendingCenter;
      const reserve = [root.active, root.hold].find((p) => p?.type === 'O'),
        extraS = [root.active, root.hold, ...root.queue].filter(
          (p) => p?.type === 'S',
        );
      if (
        !reserve ||
        pending.length !== 1 ||
        pending[0].family !== 'SL' ||
        pending[0].lost ||
        !extraS.length ||
        !resourceAvailable(raw, options) ||
        !collector.placements?.length
      )
        return incumbent;
      const now = options.now || (() => Date.now()),
        deadline = options.deadline ?? Infinity,
        total = options.maxNodes ?? 45000,
        spent = incumbent.metrics?.nodes || 0,
        cap = Math.min(12000, Math.max(0, total - spent));
      let used = 0,
        incomplete = false;
      const started = Date.now(),
        phase = H.resolve(raw, options.patternHistory),
        maxDepth = Math.min(7, 1 + s.queue.length + (s.hold ? 1 : 0));
      const telemetry = {
        attempted: true,
        selected: false,
        reason: 'no-complete-reserved-repair',
        nodeCap: cap,
        width: 4,
        maxDepth,
        visited: 0,
        rootId: pending[0].rootId,
        reservedId: reserve.id,
        scope:
          'same-first-placement; actual reserved-O repair and known-SL closure; public-only',
      };
      const finish = (result) => ({
        ...result,
        metrics: {
          ...result.metrics,
          nodes: spent + used,
          elapsedMs:
            (incumbent.metrics?.elapsedMs || 0) +
            Math.max(0, Date.now() - started),
          reservedPiecePlan: { ...telemetry, visited: used, incomplete },
        },
      });
      const bounded = () => now() < deadline && used < cap;
      if (!bounded()) {
        telemetry.reason = 'shared-budget';
        return finish(incumbent);
      }
      let first = collector.placements.filter(
        (p) =>
          JSON.stringify(p.event) ===
            JSON.stringify(incumbent.continuation?.[0]?.event) &&
          holdCount(p) === holdCount(incumbent),
      );
      // The selected first lock may use a symmetric pose omitted by ordinary
      // reduction. Preserve that exact target/witness, rather than substitute the
      // collector's alias or trust an incumbent's claimed endpoint.
      const selected = incumbent.continuation?.[0];
      if (
        !first.length &&
        selected?.witness.length &&
        used + selected.witness.length <= cap &&
        bounded()
      ) {
        used += selected.witness.length;
        const replay = R.replay(s, selected.witness);
        if (
          replay.valid &&
          replay.events.length === 1 &&
          JSON.stringify(replay.events[0]) === JSON.stringify(selected.event)
        ) {
          const p = {
            state: replay.state,
            event: replay.events[0],
            target: replay.events[0].target,
            witness: selected.witness,
            hold: selected.witness.includes('HOLD'),
            holdCount: selected.witness.filter((a) => a === 'HOLD').length,
          };
          if (
            collector.placements.some(
              (q) =>
                ordinaryPlacementOutcomeKey(p) ===
                ordinaryPlacementOutcomeKey(q),
            )
          )
            first = [p];
        }
      }
      let layer = [
        {
          state: s,
          resource: root,
          notches: phase,
          path: [],
          debt: summary.coveredRepair?.cells || [],
          everDebt: false,
          paid: false,
          extraPaid: false,
          score: 0,
        },
      ];
      for (
        let depth = 0;
        depth < maxDepth && layer.length && bounded();
        depth++
      ) {
        const children = [];
        for (const n of layer) {
          if (!bounded()) {
            incomplete = true;
            break;
          }
          const canPay =
            n.everDebt &&
            n.debt.length &&
            !n.resource.pendingCenter.length &&
            n.extraPaid;
          const enumeration =
            depth === 0
              ? { placements: first, visited: 0, complete: true }
              : R.placements(n.state, {
                  allowHold: canPay,
                  maxNodes: cap - used,
                  deadline,
                  now,
                });
          used += enumeration.visited;
          if (!enumeration.complete) incomplete = true;
          telemetry.depth = depth + 1;
          for (const p of enumeration.placements) {
            if (!bounded()) {
              incomplete = true;
              break;
            }
            const piece = placedResource(n.resource, p.witness),
              event = p.event;
            if (
              !piece ||
              !S.canonicalClear(event) ||
              event.topOut ||
              !ordinaryRightEligible(event) ||
              assess(p.state.board).maxHeight >= 19
            )
              continue;
            const nextPhase = S.advanceNotches(n.state.board, p, n.notches);
            if (
              !nextPhase.valid ||
              S.transition(n.state, p, undefined, { notches: n.notches })
                .cycleViolations.length
            )
              continue;
            const resource = M.step(n.state, p, n.resource);
            if (
              resource.violations.length ||
              resource.pendingCenter.some((q) => q.lost) ||
              M.hasSevereS(resource)
            )
              continue;
            const debt = A.repairStep(
                n.state.board,
                p.state.board,
                event,
                n.debt,
                nextPhase.pattern,
              ),
              created = A.newlyCovered(
                n.state.board,
                p.state.board,
                event,
                nextPhase.pattern,
              );
            if (
              debt.length > 4 ||
              S.cavityRepairDebt(
                S.cavityFacts(n.state.board),
                S.cavityFacts(p.state.board),
                event,
              ).length
            )
              continue;
            const payment = piece.id === reserve.id;
            // Merely consuming O is not paying a plan. It must fill the outstanding
            // actual repair cells, rather than erase them through a guessed future.
            if (
              payment &&
              (!n.everDebt || !n.debt.length || debt.length || event.lines)
            )
              continue;
            const paid = n.paid || payment,
              extraPaid = n.extraPaid || extraS.some((q) => q.id === piece.id),
              path = [...n.path, p];
            const g = S.geometry(p.state.board, { notches: nextPhase.pattern });
            const child = {
              state: p.state,
              resource,
              notches: nextPhase.pattern,
              path,
              debt,
              everDebt: n.everDebt || created.length > 0,
              paid,
              extraPaid,
              score:
                resource.pendingCenter.length * 8 +
                debt.length * 2 +
                Math.max(...g.left.profile) +
                g.left.roughness -
                3 * path.reduce((sum, q) => sum + q.event.lines, 0),
            };
            if (
              paid &&
              extraPaid &&
              !resource.pendingCenter.length &&
              !debt.length &&
              assess(p.state.board).regionalSupport
            ) {
              const initial = {
                ...assess(s.board),
                state: s,
                notches: phase,
                resources: root,
                coveredRepair: summary.coveredRepair,
              };
              let assembled = null;
              for (const step of path)
                assembled = nodeFor(
                  { ...step, ...policyWitnesses(assembled?.state ?? s) },
                  assembled,
                  initial,
                  0,
                );
              if (
                assembled.cycleDebt ||
                !assembled.notchValid ||
                !certifiedCavities(assembled)
              )
                continue;
              const steps = assembled.path.map(({ state, ...p }) => ({
                ...p,
                resultContext: context(state),
              }));
              const resourceProof = checkedResourceEndpoint(s, steps, {
                ...options,
                maxNodes: cap - used,
                deadline,
                now,
              });
              used += resourceProof.visited || 0;
              const repair = checkedCoveredRepair(s, steps, options),
                access =
                  resourceProof.valid && repair
                    ? A.prefix(s, steps, {
                        notches: phase,
                        maxNodes: cap - used,
                        deadline,
                        now,
                      })
                    : null;
              used += access?.visited || 0;
              if (
                resourceProof.valid &&
                repair &&
                access?.reachable === true &&
                used <= cap &&
                now() < deadline
              ) {
                telemetry.selected = true;
                telemetry.reason = 'reserved-O-restores-actual-covered-cells';
                const assessment = assembled.assessment,
                  presentation = advicePresentation(steps, assessment),
                  first = steps[0];
                return finish({
                  ...incumbent,
                  ...presentation,
                  target: first.target,
                  witness: first.witness,
                  hold: first.hold,
                  holdCount: holdCount(first),
                  continuation: repair.steps,
                  assessment,
                  reason:
                    presentation.reason +
                    ' Keep the O reserved for the checked repair later in this sequence.',
                  evidence: {
                    strategy: 'canonical-right-ST',
                    verifiedLocks: steps.length,
                    knownPieceHorizon: s.queue.length + 1,
                    cycleDebt: 0,
                    cycleResources: cycleResources(steps),
                    futureNotches: assembled.notches,
                    structure: assessment.structure,
                    structuralScore: assembled.structuralScore,
                    structuralRank: assembled.rank,
                    regionalSupport: assessment.regionalSupport,
                    initialSealed: assess(s.board).sealed,
                    endpointSealed: assessment.sealed,
                    coveredRepair: repair.proof,
                    coveredRepairPlan: repair.plan,
                    resourceObligations: {
                      status: 'checked',
                      binding: M.rootBinding(resourceProof.resource),
                      ...resourceFacts(resourceProof.resource),
                    },
                    gapAccess: access,
                    reservedPiecePlan: {
                      reservedId: reserve.id,
                      paymentLock: path.length,
                      claim:
                        'Actual public finite repair, not indefinite sustainability.',
                    },
                    claim:
                      'Finite executable prefix; endpoint estimates are not a sustainability guarantee.',
                  },
                  metrics: {
                    ...incumbent.metrics,
                    certifiedHorizon: steps.length,
                  },
                });
              }
            }
            if (!paid) children.push(child);
          }
        }
        const seen = new Set();
        layer = children
          .sort((a, b) => a.score - b.score)
          .filter((n) => {
            const key = JSON.stringify([
              n.state.board,
              M.binding(n.resource),
              n.debt,
            ]);
            if (seen.has(key)) return false;
            seen.add(key);
            return true;
          })
          .slice(0, 4);
      }
      if (!bounded()) incomplete = true;
      return finish(incumbent);
    }

    // The handoff may use the ordinary supported selector, but not its separate
    // risky fallback, contextual risk preference or Reset dispatcher. It starts
    // without the just-completed opening route or any serialized routing hint.
    function supportedMaintenanceDecision(raw, options) {
      const collector = {
        key: null,
        placements: null,
        complete: false,
        started: Date.now(),
      };
      try {
        collector.key = stateKey(extendForced(observe(raw)));
      } catch {}
      options = {
        ...options,
        disableOpening: true,
        openingPhase: false,
        openingClear: null,
        openingSource: null,
        openingRepair: null,
        openingForecast: null,
        handoffRecovery: null,
        previous: null,
        commitment: null,
        constructionPrevious: null,
        pendingLHint: null,
        [supportedMaintenanceOnly]: true,
        [riskRootCollector]: collector,
      };
      const initial = ordinaryPlanRequest(raw, options);
      return classifySupported(
        supportedPreferences(raw, initial, options, collector),
      );
    }
    function supportedPreferences(raw, initial, options, collector) {
      if (initial.evidence?.contourRoute) return initial;
      return visibleLeftRepair(
        raw,
        reservedPiecePlan(raw, initial, options, collector),
        options,
        collector,
      );
    }

    function decide(raw, options = {}) {
      return withLookupDiagnostics(raw, () =>
        queryRequest(() => {
          try {
            const state = observe(raw);
            if (
              R.validate(state).length ||
              (state.bag && B.validate(state.bag).length)
            )
              return planCore(raw, options);
            options = prepareResourceOptions(state, options);
          } catch (error) {
            try {
              if (!raw || R.validate(observe(raw)).length)
                return planCore(raw, options);
            } catch {
              return planCore(raw, options);
            }
            return unavailableResources(raw, error.message);
          }
          if (!resourceAvailable(raw, options))
            return unavailableResources(
              raw,
              resourceInput(raw, options).reason,
            );
          const now = options.now || (() => Date.now()),
            deadline =
              options.deadline ??
              (options.timeMs === undefined
                ? Infinity
                : now() + options.timeMs),
            collector = {
              key: null,
              placements: null,
              complete: false,
              started: Date.now(),
            };
          try {
            collector.key = stateKey(extendForced(observe(raw)));
          } catch {}
          options = {
            ...options,
            now,
            deadline,
            [riskRootCollector]: collector,
          };
          const total = options.maxNodes ?? 45000,
            begin = now();
          const local = immediateMaintenance(raw, {
            ...options,
            maxNodes: Math.min(6000, total),
            deadline: Number.isFinite(deadline)
              ? Math.min(deadline, begin + Math.max(0, deadline - begin) / 4)
              : Infinity,
          });
          const remaining = {
            ...options,
            maxNodes: Math.max(0, total - local.nodes),
          };
          collector.checkCenterJ =
            options.openingPhase === false &&
            !local.candidate &&
            !options.previous &&
            !options.commitment &&
            !options.handoffRecovery;
          const initial = decideRequest(raw, remaining);
          if (initial.evidence?.strategy === 'reset-coach')
            return {
              ...initial,
              metrics: {
                ...initial.metrics,
                nodes: (initial.metrics?.nodes || 0) + local.nodes,
                immediateMaintenance: local.telemetry,
              },
            };
          const result = supportedPreferences(
            raw,
            initial,
            remaining,
            collector,
          );
          if (!result.target && local.candidate) {
            local.telemetry.selected = true;
            return {
              ...local.candidate,
              metrics: {
                ...result.metrics,
                nodes: (result.metrics?.nodes || 0) + local.nodes,
                certifiedHorizon: 0,
                legalHorizon: 1,
                immediateMaintenance: local.telemetry,
              },
              evidence: {
                ...local.candidate.evidence,
                budgetExhausted: result.status === 'budget-exhausted',
                searchIncomplete: true,
              },
            };
          }
          const selected = result.target
            ? classifySupported(result)
            : riskyFallback(raw, result, remaining, collector);
          if (
            !selected.target &&
            local.telemetry.rejections['tsd-uses-protected-notch']
          )
            selected.reason +=
              ' A reachable T-spin double uses a protected column 7 notch. The current scoring cycle reserves that opening.';
          return {
            ...selected,
            metrics: {
              ...selected.metrics,
              nodes: (selected.metrics?.nodes || 0) + local.nodes,
              immediateMaintenance: local.telemetry,
            },
          };
        }),
      );
    }
    // Once a Reset is active, a retained first T may create a Left floor
    // needing the same I that scores a Right quad. Compare a fresh prefix
    // only at spawn. The public payment proof is a witness, not a new plan
    // to carry through the remaining Reset.
    function beforeFirstResetT(raw, retained, options) {
      const spawn = R.spawn('T'),
        first = retained.continuation[0],
        { now, deadline, maxNodes } = options,
        { state: ledger, inventory } = options.obligationContext || {};
      if (
        retained.evidence.resetSelection.status !== 'active' ||
        retained.evidence.reset.progress !== 0 ||
        retained.continuation.length !== 1 ||
        first.hold ||
        first.event.type !== 'T' ||
        !first.event.cells.every(([x]) => x < 4) ||
        first.event.spin !== 'none' ||
        first.event.lines ||
        raw.active?.type !== 'T' ||
        raw.active.x !== spawn.x ||
        raw.active.y !== spawn.y ||
        raw.active.rotation !== spawn.rotation ||
        raw.active.lastRotation ||
        !raw.canHold ||
        options.allowHold === false ||
        raw.hold !== 'L' ||
        raw.queue[0] !== 'Z' ||
        raw.queue[1] !== 'I' ||
        raw.queue.filter((p) => p === 'I').length !== 1 ||
        !['O', 'J', 'S'].every((t) => raw.queue.includes(t)) ||
        (options.depth ?? 7) < 7 ||
        !ledger?.account?.allocationVerified ||
        ledger.center.pending.length ||
        ledger.center.debt.length ||
        ledger.dPending ||
        ledger.leftGoals.length ||
        ledger.safety.coveredCells.length ||
        !ledger.account.reset ||
        ledger.account.reset.inheritedCovered?.length ||
        inventory?.hold?.type !== raw.hold ||
        raw.queue.length !== 6 ||
        inventory.queue?.length !== raw.queue.length ||
        !inventory.queue.every(
          (item, i) => item && item.type === raw.queue[i],
        ) ||
        leftIJobs(raw.board)
      )
        return retained;

      const started = now();
      let used = 0,
        incomplete = false;
      const room = () => !incomplete && used < maxNodes && now() < deadline;
      const bounds = () => ({ ...options, maxNodes: maxNodes - used });
      function verify(path) {
        if (!room()) return;
        const r = Reset.check(raw, path, bounds());
        used += r.visited;
        if (!r.valid) {
          if (r.reason === 'reset-validation-budget' || !r.reason)
            incomplete = true;
          return;
        }
        if (
          !room() ||
          r.node.done ||
          r.node.resource.hasUnclassified ||
          r.repair.outstandingCells.length
        )
          return;
        return r.node;
      }
      const moves = (node, allowHold = false) => {
        if (!room()) return [];
        const r = R.placements(node.state, {
          allowHold,
          now,
          deadline,
          maxNodes: maxNodes - used,
        });
        used += r.visited;
        if (!r.complete) incomplete = true;
        return room() ? r.placements : [];
      };
      const right = (e) => e.cells.every(([x]) => x >= 7);
      const clean = (r) =>
        !r.pendingCenter.length &&
        !r.hangingS.length &&
        !r.hangingL.length &&
        !r.violations.length;
      const same = (a, b) => JSON.stringify(a) === JSON.stringify(b);
      // The same I, placement and cleared rows must be available on both
      // paths. Verify the actual cap before comparing it with a delayed one.
      function quad(node, reference) {
        if (node.resource.active?.id !== inventory.queue[1].id) return;
        for (const move of moves(node)) {
          const e = move.event;
          if (
            e.type !== 'I' ||
            e.lines !== 4 ||
            !right(e) ||
            (reference &&
              (!same(e, reference.path.at(-1).event) ||
                !same(move.witness, reference.path.at(-1).witness)))
          )
            continue;
          const v = verify([...node.path, move]);
          if (v) return v;
        }
      }
      function original(node) {
        for (const p of moves(node)) {
          if (p.event.type !== 'Z' || p.event.lines || !right(p.event))
            continue;
          const capped = verify([...node.path, p]);
          const r = capped && quad(capped);
          if (r && leftIJobs(r.state.board) && clean(r.resource)) return r;
        }
      }
      // Close the affected S, the postponed Right cap and a literal O/J
      // Center pair. Each placement uses this branch's actual next identity.
      const capZ = 1,
        leftS = 2,
        centerO = 4,
        centerJ = 8;
      function paid(node, reference, owed, flags = 0) {
        if (leftIJobs(node.state.board)) return;
        if (node.path.length === 7) {
          if (
            flags === (capZ | leftS | centerO | centerJ) &&
            clean(node.resource) &&
            node.state.board.every(
              (row, y) => row.slice(7) === reference.state.board[y].slice(7),
            )
          )
            return node;
          return;
        }
        for (const p of moves(node, true)) {
          const e = p.event,
            count = holdCount(p),
            id = (count ? node.resource.hold : node.resource.active)?.id;
          if (e.lines || count > 1 || !id || leftIJobs(p.state.board)) continue;
          let step;
          if (e.type === 'Z' && id === inventory.queue[0].id && right(e))
            step = capZ;
          else if (
            e.type === 'S' &&
            id === owed &&
            e.cells.every(([x]) => x < 4)
          )
            step = leftS;
          else if (e.cells.every(([x]) => x >= 4 && x < 7)) {
            if (e.type === 'O') step = centerO;
            if (e.type === 'J' && flags & centerO) step = centerJ;
          }
          if (!step || flags & step) continue;
          const n = verify([...node.path, p]);
          if (!n) continue;
          const r = n.resource;
          if (
            step === centerO &&
            !(
              r.pendingCenter.length === 1 &&
              r.pendingCenter[0].family === 'OJ' &&
              r.pendingCenter[0].rootId === id
            )
          )
            continue;
          if (step === centerJ && r.pendingCenter.length) continue;
          if (step === leftS && r.hangingS.length) continue;
          const result = paid(n, reference, owed, flags | step);
          if (result) return result;
          if (!room()) return;
        }
      }
      let proof;
      function trial() {
        const plain = verify([first]);
        if (!plain || !clean(plain.resource) || !leftIJobs(plain.state.board))
          return;
        const reference = original(plain);
        if (!reference || !room()) return;
        // A subsearch can propose only L then T. A full-depth public
        // check must certify their payments before either move changes.
        const fresh = Reset.plan(raw, { ...bounds(), depth: 2 });
        used += fresh?.metrics?.nodes || 0;
        if (
          !room() ||
          !fresh?.target ||
          fresh.evidence.budgetExhausted ||
          fresh.continuation.length !== 2 ||
          fresh.continuation[0].event.type !== 'L' ||
          fresh.continuation[1].event.type !== 'T' ||
          !fresh.continuation.every(
            (p) => holdCount(p) === 1 && p.event.cells.every(([x]) => x < 4),
          )
        )
          return;
        const setup = verify(fresh.continuation.slice(0, 1));
        if (!setup || leftIJobs(setup.state.board)) return;
        const improved = verify(fresh.continuation);
        if (
          !improved ||
          leftIJobs(improved.state.board) ||
          improved.resource.resetProgress !== 1
        )
          return;
        const score = quad(improved, reference);
        if (
          !score ||
          score.resource.hangingS.length !== 1 ||
          score.resource.pendingCenter.length
        )
          return;
        const owed = score.resource.hangingS[0].id;
        if (!inventory.queue.some((v) => v.id === owed && v.type === 'S'))
          return;
        const exit = paid(score, reference, owed);
        if (!exit || !room()) return;
        proof = {
          reference: reference.path.map((p) => p.witness),
          route: exit.path.map((p) => p.witness),
        };
        return fresh;
      }
      const offered = trial();
      const finished = now(),
        exhausted = incomplete || used >= maxNodes || finished >= deadline;
      const choice = offered && !exhausted ? offered : retained;
      choice.metrics = {
        ...choice.metrics,
        elapsedMs: finished - started,
        firstResetNodes: used,
        ...(choice === offered ? { checkedFirstReset: proof } : {}),
      };
      if (exhausted) choice.evidence.budgetExhausted = true;
      return choice;
    }
    function decideRequest(raw, options = {}) {
      const now = options.now || (() => Date.now()),
        deadline =
          options.deadline ??
          (options.timeMs === undefined ? Infinity : now() + options.timeMs),
        budgetTracker = { nodes: 0 },
        limit = options.maxNodes ?? 45000;
      options = { ...options, now, deadline };
      const savedReset =
        options.commitment?.advice?.evidence?.strategy === 'reset-coach'
          ? options.commitment.advice
          : options.previous?.evidence?.strategy === 'reset-coach'
            ? options.previous
            : null;
      if (savedReset) {
        const retained = Reset.retain(raw, savedReset, {
          ...options,
          budgetTracker,
          maxNodes: limit,
        });
        if (retained) {
          const selected =
            options.commitment?.advice === savedReset
              ? (retained.evidence.reset.progress === 0
                  ? beforeFirstResetT
                  : Reset.chooseFinish)(raw, retained, {
                  ...options,
                  maxNodes: Math.max(0, limit - budgetTracker.nodes),
                })
              : retained;
          return {
            ...selected,
            metrics: {
              ...selected.metrics,
              nodes:
                budgetTracker.nodes +
                (selected.metrics.spinFinishNodes || 0) +
                (selected.metrics.firstResetNodes || 0),
              revalidationNodes: budgetTracker.nodes,
            },
          };
        }
      }
      {
        const reset = resetDispatch(raw, {
          ...options,
          maxNodes: Math.max(0, limit - budgetTracker.nodes),
        });
        if (reset)
          return {
            ...reset,
            metrics: {
              ...reset.metrics,
              nodes: (reset.metrics?.nodes || 0) + budgetTracker.nodes,
              revalidationNodes: budgetTracker.nodes,
            },
          };
      }
      const previous = savedReset ? null : options.previous;
      const recovery = options.handoffRecovery
        ? {
            attempted: true,
            retained: false,
            nodes: 0,
            reason: options.commitment ? 'existing-commitment' : 'not-checked',
          }
        : null;
      const recovered =
        recovery && !options.commitment
          ? retainHandoffRecovery(
              raw,
              { ...options, budgetTracker, maxNodes: limit },
              recovery,
            )
          : null;
      if (recovered)
        return {
          ...recovered,
          metrics: {
            ...recovered.metrics,
            nodes: budgetTracker.nodes,
            revalidationNodes: budgetTracker.nodes,
            handoffRecovery: recovery,
          },
        };
      if (previous?.evidence?.construction)
        options = { ...options, constructionPrevious: previous };
      const retained =
        !options.commitment && previous
          ? revalidate(raw, previous, {
              ...options,
              budgetTracker,
              maxNodes: Math.max(0, limit - budgetTracker.nodes),
            })
          : null;
      if (retained && !retained.evidence?.pendingLStage)
        return recovery
          ? {
              ...retained,
              metrics: {
                ...retained.metrics,
                nodes: budgetTracker.nodes,
                revalidationNodes: budgetTracker.nodes,
                handoffRecovery: recovery,
              },
            }
          : retained;
      const result = plan(raw, {
        ...options,
        handoffRecovery: null,
        maxNodes: Math.max(0, limit - budgetTracker.nodes),
      });
      return budgetTracker.nodes || recovery
        ? {
            ...result,
            metrics: {
              ...result.metrics,
              nodes: (result.metrics?.nodes || 0) + budgetTracker.nodes,
              revalidationNodes: budgetTracker.nodes,
              ...(recovery ? { handoffRecovery: recovery } : {}),
            },
          }
        : result;
    }

    return Object.freeze({
      importCandidateResources,
      checkedCoveredRepair,
      pendingSLAllocationComparison,
      qualifiedSLTailOrder,
      compareSLTail,
      visibleSLTailComparison,
      ordinarySAllocationComparison,
      slAllocationStep,
      placedResource,
      certifyStrongestAllocation,
      publicDrawHorizon,
      exactAllocationPrefix,
      supportedSLComparison,
      preserveExtraZ,
      orderContinuations,
      advicePresentation,
      observe,
      assess,
      plan: (...args) => M.discloseAdvice(plan(...args)),
      decide: (raw, options = {}) =>
        withRootHoldIdentity(raw, options, () =>
          M.discloseAdvice(decide(raw, options)),
        ),
      captureHandoffRecovery,
      resetSelection,
      startPatternHistory: H.start,
      updatePatternHistory: H.update,
      resolvePatternHistory: H.resolve,
      gapAccess: A.check,
      checkAccessPrefix: A.prefix,
      startOpeningSession,
      updateOpeningSession,
      acceptOpeningResult,
      captureOpeningForecast,
      advanceOpeningForecast,
      revalidateOpeningForecast,
      revalidate: (raw, previous, options = {}) =>
        withRootHoldIdentity(raw, options, () =>
          M.discloseAdvice(revalidate(raw, previous, options)),
        ),
      advance: (...args) => M.discloseAdvice(advance(...args)),
      cavityRepairDebt,
      continueCommitment: (...args) =>
        M.discloseAdvice(continueCommitment(...args)),
      cycleResources,
      resourceGoal,
      resourceGoalPrefix,
      scoringSchedule,
      scoringReplacement,
      centerReservationStep,
      centerContinuityStep,
      ordinaryCenterEligible,
      ordinaryRightEligible,
      ordinaryPlacementOutcomes,
    });
  },
);
