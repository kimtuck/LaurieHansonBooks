import type { H3Event } from 'h3'

/** `?ids=a,b,c`: shipment IDs, at most 200 */
export function shipmentIdsFrom(event: H3Event): string[] {
  const raw = getQuery(event).ids
  const ids = (typeof raw === 'string' ? raw : '').split(',').map((s) => s.trim()).filter((s) => /^[0-9a-f-]{36}$/i.test(s))
  if (!ids.length) throw createError({ statusCode: 400, statusMessage: 'Choose at least one shipment.' })
  return [...new Set(ids)].slice(0, 200)
}

/**
 * The parcels a print or spreadsheet request is for: `?ready=1` is every parcel ready to mail (up to 200, oldest
 * first), otherwise the ticked ones in `?ids=`. Nothing ready is an empty list, not an error.
 */
export async function shipmentIdsForRequest(event: H3Event): Promise<string[]> {
  if (getQuery(event).ready === '1') return (await useStore().admin.readyShipmentIds()).slice(0, 200)
  return shipmentIdsFrom(event)
}
