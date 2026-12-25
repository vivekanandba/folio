# Content contract

**Code:** `public/content/**`, `tools/lint/referential.ts`
**Gates:** `npm run lint:content`, `tests/content-contract.test.ts`

## Structure

- `catalog.json` lists packs (unique ids, paths resolving to `folio.json`).
- `catalog.json` also lists the `floors`, bottom first: `id` (part of an address,
  so it never changes), `name` (at most 24 characters), `about`, and `halls`, the
  pack ids in reading order. Every pack is on exactly one floor. A floor holds 1
  to 12 halls; fewer than 3 is a warning, a 13th means the floor is split
  (specs/048). Code must accept a catalog without floors, because an old copy may
  be cached. *(linter; tests/floors.test.ts)*
- Each pack: `folio.json` (id, the same as in the catalog, title, subject, optional `category` for the
  landing grouping, source line, concepts[], sessions[]) + `concepts/*.md`
  + `sessions/*.json`. Every declared file must exist; files on disk should
  be declared (warn). *(linter)*

- `index.json`, `search-index.json` and `search.json` are generated from the packs by
  `npm run content:index`. Pages that show many halls read those, not the packs, so a
  stale one is an error. *(tests/delivery.test.ts, tests/one-index.test.ts)*

## Sessions

- `kind` ∈ `KNOWN_KINDS` (12). Per-kind field checks live in the linter
  next to each kind (answer indices in range, buckets exist, decision graphs
  reachable with ≥1 ending, estimates inside their sliders, lab goals typed,
  blueprint rules referencing declared parts…).
- A quiz question may carry `conceptIds`: the concepts it tests, each one of the
  quiz's own. An unknown or repeated id, or an empty list, is an error. Without
  the field the question counts as testing all the quiz's concepts, and recall
  waits for all of them (specs/043). *(linter; tests/recall-cards.test.ts)*
- The correct option of a quiz or detective question must not show by its
  length: single longest in at most 35% of questions, single shortest in at
  most 35%, on average 0.8 to 1.25 times as long as the wrong ones, and every
  quiz question names its `conceptIds`. Measured per kind, overall and per pack.
  A miss is an error (specs/046). *(linter,
  `tools/lint/options.ts`; tests/fair-options.test.ts)*
- Narrative fields (intro/debrief/briefing/explanations) are markdown and
  may embed ```viz fences — every fence must parse and reference known
  widget types / computes / sim models. *(linter)*

## Whitelists — the sync law

The linter's `KNOWN_KINDS`, `SIM_MODELS`, `COMPUTES` are hand-copied
whitelists. **They must equal the live registries** (`src/sim/models.ts`,
`src/computes.ts`) — drift is a test failure, not a code review hope.
*(content-contract.test: set equality both ways)*

## Machines in content

- Every lab's goal metrics must exist on its machine (a knob key or a scalar
  the model actually produces when run). *(content-contract.test — runs the
  real model against the real JSON)*
- Lab starting params must be declared knobs within their min/max.
  *(content-contract.test)*
- Every shipped blueprint must be winnable and its traps must fail.
  *(tests/blueprint.test.ts, from the real JSON)*

## Framing

- Packs derived from courses/publications carry a "personal study notes,
  paraphrased, not affiliated" source line; no third-party assets are
  committed.
