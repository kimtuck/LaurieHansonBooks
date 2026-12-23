/**
 * The back office's reports (PRD RPT-04, RPT-08, RPT-09, BO-04; docs/ANALYTICS.md §2, §3, §7, §8).
 *
 * The database works these out in `admin_report` (migration 20261223000100). `buildReport` here does the same for the
 * memory store, and a database test checks that both give the same answer for the same events and orders.
 */

export const FUNNEL_STEPS = ['Visit', 'Book view', 'Add to cart', 'Begin checkout', 'Start payment', 'Paid'] as const

/** Below this many visits a rate is shown as "too few to judge" (ANALYTICS §7) */
export const TOO_FEW_VISITS = 100

export interface Report {
  visits: number
  pageViews: number
  /** Visits reaching each of the six steps; a visit counts for every step before the one it reached */
  funnel: number[]
  /** Visits that began checkout and had no paid order 24 hours later, with the value of any order they created */
  abandoned: { count: number; withOrder: number; valueCents: number }
  topPages: { page: string; views: number; visits: number }[]
  outbound: { destination: string; clicks: number; visits: number }[]
  failures: { reason: string; count: number }[]
  /** Orders paid in the period. Revenue is books after refunds, without shipping or tax (ANALYTICS §3) */
  sales: { orders: number; items: number; booksCents: number; refundedCents: number; revenueCents: number; withoutVisit: number }
}

export interface ReportEvent {
  visit_id: string
  name: string
  occurred_at: string
  page: string
  destination: string | null
  test: boolean
  props: Record<string, unknown>
}

export interface ReportOrder {
  visitId: string | null
  createdAt: string
  paidAt: string | null
  booksCents: number
  items: number
  test: boolean
  /** Completed refunds */
  refundedCents: number
}

const DAY_MS = 24 * 3600_000
const STEP_EVENTS: Record<string, number> = { book_view: 2, add_to_cart: 3, begin_checkout: 4, payment_started: 5 }
const byCountThenName = <T>(count: (t: T) => number, name: (t: T) => string) => (a: T, b: T) =>
  count(b) - count(a) || (name(a) < name(b) ? -1 : name(a) > name(b) ? 1 : 0)

/** The report for visits that started in [from, to); see `admin_report` for the rules */
export function buildReport(events: ReportEvent[], orders: ReportOrder[], from: Date, to: Date, includeTest: boolean, now: Date): Report {
  const ev = events.filter((e) => includeTest || !e.test)
  const os = orders.filter((o) => includeTest || !o.test)
  const paid = os.filter((o) => o.paidAt !== null)
  const t = (iso: string) => new Date(iso).getTime()
  const inPeriod = (ms: number) => ms >= from.getTime() && ms < to.getTime()

  const byVisit = new Map<string, ReportEvent[]>()
  for (const e of ev) byVisit.set(e.visit_id, [...(byVisit.get(e.visit_id) ?? []), e])
  const visits = [...byVisit.entries()].filter(([, list]) => inPeriod(Math.min(...list.map((e) => t(e.occurred_at)))))
  const paidVisits = new Set(paid.map((o) => o.visitId).filter(Boolean))

  const funnel = [0, 0, 0, 0, 0, 0]
  const abandoned = { count: 0, withOrder: 0, valueCents: 0 }
  for (const [visitId, list] of visits) {
    let step = 1
    for (const e of list) step = Math.max(step, STEP_EVENTS[e.name] ?? 1)
    if (paidVisits.has(visitId)) step = 6
    for (let i = 0; i < step; i++) funnel[i]!++
    const began = list.some((e) => e.name === 'begin_checkout' && t(e.occurred_at) <= now.getTime() - DAY_MS)
    if (began && !paidVisits.has(visitId)) {
      abandoned.count++
      const latest = os.filter((o) => o.visitId === visitId).sort((a, b) => t(b.createdAt) - t(a.createdAt))[0]
      if (latest) {
        abandoned.withOrder++
        abandoned.valueCents += latest.booksCents
      }
    }
  }

  const inRange = ev.filter((e) => inPeriod(t(e.occurred_at)))
  const group = <K extends string>(list: ReportEvent[], key: (e: ReportEvent) => K) => {
    const m = new Map<K, { count: number; visits: Set<string> }>()
    for (const e of list) {
      const g = m.get(key(e)) ?? { count: 0, visits: new Set<string>() }
      g.count++
      g.visits.add(e.visit_id)
      m.set(key(e), g)
    }
    return [...m.entries()]
  }
  const views = inRange.filter((e) => e.name === 'page_view')

  const sold = paid.filter((o) => inPeriod(t(o.paidAt!)))
  const knownVisits = new Set(ev.map((e) => e.visit_id))
  const refunded = sold.map((o) => Math.min(o.booksCents, o.refundedCents))

  return {
    visits: visits.length,
    pageViews: views.length,
    funnel,
    abandoned,
    topPages: group(views, (e) => e.page)
      .map(([page, g]) => ({ page, views: g.count, visits: g.visits.size }))
      .sort(byCountThenName((p) => p.views, (p) => p.page))
      .slice(0, 10),
    outbound: group(inRange.filter((e) => e.name === 'outbound_click'), (e) => e.destination ?? 'unknown')
      .map(([destination, g]) => ({ destination, clicks: g.count, visits: g.visits.size }))
      .sort(byCountThenName((p) => p.clicks, (p) => p.destination)),
    failures: group(inRange.filter((e) => e.name === 'payment_failed'), (e) => String(e.props.reason ?? 'unknown'))
      .map(([reason, g]) => ({ reason, count: g.count }))
      .sort(byCountThenName((p) => p.count, (p) => p.reason)),
    sales: {
      orders: sold.length,
      items: sold.reduce((n, o) => n + o.items, 0),
      booksCents: sold.reduce((n, o) => n + o.booksCents, 0),
      refundedCents: refunded.reduce((n, r) => n + r, 0),
      revenueCents: sold.reduce((n, o, i) => n + o.booksCents - refunded[i]!, 0),
      withoutVisit: sold.filter((o) => !o.visitId || !knownVisits.has(o.visitId)).length,
    },
  }
}

/** `admin_report`'s answer, in the same shape as `buildReport`'s */
export function reportFromDatabase(r: Record<string, any>): Report {
  const n = (x: unknown) => Number(x ?? 0)
  return {
    visits: n(r.visits),
    pageViews: n(r.page_views),
    funnel: (r.funnel as unknown[]).map(n),
    abandoned: { count: n(r.abandoned.count), withOrder: n(r.abandoned.with_order), valueCents: n(r.abandoned.value_cents) },
    topPages: (r.top_pages as Record<string, unknown>[]).map((p) => ({ page: String(p.page), views: n(p.views), visits: n(p.visits) })),
    outbound: (r.outbound as Record<string, unknown>[]).map((p) => ({ destination: String(p.destination), clicks: n(p.clicks), visits: n(p.visits) })),
    failures: (r.failures as Record<string, unknown>[]).map((p) => ({ reason: String(p.reason), count: n(p.count) })),
    sales: {
      orders: n(r.sales.orders),
      items: n(r.sales.items),
      booksCents: n(r.sales.books_cents),
      refundedCents: n(r.sales.refunded_cents),
      revenueCents: n(r.sales.revenue_cents),
      withoutVisit: n(r.sales.without_visit),
    },
  }
}

/** A rate as the reports show it: a whole percentage, or null when there is nothing to divide by */
export const rate = (part: number, whole: number): number | null => (whole > 0 ? Math.round((part / whole) * 100) : null)

/**
 * The start of a day in Minnesota time (the reports' time zone, TECHNICAL_DESIGN §4), as an instant.
 * `day` is 'YYYY-MM-DD'.
 */
export function startOfDayInMinnesota(day: string): Date {
  const [y, m, d] = day.split('-').map(Number) as [number, number, number]
  // Minnesota is 5 hours behind UTC in summer and 6 in winter; midnight is whichever of the two reads 00 there
  const hour = new Intl.DateTimeFormat('en-US', { timeZone: 'America/Chicago', hour: 'numeric', hourCycle: 'h23' })
  for (const behind of [5, 6]) {
    const at = new Date(Date.UTC(y, m - 1, d, behind))
    if (Number(hour.formatToParts(at).find((p) => p.type === 'hour')!.value) === 0) return at
  }
  return new Date(Date.UTC(y, m - 1, d, 6))
}

/** 'YYYY-MM-DD' for an instant, in Minnesota time */
export function minnesotaDay(at: Date): string {
  return new Intl.DateTimeFormat('en-CA', { timeZone: 'America/Chicago', year: 'numeric', month: '2-digit', day: '2-digit' }).format(at)
}

/** 'YYYY-MM-DD' moved by a number of days */
export function addDays(day: string, days: number): string {
  const [y, m, d] = day.split('-').map(Number) as [number, number, number]
  return new Date(Date.UTC(y, m - 1, d + days)).toISOString().slice(0, 10)
}

/** One day after 'YYYY-MM-DD' */
export const nextDay = (day: string) => addDays(day, 1)

/** A real calendar day written YYYY-MM-DD (JavaScript would read 2026-02-30 as March 2) */
export const isDay = (x: unknown): x is string =>
  typeof x === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(x) && !Number.isNaN(Date.parse(x)) && new Date(`${x}T00:00:00Z`).toISOString().slice(0, 10) === x

/** The instants covering whole Minnesota days, `first` to `last` inclusive */
export const periodFor = (first: string, last: string) => ({ from: startOfDayInMinnesota(first), to: startOfDayInMinnesota(nextDay(last)) })
