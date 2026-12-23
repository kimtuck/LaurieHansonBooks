import { AddressSchema, MAX_ADMIN_BODY_BYTES } from '#shared/admin'

/** Correct the shipping address (BO-17), until everything has shipped. Logged with what it was */
export default defineEventHandler(async (event) => {
  const staff = await requireStaff(event)
  const id = orderIdParam(event)
  const ship = await readChecked(event, AddressSchema, MAX_ADMIN_BODY_BYTES)
  const ok = await asBadRequest(useStore().admin.updateAddress(id, { ...ship, line2: ship.line2 || null }, actorOf(staff)), 'Please check the address.')
  if (!ok) throw createError({ statusCode: 409, statusMessage: 'Everything in this order has shipped, so the address can no longer change.' })
  return { ok }
})
