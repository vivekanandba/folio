let liveRegion: HTMLElement | null = null

/**
 * Register the shared polite live region, and return the one it replaces.
 * main sets it once; a modal dialog borrows it while open, because everything
 * outside the dialog is inert and a region there is not read out.
 */
export function setLiveRegion(node: HTMLElement | null): HTMLElement | null {
  const previous = liveRegion
  liveRegion = node
  return previous
}

/** Announce a message to screen readers via the polite live region. */
export function liveAnnounce(message: string): void {
  const region = liveRegion // where it began, though a dialog may give the page's back meanwhile
  if (!region) return
  // Clear first so identical consecutive messages are re-announced.
  region.textContent = ''
  window.setTimeout(() => {
    region.textContent = message
  }, 30)
}

export function prefersReducedMotion(): boolean {
  return window.matchMedia('(prefers-reduced-motion: reduce)').matches
}
