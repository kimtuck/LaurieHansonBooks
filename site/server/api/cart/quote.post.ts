import { MAX_CHECKOUT_BODY_BYTES, QuoteRequestSchema } from '#shared/checkout'
import { priceCart } from '#shared/pricing'

/**
 * Prices the cart with today's data (CHK-05, CHK-11, CHK-16). The cart page asks whenever it is shown; nothing is
 * saved. Tax is worked out once a state is given.
 */
export default defineEventHandler(async (event) => {
  const body = await readChecked(event, QuoteRequestSchema, MAX_CHECKOUT_BODY_BYTES)
  let pricing
  try {
    pricing = await useStore().loadPricing()
  } catch (error) {
    console.error('[quote] pricing not loaded:', error instanceof Error ? error.message : error)
    throw createError({ statusCode: 503, statusMessage: 'Ordering is briefly unavailable. Please try again in a few minutes.' })
  }
  return { quote: priceCart(cleanLines(body.lines), pricing, body.state ?? null) }
})
