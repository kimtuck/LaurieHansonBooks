import type { H3Event } from 'h3'

/** The order ID in an /api/admin/orders/[id]/... route, or a 404 */
export function orderIdParam(event: H3Event): string {
  const id = getRouterParam(event, 'id') ?? ''
  if (!/^[0-9a-f-]{36}$/i.test(id)) throw createError({ statusCode: 404, statusMessage: 'Order not found' })
  return id
}

/** A database refusal (a check constraint) as a 400 with a plain message, anything else as it was */
export async function asBadRequest<T>(work: Promise<T>, message: string): Promise<T> {
  try {
    return await work
  } catch (error) {
    if (error instanceof Error && /check constraint|violates/i.test(error.message)) throw createError({ statusCode: 400, statusMessage: message })
    throw error
  }
}
