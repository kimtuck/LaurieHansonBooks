import { MAX_ADMIN_BODY_BYTES, ShipmentStatusSchema } from '#shared/admin'

/**
 * Move shipments along by hand, one or many (BO-12, BO-15): signed, back to "to sign", on hold, cancelled, or a
 * pre-order released early. Moves that aren't allowed are skipped; replies with how many moved.
 */
export default defineEventHandler(async (event) => {
  const staff = await requireStaff(event)
  const body = await readChecked(event, ShipmentStatusSchema, MAX_ADMIN_BODY_BYTES)
  return { changed: await useStore().admin.setShipmentStatus(body.ids, body.status, actorOf(staff)) }
})
