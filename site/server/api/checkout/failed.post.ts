import { MAX_CHECKOUT_BODY_BYTES, PaymentFailedSchema } from '#shared/checkout'
import { hashToken } from '../../utils/orders'

/**
 * The buyer closed PayPal's window, or a payment was refused (CHK-14). Logs `payment_failed` with the reason
 * (ANALYTICS §4). The order stays pending: the buyer may still pay, and the scheduled check settles it otherwise.
 */
export default defineEventHandler(async (event) => {
  const body = await readChecked(event, PaymentFailedSchema, MAX_CHECKOUT_BODY_BYTES)
  const store = useStore()
  const order = await store.getOrderDetail({ tokenHash: hashToken(body.token) })
  if (!order) throw createError({ statusCode: 404, statusMessage: 'Order not found' })
  const config = useRuntimeConfig(event)
  await logServerEvent(store, 'payment_failed', body.visit, { valueCents: order.booksCents, quantity: order.items.length, props: { reason: body.reason, order: order.label } }, config.siteEnv !== 'live')
  setResponseStatus(event, 202)
  return { ok: true }
})
