import { MAX_ADMIN_BODY_BYTES, ShipSchema } from '#shared/admin'

/**
 * Mark shipments shipped, one or many, with the carrier and each one's tracking number (BO-15). Each buyer's shipping
 * email (EM-02) is queued with the change and sent straight after; the scheduled check retries any that fail.
 * Tracking numbers also go to PayPal, which may hold a new seller's money until it sees them.
 */
export default defineEventHandler(async (event) => {
  const staff = await requireStaff(event)
  const body = await readChecked(event, ShipSchema, MAX_ADMIN_BODY_BYTES)
  const store = useStore()
  const result = await store.admin.markShipped(body.shipments.map((s) => ({ id: s.id, tracking: s.tracking ?? '' })), body.carrier, actorOf(staff))
  const config = emailConfig(event)
  let emailed = 0
  for (const orderId of result.orders) emailed += await deliverOutbox(store, config, { forId: { orderId } })
  const shipped = body.shipments.filter((s) => result.shipped.includes(s.id)).map((s) => ({ id: s.id, tracking: s.tracking ?? '' }))
  let toPayPal = 0
  try {
    toPayPal = await sendTrackingToPayPal(store, usePayPal(), shipped, body.carrier)
  } catch (error) {
    // PayPal not set up here: the parcels are still shipped
    console.warn('[ship] tracking not sent to PayPal:', error instanceof Error ? error.message : error)
  }
  return { shipped: result.shipped.length, skipped: body.shipments.length - result.shipped.length, emailed, toPayPal }
})
