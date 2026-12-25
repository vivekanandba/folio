# Plan 048 — A museum with floors

**Spec:** ./spec.md  **Status:** agreed

`src/floors.ts` (new, no DOM) reads `catalog.floors` and answers: the floor of a
hall, its number, its neighbours, what is due on it, and which floor an address
opens. Every page asks it, so two pages cannot disagree.

The two views are the routes `halls` and `map` (they were `hub` and `floor`; a
floor is now a storey), with an optional `floorId`. Addresses without one still
parse. `src/pages/floors.ts` (new) is the page: it draws the list of floors once,
for the side column and for the phone's panel.

`tiles.ts` (was `hub.ts`) renders one floor's tiles and loses the subject chips.
`map.ts` (was `floor.ts`; its nodes are now lamps) keeps its canvas, packing and zoom, and takes one floor's halls instead of all of them;
links that leave are drawn as stairs and listed. Its greeting and review strip
go, because Today has both.

`main.ts` moves focus to the page on every route. A change of floor is the one
exception, decided from the two routes, not from what was clicked.

## Order

Each PR leaves a working museum. Data first: until PR 3 the pages look as they do now.
PR 3 is the largest. It cannot be smaller without a release where one tab
knows floors and the other does not.

A hall that is being written while PR 1 is open fails the content check until it
names its floor. PR 1 should merge when few hall PRs are open.

## Risks

- **Halls get harder to scan as one list.** Search finds a hall by name, and the
  lift is one tap. No "all halls" page is planned; add one if it is missed.
- **Floor numbers move after a split.** Names and addresses do not.
- **Two bars at the foot of a phone** take about 107px. Only Floors has the second.
- **The e2e suite reads the old floor page** in several checks (offline, zoom,
  text overlap, contrast). They change in the same PR as the page.
