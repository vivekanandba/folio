# Plan 050 — Offline after an update

**Spec:** ./spec.md  **Status:** executed

The browser already has the switch that is needed: a worker whose `install`
fails is dropped, and the old one stays. So the new cache is filled in `install`,
and `activate` may go on deleting the old one.

`tools/stamp-sw.mjs` writes the list of files into `sw.js` beside the version. The
version now covers the worker's own source: two workers must never share a cache.

The page is checked against the list before it is stored, because a deploy can
land between two requests.

The browser check hangs up the server instead of emulating "offline", which
reaches the page and not its worker.
