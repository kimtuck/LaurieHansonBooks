import { StoreConfigError, selectStore, type Store } from './store'

// Nitro-only: reads the runtime settings. Kept apart from store.ts so the tests can import that without Nitro.
let cached: Store | StoreConfigError | undefined

/** The store for this server instance. Throws StoreConfigError when the configuration is incomplete. */
export function useStore(): Store {
  if (!cached) {
    const config = useRuntimeConfig()
    try {
      cached = selectStore(config, { dev: import.meta.dev, onNetlify: !!process.env.NETLIFY || !!process.env.SITE_ID })
    } catch (error) {
      if (!(error instanceof StoreConfigError)) throw error
      cached = error
    }
  }
  if (cached instanceof StoreConfigError) throw cached
  return cached
}
