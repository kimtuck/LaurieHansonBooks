import { CreateOrderSchema, MAX_CHECKOUT_BODY_BYTES } from '#shared/checkout'
import { priceCart } from '#shared/pricing'
import { orderLabel, orderToken, hashToken } from '../../utils/orders'
import type { PayPalItem } from '../../utils/paypal'

/**
 * The buyer has filled in their details and chosen how to pay (TECHNICAL_DESIGN §5, step 2). Saves a pending order
 * priced by the database, creates the PayPal order for that total, and logs `payment_started` (ANALYTICS step 5).
 *
 * Replies `{ paypalOrderId, token, label }`, or `409 { status: 'repriced', quote }` when today's total isn't the one
 * the buyer saw, so they can look again before paying (CHK-16).
 *
 * The order's ID comes from the browser, so a repeat is answered with the order's status link only when it brings the
 * same email as the first request: knowing an order's ID alone gets nobody into it. Anyone else gets `start_again`,
 * and the browser starts a new attempt.
 */
export default defineEventHandler(async (event) => {
  const body = await readChecked(event, CreateOrderSchema, MAX_CHECKOUT_BODY_BYTES)
  const config = useRuntimeConfig(event)
  const store = useStore()
  const paypal = usePayPal()
  const lines = cleanLines(body.lines)
  let pricing
  try {
    pricing = await store.loadPricing()
  } catch (error) {
    console.error('[checkout] pricing not loaded:', error instanceof Error ? error.message : error)
    throw createError({ statusCode: 503, statusMessage: 'Ordering is briefly unavailable. Please try again in a few minutes.' })
  }
  if (!canTakePayment(config.siteEnv, pricing)) throw createError({ statusCode: 503, statusMessage: 'Ordering opens soon.' })

  const key = orderTokenKey(event)
  const token = orderToken(key, body.attemptId)
  const d = body.details
  const visit = body.visit ?? null
  const result = await store.createPendingOrder({
    id: body.attemptId,
    tokenHash: hashToken(token),
    email: d.email,
    name: d.name,
    phone: d.phone,
    ship: d.ship,
    marketingOptIn: d.marketingOptIn,
    visitId: visit?.visitId ?? null,
    source: visit?.source ?? null,
    medium: visit?.medium ?? null,
    campaign: visit?.campaign ?? null,
    firstSource: visit?.firstSource ?? null,
    firstMedium: visit?.firstMedium ?? null,
    firstCampaign: visit?.firstCampaign ?? null,
    test: config.siteEnv !== 'live',
    items: lines.flatMap((l) => l.dedications.map((dedication) => ({ editionId: l.editionId, dedication }))),
    expectedTotalCents: body.expectedTotalCents,
  })

  const quote = () => priceCart(lines, pricing, d.ship.state)
  if (result.status === 'repriced') {
    setResponseStatus(event, 409)
    return { status: 'repriced', quote: quote() }
  }
  if (result.status !== 'created' && result.status !== 'existing') {
    setResponseStatus(event, 409)
    return { status: result.status, quote: quote() }
  }
  if (result.status === 'existing' && !result.sameBuyer) {
    setResponseStatus(event, 409)
    return { status: 'start_again' }
  }
  if (result.paymentStatus && result.paymentStatus !== 'pending') {
    setResponseStatus(event, 409)
    // needs_review: the money arrived but is being checked, so for the buyer it is paid
    const paid = result.paymentStatus === 'paid' || result.paymentStatus === 'needs_review'
    return paid ? { status: 'already_paid', token } : { status: 'start_again' }
  }
  const label = orderLabel(result.number!)

  let paypalOrderId = result.paypalOrderId ?? null
  if (!paypalOrderId) {
    const q = quote()
    const items: PayPalItem[] = q.lines.map((l) => ({
      name: `${l.bookTitle}, signed${l.preorder ? ' (pre-order)' : ''}`,
      sku: l.editionId,
      quantity: l.quantity,
      unitCents: l.unitPriceCents,
      digital: l.format === 'ebook',
    }))
    try {
      const created = await paypal.createOrder({
        orderId: result.id!,
        // PayPal refuses a repeated invoice number; test sites share one sandbox, so theirs carry the order's ID too
        invoiceId: config.siteEnv === 'live' ? label : `${label}-${config.siteEnv}-${result.id!.slice(0, 8)}`,
        booksCents: result.booksCents!,
        shippingCents: result.shippingCents!,
        taxCents: result.taxCents!,
        totalCents: result.totalCents!,
        items: q.booksCents === result.booksCents ? items : [],
        ship: d.ship,
        email: d.email,
      })
      paypalOrderId = created.id
      await store.setPayPalOrderId(result.id!, paypalOrderId)
    } catch (error) {
      console.error('[checkout] PayPal order not created:', error instanceof Error ? error.message : error)
      throw createError({ statusCode: 502, statusMessage: "We couldn't reach PayPal. Your cart is saved; please try again in a moment." })
    }
    await logServerEvent(store, 'payment_started', visit, { id: result.id, ...quoteFacts(q), valueCents: result.booksCents, props: { ...quoteFacts(q).props, shipping_cents: result.shippingCents!, order: label } }, config.siteEnv !== 'live')
  }
  return { status: 'ok', paypalOrderId, token, label, totalCents: result.totalCents }
})
