import { MAX_ADMIN_BODY_BYTES, TestFlagSchema } from '#shared/admin'

/** Mark an order as a test or internal one, so reports leave it out (BO-45), or back */
export default defineEventHandler(async (event) => {
  const staff = await requireStaff(event)
  const id = orderIdParam(event)
  const body = await readChecked(event, TestFlagSchema, MAX_ADMIN_BODY_BYTES)
  return { changed: await useStore().admin.setOrderTest(id, body.test, actorOf(staff)) }
})
