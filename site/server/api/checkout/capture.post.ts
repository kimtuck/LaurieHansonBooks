import { CaptureSchema, MAX_CHECKOUT_BODY_BYTES } from '#shared/checkout'
import { hashToken } from '../../utils/orders'

/**
 * The buyer approved the payment (TECHNICAL_DESIGN §5, steps 4 to 6). Captures it and records the result. If the page
 * closes before this runs, PayPal's notification does the same (CHK-12).
 *
 * Replies `{ status: 'paid' | 'pending' | 'needs_review' }` (needs_review: money arrived but doesn't match the order,
 * so the owner checks it before anything ships), or `402 { status: 'declined' }` when the buyer should try another way to
 * pay, or `502` when it should simply be tried again.
 */
export default defineEventHandler(async (event) => {
  const body = await readChecked(event, CaptureSchema, MAX_CHECKOUT_BODY_BYTES)
  const store = useStore()
  const order = await store.getOrderDetail({ tokenHash: hashToken(body.token) })
  const record = order ? await store.getOrder(order.id) : null
  // Only the PayPal order we created for this order can be captured through it
  if (!order || !record || record.paypalOrderId !== body.paypalOrderId) throw createError({ statusCode: 404, statusMessage: 'Order not found' })
  if (order.paymentStatus === 'paid') return { status: 'paid' }
  if (order.paymentStatus === 'needs_review') return { status: 'needs_review' }

  const { outcome, result } = await captureAndSettle(store, usePayPal(), body.paypalOrderId, order.id, emailConfig(event))
  if (!outcome.ok) {
    if (outcome.reason === 'declined') {
      // Why, in PayPal's words, for whoever reads the log: the buyer is only told to try another card
      console.warn(`[checkout] capture of ${body.paypalOrderId} declined:`, outcome.message)
      setResponseStatus(event, 402)
      return { status: 'declined' }
    }
    console.error(`[checkout] capture of ${body.paypalOrderId} failed:`, outcome.message)
    throw createError({ statusCode: 502, statusMessage: "We couldn't confirm the payment with PayPal. Please try again." })
  }
  if (result?.status === 'paid' || result?.status === 'already_paid') return { status: 'paid' }
  if (result?.status === 'mismatch') return { status: 'needs_review' }
  return { status: 'pending' }
})
