# Spec 048 — A museum with floors

**Status:** agreed by the owner on 2026-12-25, with the proposal taken on all
four questions; the floors are a starting point and may be moved later
**Constitution check:** Art. I (no dependency). Art. III (each rule below names
its test). Art. IV (both themes, 390 and 1280px). Art. V (the slide between
floors is optional). Art. VI (floors are data). Art. VII (nothing new is stored).

## Why

The owner, 2026-12-25: "I would like to go past 42 … don't be limited by what
can be seen in the phone. Maybe multiple floors can be explored instead of just
halls."

There are 38 halls, and 24 more are proposed. The Halls page lists them all in
one scroll. The Floor page draws them all on one map, so every new hall makes
every other hall smaller. AI holds 23 of the 38, so a floor per subject would
only move the problem.

## What

### 1. A floor is a question

A floor holds halls that answer one question for the learner. It has a name, a
line that says what it is about, and at most 12 halls in a reading order.
Eight floors, from the bottom:

| Floor | Name | Halls today | Proposed halls | Now → then |
|---|---|---|---|---|
| 8 | Making software | 36 Building with Agents, 09 Claude Code, 05 Spec-Driven, 33 Cloud to Local, 32 AI Code Review, 27 Teams with AI | clean code and testing, forward-deployed work | 6 → 8 |
| 7 | Out in the world | 06 Image & Video, 20 Voice, 22 Generative UI, 26 Agent-Ready Web, 35 Browser Agents | diffusion | 5 → 6 |
| 6 | Building agents | 23 Tool Use, 08 Agentic AI, 07 MCP, 21 Agent Skills, 28 Under Control, 29 That Improve | agentic AI basics, agent-to-agent, testing agents, agent safety | 6 → 10 |
| 5 | What the model knows | 18 RAG, 37 Data Agents, 30 On-Device Memory | prompting, context and memory, search internals, documents | 3 → 7 |
| 4 | Inside the model | 24 Accuracy, 25 Federated, 31 Tabular, 04 vLLM, 19 Fast Inference, 38 LLMOps | inside the transformer, teaching a model, one ML project, small models, carbon | 6 → 11 |
| 3 | Systems | 03 Large-Scale Systems, 16 Building Blocks, 17 Streams, 34 Case Studies | networking (2), containers | 4 → 7 |
| 2 | Numbers and chance | 13 Class XII Maths, 14 Calculus, 15 Vectors & Uncertainty | linear algebra, calculus for ML, statistics (2), reading results critically | 3 → 8 |
| 1 | Money | 01, 10, 11 Mutual Fund Insight, 02, 12 Wealth Insight | — | 5 → 5 |

From 2 up, a floor mostly leans on the ones below it. That is a suggestion:
nothing is locked. Money leans on nothing and holds Hall 01, so it stands at
the bottom, where a new AI floor never renumbers it.

Measured on today's content: 64 links join two different halls, and 34 of them
stay on one floor. The grouping follows how the notes already refer to each other.

**Hall numbers do not change.** Hall 23 is Hall 23 on any floor.
**Subjects stay** as the hall's colour, emblem and plaque. A floor has no colour
of its own, because Making software holds halls of two subjects.

### 2. When a floor is full

A floor holds 12 halls. That is six rows of two on a phone. A 13th hall does not pass the
content check: the floor is split in two, each half with at least five halls.
The new floor goes directly above. The half that keeps the name keeps the
address. Floor numbers above it move up by one, so an address uses the floor's
id, never its number. A floor with fewer than three halls gets a warning.

Two floors fill first, so their split is decided now:
- Inside the model → how a model learns / Running a model (vLLM, Fast Inference, LLMOps, small models, carbon)
- Building agents → first agents / keeping agents in hand (Under Control, That Improve, testing, safety)

Money splits into funds and shares if the monthly magazines fill it.

### 3. Where it is written

In `public/content/catalog.json`, beside `packs`:

    "floors": [{ "id": "money", "name": "Money", "about": "…", "halls": ["finance-mfi-2026-07", …] }, …]

Every page already loads this file, and every new hall already edits it. The
content check refuses a hall on no floor or on two, an unknown hall, a repeated
id or name, a name over 24 characters, and a floor with 0 or more than 12 halls.

### 4. One place, two views

The Halls page and the Floor page become one: a floor, seen as **Halls** (the
tiles) or as a **Map** (the lamps and wires). The tab bar says
**Today · Floors · Report**.

- **Wide screen:** the building stands on the left and is always open, one row
  per floor, top floor first. A click goes there.
- **Phone:** a bar above the tabs has ↓, the floor's name, and ↑. The arrows
  are the stairs. The name is the lift: it opens the same building as a panel.
- Each row of the building shows the floor's number, name and hall count, a small
  window per hall (filled when begun), how many concepts are due there, and
  "you stopped here" on the floor of the last hall worked in.
- The phone bar says how many concepts are due on other floors.

### 5. The map

The map draws one floor. A wire between two halls on it stays as it is. A link to
another floor is a stair at the lamp: zoomed out a tick, up or down; close up a mark,
↑7 or ↓5, which a tap follows (a tap goes to the
nearest of lamp and mark). Under the map, "Stairs from this floor" lists those
links by floor, as real links. The list of every exhibit covers this floor. "Whole
museum" becomes "Whole floor".

Zoomed out, each hall has its number in its middle and, where there is room between
its lamps, its short name: the title's first half. "You stopped here" stands under
that hall, or in its title close up; the list of every exhibit says it too. A lamp is named by the first half of its note's
title; the lists give all of it. No name lies over another, or over a lamp.

### 6. Everywhere else

| Place | Change |
|---|---|
| Today, what is due | by floor instead of by subject: "3 due · Building agents", each a link, below "Start the review", which stays on the first screen |
| Today, where you stopped | the hall, then its floor |
| "Choose another hall" | opens the floor of the last hall |
| Hall, concept and session pages | the first crumb is the floor: "Floor 6 · Building agents / Tool Use"; on a phone the page's own name is left out, as it is the heading below, and a session page keeps only the way back to its hall |
| Search | a hall's second line says its floor; floors can be found by name |
| Report | hall bars grouped by floor |

### 7. Addresses

- `#/halls` and `#/floor` keep working, for ever. They open the Halls and the Map
  view of the floor of the last hall worked in, otherwise floor 1. The Floors tab
  leads to the floor last looked at in this visit, by its own address. (Were
  `#/halls` itself to follow the learner, Back to it would show another floor than
  the one left.)
- `#/halls/agents` and `#/floor/agents` are new, one per floor.
- An unknown floor id opens the same floor as `#/halls`.
- Hall, concept and session addresses do not change.
- With a cached catalog from before floors there is no floor to open. The page is
  then called "The halls" and shows every hall, in both views, without a lift.

Nothing is stored: the last hall is already known, and the visit is in memory.

### 8. For everyone

- The building is a list of links in a `<nav>` named "Floors"; the current floor
  has `aria-current="page"`. A row reads "Floor 6, Building agents, 6 halls, you
  stopped here, 3 due". The phone panel is a dialog: focus goes to the current
  floor, Escape closes it, and focus returns to the lift.
- Changing floors keeps focus on the lift or stairs, so several floors can be
  walked with the keyboard. The floor's name is announced.
- Going up, the page slides in from above; going down, from below. With reduced
  motion it just changes.
- Every tap on the stairs counts: the bar stays in place, and a tap before the next
  floor is drawn goes on from that one, in the view asked for last.
- The page before stays, and works, until the next one is ready; after 0.4 s the next
  one is shown, saying that it loads. The last link tapped wins. A new page fades in
  by its stylesheet, and for 0.3 s its content takes no press, which may be the second
  of a double tap; the tabs, the stairs and the lift do. There is no view
  transition: while one runs the browser takes no press at all.
- A page that is ready only after the learner went on never shows, and lets go of
  what it listened to.
- On a screen lower than the building (a phone on its side) the building scrolls by
  itself. If the screen gets wide while the lift is open, the lift closes.
- No new colours: due marks use `--tone-orange`, the current row `--accent-soft`.

### 9. With 100 halls

A map draws 12 halls at most. A rough run of today's packing code with estimated
hall sizes gave a phone zoom of about 0.13 for 38 halls, 0.08 for 100 and 0.22
for 12; 100 halls took 150 ms to place and 12 took 3 ms. At 0.22 there is
room for a short name inside each ring.

Today, Floors, the review and Report asked for one file per hall: 38 requests, and
100 with 100 halls. `index.json` now carries every hall's `folio.json`, and the page of
a hall or a session reads it there too. `search-index.json` has the names of the
sessions, for which search read all 478 session files. Both are generated by
`npm run content:index`.

| Content on a cold visit | before | now |
|---|---|---|
| Today, a new learner | 57 requests, 41 KB | 20 requests, 30 KB |
| Today, stopped in Tool Use | 50, 34 KB | 13, 24 KB |
| Floors, tiles | 39, 25 KB | 2, 14 KB |
| Floors, map | 40, 27 KB | 2, 14 KB |
| Report | 39, 25 KB | 2, 14 KB |
| Opening search | 479, 590 KB | 2, 140 KB |

(Measured 2026-12-25 with 38 halls, gzipped.) Today still reads the sessions of the
hall it offers, so its numbers depend on that hall. A later visit asks for the same
files again; GitHub Pages answers "not modified", with no content.

Offline, after two visits to Today: Today, Floors in both views, Report, the review,
the hall Today offers with its sessions, and search, which finds floors, halls and
concepts, and the sessions once their names have been read.

A service worker may hand the new code an index from before it had halls, or from
before the newest hall. A hall the index does not know is read from its own file.

## Rejected

- **A floor per subject.** AI would have 23 halls now and 37 with the proposed ones.
- **Floors inside subjects (an AI wing with its own floors).** Two choices before
  a learner sees a hall, and AI code review does not know which wing is its own.
- **Floors by difficulty.** No hall records it, so it would be invented.
- **A `floor` field in each hall's own file.** Moving or renaming a floor would touch
  many files, and no one place would show the building or its order.
- **Two tabs, Halls and Floor, each with a lift.** Two buildings to learn, and
  two current floors.
- **Swiping between floors.** It fights the map's drag and the phone's own
  back gesture, and nothing on the screen says it is there.
- **A floor tab row.** Eight names do not fit across a phone.

## Not in scope

Writing the 24 halls. Changing the review queue, the learning order, the progress
store or hall pages beyond the crumb. Locking floors.

## Questions, as put to the owner

Answered on 2026-12-25: the proposal, for all four.

1. **Are these the right eight floors, names and halls?** Proposal: yes, with
   Money at the bottom. Moving a hall later is one line.
2. **One tab, Floors, in place of Halls and Floor?** Proposal: yes, with the map
   one tap away.
3. **What does Floors open on: the floor you last worked on, or the whole
   building?** Proposal: your floor. On a wide screen the building is always
   beside it; on a phone it is one tap away.
4. **Should floors ship before the 24 new halls?** Proposal: yes. Two floors start
   with three halls each, but each new hall then arrives in its place.

## Acceptance criteria — each line names its gate

- [x] Every hall is on exactly one floor; each refusal in section 3 *(gate: lint:content, and a new tests/floors.test.ts with one bad catalog per rule)*
- [x] Old and new addresses, and which floor each opens; from Today to a floor, the lift, the stairs, a hall, and Back *(gate: tests/progress-router.test.ts, tests/floors-page.test.ts, npm run e2e)*
- [x] Due counts per floor add up to Today's heading, past what one review holds *(gate: tests/floors-page.test.ts, tests/today.test.ts)*
- [x] The map draws only its floor; the listed stairs are exactly the index's links that leave it *(gate: tests/floor.test.ts)*
- [x] Tabs, crumbs, search and report name the right floor, and with a cached catalog without floors every page still opens *(gate: tests/tabbar.test.ts, tests/floors-page.test.ts, tests/floors-in-words.test.ts)*
- [x] Any floor's Halls view is at most 2 phone screens; no sideways scroll at 360 and 390px; the bars never cover what a floor ends with *(gate: npm run e2e)*
- [x] On every floor, no drawn text meets another, or a lamp, zoomed out and with each hall open *(gate: npm run e2e, the specs/017 check run per floor)*
- [x] Panel focus, Escape, focus kept on a change of floor, no slide under reduced motion *(gate: npm run e2e)*
- [x] A slow hall, then Floors, then Report ends on Report, one history entry each; Floors alone does not wait for the hall; a double tap opens one page *(gate: npm run e2e, tests/main-routing.test.ts)*
- [x] A page never paints over the one the learner went on to *(gate: tests/main-routing.test.ts, through main.ts)*
- [x] Five quick taps climb five floors; a map leaves no listener behind; a turned, a low and a 320px screen *(gate: npm run e2e)*
- [x] Contrast in both themes, with the panel open *(gate: npm run e2e)*
- [x] A made-up catalog of 100 halls on 10 floors: Today, Floors, the review and Report ask for no hall file; an old index or catalog still shows every hall *(gate: tests/one-index.test.ts)*
- [x] After two visits to Today and then no network, all of the above opens *(gate: npm run e2e, with the real worker)*
