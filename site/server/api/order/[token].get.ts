import type { OrderView } from '#shared/order'
import { hashToken, isOrderToken } from '../../utils/orders'

/** The order-status page's data (POST-01, POST-02). The link's secret is the only key: no sign-in. */
export default defineEventHandler(async (event): Promise<OrderView> => {
  const token = getRouterParam(event, 'token')
  if (!isOrderToken(token)) throw createError({ statusCode: 404, statusMessage: 'Order not found' })
  const order = await useStore().getOrderDetail({ tokenHash: hashToken(token) })
  if (!order) throw createError({ statusCode: 404, statusMessage: 'Order not found' })
  // Only what the page shows: never the email, phone or internal IDs
  const { id: _id, email: _email, phone: _phone, marketingOptIn: _m, test: _t, refunds: _r, shipments, ...view } = order
  return { ...view, shipments: shipments.map(({ id: _sid, ...s }) => s) }
})
