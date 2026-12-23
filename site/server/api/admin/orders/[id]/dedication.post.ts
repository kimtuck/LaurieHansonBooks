import { DedicationSchema, MAX_ADMIN_BODY_BYTES } from '#shared/admin'
import { cleanDedication } from '#shared/pricing'

/** Correct one copy's dedication (BO-17), until it has shipped. Logged with what it was */
export default defineEventHandler(async (event) => {
  const staff = await requireStaff(event)
  orderIdParam(event)
  const body = await readChecked(event, DedicationSchema, MAX_ADMIN_BODY_BYTES)
  const ok = await useStore().admin.updateDedication(body.itemId, cleanDedication(body.dedication), actorOf(staff))
  if (!ok) throw createError({ statusCode: 409, statusMessage: 'This copy has shipped, so its dedication can no longer change.' })
  return { ok }
})
