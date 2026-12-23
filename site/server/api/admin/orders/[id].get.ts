/** One order, everything about it (BO-11) */
export default defineEventHandler(async (event) => {
  await requireStaff(event)
  const id = getRouterParam(event, 'id') ?? ''
  if (!/^[0-9a-f-]{36}$/i.test(id)) throw createError({ statusCode: 404, statusMessage: 'Order not found' })
  const order = await useStore().admin.getOrder(id)
  if (!order) throw createError({ statusCode: 404, statusMessage: 'Order not found' })
  return order
})
