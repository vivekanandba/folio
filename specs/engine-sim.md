# Simulation machines

**Code:** `src/sim/models.ts` (pure), `src/sim/engine.ts` (DOM)
**Gates:** `tests/sim-models.test.ts`, `tests/content-contract.test.ts`, smoke

## Trust model

- Content JSON selects a model **by id** from the `SIM_MODELS` registry and
  sets numeric knobs. No eval, no arbitrary code path. *(content-contract:
  linter whitelist ≡ registry keys)*
- Models are pure: `init(params) → state`, `step(state, params, dt)` mutates
  state only. No DOM imports, so they run under plain node. *(sim-models
  imports them directly)*

## Invariants

1. Every model survives a 60-sim-second run with **finite readout scalars**
   and populated series. *(sim-models: "every model survives")*
2. `queue`: p99 ≈ service time below capacity; queue and p99 diverge past
   `servers × 1000/serviceMs`. The knee must be real, not decorative.
3. `failover`: observed availability converges to MTBF/(MTBF+MTTR); design
   nines are the exact analytic `1 − u^n`. Kill-a-node must never crash on an
   empty fleet.
4. `compound`: gross curve within 3% of the closed-form SIP future value;
   fee drag strictly reduces the corpus.
5. `retention`: recall decays as `exp(−t/S)`; the review action strictly
   grows stability.
6. `glidepath`: equity share is the exact linear interpolation from
   equityStart to equityEnd over targetYears (deterministic despite return
   noise) and holds at equityEnd past target; the crash action costs exactly
   30% × current equity share — early crashes must hurt >2× more than
   post-glide ones. *(sim-models: "glidepath")*
7. `quorum`: the consistency flag is exactly R + W > N, and the stale risk is
   zero exactly when it holds, for every N ≤ 9; read and write availability
   are the exact binomial. A group larger than the cluster means the whole
   cluster. *(sim-models: "quorum")*
8. `replication`: the backlog settles at writes × lag and both it and the
   stale share are monotone in the lag; a leader kill loses exactly the
   backlog (none when sync) and a follower is promoted within 3 s; with no
   follower there is no promotion. *(sim-models: "replication")*
9. `windows`: a burst of limit + 1 astride an edge is split when hop = size
   and seen whole for every hop from 1 to size − 1; the true sliding count
   always sees it. Bursts are spaced so that no window touches two. Each is
   counted once, at the edge that settles it, and moving a knob starts afresh, so a catch never vouches for settings it was not made under.
   *(sim-models: "windows")*
10. `retrieval`: chance of finding the passage rises with the candidates
    searched and is unaffected by the window; tokens are exactly kept ×
    (2·window + 1) × 25; the odds are declared assumptions, and the pages that
    embed it say so. *(sim-models: "retrieval")*
11. `voiceTurn`: the share cut off falls exactly as exp(−wait ÷ 200 ms);
    silence is the longer of the gap before the first sound and any gap after
    the bridge line; the bridge line never changes when the answer is
    ready (a short thought may be ready while the line is still being spoken). The
    figures are declared assumptions. *(sim-models: "voiceTurn")*
12. `reviewQueue`: with coders faster than reviewers, a limit settles the team
    at (code + 2 × review) ÷ 3 finished a day, whatever the limit, and the wait
    grows with the limit; below capacity the pile stays empty. The help rate is
    a declared assumption. *(sim-models: "reviewQueue")*
13. `threshold`: raising the line lowers both the others wrongly taken and the
    real ones found, never one without the other; the share of real ones moves
    precision alone. Both crowds are declared assumptions, and the pages that
    embed it say so. *(sim-models: "threshold")*
14. `timeline`: lowering the limit never lengthens the wait and never shortens
    the list of lookups; speed changes the wait alone. The three kinds of author
    are declared assumptions. *(sim-models: "timeline")*
15. **Time scale:** the engine seeds ~3 sim-seconds of history on mount — a
   model's teachable window must survive that (e.g. sipVsLump runs at 1s ≈ 3
   months for this reason). *(convention; enforced by authoring review)*

## Engine loop (DOM — covered by smoke, not unit tests)

- Fixed-timestep accumulator under rAF; pauses when hidden/off-screen;
  a machine is built before it is attached, and starts through `onPage`
  (`src/on-page.ts`) when it is on the page.
- Reduced motion: starts **paused** with a prominent Step button — identical
  information, opt-in motion. Knobs re-tick while paused.
