# Plan 042 — The next stop, at the end of a session

**Spec:** ./spec.md  **Status:** executed

`loadHallRoute` (`src/hall-route.ts`) holds what the hall page did inline: read
the hall's sessions, build the route with the learner's progress, name the next
stop. The hall page and the session page both call it. Both links appear
together, once the hall has been read.

That link sits at the foot of a long page, and the app never scrolled up on a
new route: with every session cached, the next one opened with its heading out
of sight. The router now remembers that a link was followed, and `main.ts`
scrolls up for that page and leaves Back and Forward alone. Marking history entries with `replaceState`
was tried first and withdrawn: the offline check then hung in 9 runs of 12, and
in none of 12 without it.
