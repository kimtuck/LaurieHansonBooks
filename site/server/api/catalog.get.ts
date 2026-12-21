/**
 * The catalog for server-produced pages. Pages call this while they are produced, and the result is cached with the page
 * and its _payload.json, so browsers moving between pages never call it directly (TECHNICAL_DESIGN §3).
 */
export default defineEventHandler(async () => {
  return loadCatalog(useStore, {
    onFallback: (error) => console.error('[catalog] using the snapshot:', error instanceof Error ? error.message : error),
  })
})
