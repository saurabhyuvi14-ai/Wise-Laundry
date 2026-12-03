// After a new deploy, the page files get new names. A tab opened before the deploy
// still asks for the old names, which no longer exist. Reloading once picks up the
// new version. The timestamp stops a reload loop if the files really are missing.
const KEY = 'wl_stale_reload_at'

export function isStaleBuildError(error) {
  const text = String(error?.message || error || '')
  return /dynamically imported module|Importing a module script failed|error loading dynamically imported module|Failed to load module script|Unable to preload CSS|ChunkLoadError/i.test(text)
}

/** Reloads the page once per 30 seconds. Returns false if it just reloaded, so the caller shows an error instead. */
export function reloadForNewVersion() {
  try {
    const last = Number(sessionStorage.getItem(KEY) || 0)
    if (Date.now() - last < 30_000) return false
    sessionStorage.setItem(KEY, String(Date.now()))
  } catch { /* storage blocked: reload anyway */ }
  window.location.reload()
  return true
}

/** Wraps a lazy page import: if the old file is gone, reload to get the new version. */
export function withStaleReload(load) {
  return () =>
    load().catch((error) => {
      if (isStaleBuildError(error) && reloadForNewVersion()) return new Promise(() => {}) // page is reloading
      throw error
    })
}
