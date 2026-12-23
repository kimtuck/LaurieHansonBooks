import { isOrderTab } from '#shared/admin'
import { isDay, periodFor } from '#shared/reports'

/** The order list (BO-10): a tab, a search, and filters for book, dates (Minnesota days) and dedications */
export default defineEventHandler(async (event) => {
  await requireStaff(event)
  const q = getQuery(event)
  const text = (x: unknown, max: number) => (typeof x === 'string' ? x.trim().slice(0, max) : undefined)
  const from = isDay(q.from) ? periodFor(q.from, q.from).from.toISOString() : undefined
  const to = isDay(q.to) ? periodFor(q.to, q.to).to.toISOString() : undefined
  return useStore().admin.listOrders({
    tab: isOrderTab(q.tab) ? q.tab : 'all',
    q: text(q.q, 100) || undefined,
    book: text(q.book, 80) || undefined,
    from,
    to,
    dedication: q.dedication === '1' || q.dedication === 'true',
    limit: Math.min(Math.max(Number(q.limit) || 50, 1), 200),
    offset: Math.max(Number(q.offset) || 0, 0),
  })
})
