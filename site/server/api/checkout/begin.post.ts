import { BeginCheckoutSchema, MAX_CHECKOUT_BODY_BYTES, type PaymentSetup } from '#shared/checkout'
import { priceCart } from '#shared/pricing'
import { PayPalConfigError } from '../../utils/paypal'

/**
 * The checkout page opens (ANALYTICS step 4): prices the cart, says how to pay, and logs `begin_checkout`. The page
 * sends the same event ID for the whole visit, so a reload isn't counted twice.
 */
export default defineEventHandler(async (event) => {
  const body = await readChecked(event, BeginCheckoutSchema, MAX_CHECKOUT_BODY_BYTES)
  const config = useRuntimeConfig(event)
  const store = useStore()
  let pricing
  try {
    pricing = await store.loadPricing()
  } catch (error) {
    console.error('[checkout] pricing not loaded:', error instanceof Error ? error.message : error)
    throw createError({ statusCode: 503, statusMessage: 'Ordering is briefly unavailable. Please try again in a few minutes.' })
  }
  const quote = priceCart(cleanLines(body.lines), pricing)

  let payment: PaymentSetup | null = null
  try {
    const paypal = usePayPal()
    payment = { mode: paypal.mode, clientId: paypal.mode === 'fake' ? null : config.public.paypalClientId || config.paypalClientId || null }
  } catch (error) {
    if (!(error instanceof PayPalConfigError)) throw error
    console.error('[checkout] PayPal:', error.message)
  }
  const open = payment !== null && canTakePayment(config.siteEnv, pricing)

  if (quote.copies > 0) await logServerEvent(store, 'begin_checkout', body.visit, { id: body.eventId, ...quoteFacts(quote) }, config.siteEnv !== 'live')
  return { quote, payment: open ? payment : null }
})
