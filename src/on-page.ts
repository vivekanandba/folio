// What a page keeps running — frames, listeners, observers, a GPU context —
// runs only while the page shows it (review of PR #127). The parts of a page
// are built before they are put on it, and a page the learner left while it
// loaded is finished and never put on at all. So nothing is started when a
// part is built: `run` is called when its node comes onto the page, and the
// signal it gets is aborted when the node goes. tests/on-page.test.ts refuses
// a loop, an observer or a page-wide listener that is started any other way.

type Run = (signal: AbortSignal) => void

/** Built, not yet on the page. Weak: most of a page that was left is never put on. */
const waiting = new Set<WeakRef<Element>>()
const runs = new WeakMap<Element, Run[]>()
const here = new Map<Element, AbortController>()
let watching = false

/** Call `run` when `node` comes onto the page: now, if it is there. Its signal ends when the node leaves. */
export function onPage(node: Element, run: Run): void {
  look() // it may have left a moment ago
  const on = here.get(node)
  if (on) return run(on.signal) // it is running: the two end together
  const known = runs.get(node)
  if (known) known.push(run)
  else runs.set(node, [run])
  if (!known) waiting.add(new WeakRef(node))
  if (!watching) {
    watching = true
    new MutationObserver(look).observe(document.documentElement, { childList: true, subtree: true })
  }
  if (node.isConnected) look()
}

/** The page changed: let go of what left it, then start what came. */
function look(): void {
  for (const [node, on] of here) {
    if (node.isConnected) continue
    here.delete(node)
    on.abort()
  }
  for (const ref of waiting) {
    const node = ref.deref()
    if (node && !node.isConnected) continue
    waiting.delete(ref)
    if (!node) continue
    const on = new AbortController()
    here.set(node, on)
    const start = runs.get(node) ?? []
    runs.delete(node)
    for (const run of start) run(on.signal)
  }
}
