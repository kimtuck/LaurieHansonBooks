import { PayPalConfigError, selectPayPal, type PayPal } from './paypal'

// Nitro-only, like useStore: kept apart from paypal.ts so the tests can import that without Nitro.
let cached: PayPal | PayPalConfigError | undefined

/** PayPal for this server instance. Throws PayPalConfigError when it isn't set up. */
export function usePayPal(): PayPal {
  if (!cached) {
    const config = useRuntimeConfig()
    try {
      cached = selectPayPal(config, { onNetlify: !!process.env.NETLIFY || !!process.env.SITE_ID, siteEnv: config.siteEnv, dev: import.meta.dev })
    } catch (error) {
      if (!(error instanceof PayPalConfigError)) throw error
      cached = error
    }
  }
  if (cached instanceof PayPalConfigError) throw cached
  return cached
}
