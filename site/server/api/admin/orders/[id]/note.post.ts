import { MAX_ADMIN_BODY_BYTES, NoteSchema } from '#shared/admin'

/** An internal note on the order's timeline (BO-11). Never shown to the buyer */
export default defineEventHandler(async (event) => {
  const staff = await requireStaff(event)
  const id = orderIdParam(event)
  const body = await readChecked(event, NoteSchema, MAX_ADMIN_BODY_BYTES)
  await useStore().admin.addNote(id, body.text, actorOf(staff))
  return { ok: true }
})
