# Plan 042 — The next stop, at the end of a session

**Spec:** ./spec.md  **Status:** executed

`loadHallRoute` (`src/hall-route.ts`) holds what the hall page did inline: read
the hall's sessions, build the route with the learner's progress, name the next
stop. The hall page and the session page both call it. The way back is shown at
once; the way onward joins it when the hall has been read.
