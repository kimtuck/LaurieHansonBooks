import type { H3Event } from 'h3'
import * as v from 'valibot'
import { EVENT_SCHEMA_VERSION } from '#shared/analytics/events'
import { fieldErrors, type VisitInfo } from '#shared/checkout'
import { cleanDedication, type CartLine, type Quote } from '#shared/pricing'
import type { EventRow } from './events'
import type { EmailConfig } from './email'
import type { Store } from './store'

/** Shared steps for the cart, checkout and order routes (TECHNICAL_DESIGN §5). */

export type ServerEventName = 'begin_checkout' | 'payment_started' | 'payment_failed'

/** An analytics event logged by the server itself (ANALYTICS §2, steps 4 and 5). Never throws. */
export async function logServerEvent(
  store: Store,
  name: ServerEventName,
  visit: VisitInfo | null | undefined,
  details: { id?: string; valueCents?: number; quantity?: number; preorder?: boolean; props?: Record<string, unknown> },
  forceTest: boolean,
): Promise<void> {
  // Without a visit (analytics turned off in this browser) there is nothing to count it against
  if (!visit) return
  const row: EventRow = {
    id: details.id ?? crypto.randomUUID(),
    occurred_at: new Date().toISOString(),
    schema_version: EVENT_SCHEMA_VERSION,
    name,
    visit_id: visit.visitId.toLowerCase(),
    page: visit.page,
    book: null,
    edition: null,
    preorder: details.preorder ?? null,
    quantity: details.quantity ?? null,
    value_cents: details.valueCents ?? null,
    destination: null,
    device: visit.device,
    source: visit.source.toLowerCase(),
    medium: visit.medium.toLowerCase(),
    campaign: visit.campaign?.toLowerCase() ?? null,
    first_source: visit.firstSource?.toLowerCase() ?? null,
    first_medium: visit.firstMedium?.toLowerCase() ?? null,
    first_campaign: visit.firstCampaign?.toLowerCase() ?? null,
    test: forceTest || visit.test,
    props: details.props ?? {},
  }
  try {
    await store.insertEvents([row])
  } catch (error) {
    console.error(`[events] ${name} not saved:`, error instanceof Error ? error.message : error)
  }
}

/** What an analytics event says about a quote: copies, book total, whether any is a pre-order, and the books */
export const quoteFacts = (q: Quote) => ({
  quantity: q.copies,
  valueCents: q.booksCents,
  preorder: q.lines.some((l) => l.preorder),
  props: { books: [...new Set(q.lines.map((l) => l.bookSlug).filter(Boolean))].join(',').slice(0, 200), shipping_cents: q.shippingCents },
})

/** Refuse requests from other sites and oversized bodies, then read and check the JSON body. */
export async function readChecked<T extends v.GenericSchema>(event: H3Event, schema: T, maxBytes: number): Promise<v.InferOutput<T>> {
  const headers = event.headers
  if (!isFromOurSite({ origin: headers.get('origin'), secFetchSite: headers.get('sec-fetch-site'), host: getRequestHost(event, { xForwardedHost: true }) })) {
    throw createError({ statusCode: 403, statusMessage: 'Not from this site' })
  }
  if (Number(headers.get('content-length') ?? 0) > maxBytes) throw createError({ statusCode: 413, statusMessage: 'Too large' })
  const raw = await readRawBody(event, 'utf8')
  if (!raw || new TextEncoder().encode(raw).length > maxBytes) throw createError({ statusCode: raw ? 413 : 400, statusMessage: raw ? 'Too large' : 'Empty' })
  let json: unknown
  try {
    json = JSON.parse(raw)
  } catch {
    throw createError({ statusCode: 400, statusMessage: 'Not JSON' })
  }
  const result = v.safeParse(schema, json)
  if (!result.success) {
    throw createError({ statusCode: 400, statusMessage: 'Please check the form', data: { fields: fieldErrors(result.issues) } })
  }
  return result.output
}

/** Tidy the dedications the way they will be stored and printed */
export const cleanLines = (lines: CartLine[]): CartLine[] => lines.map((l) => ({ ...l, dedications: l.dedications.map(cleanDedication) }))

const DEV_ORDER_TOKEN_KEY = 'local-only: set NUXT_ORDER_TOKEN_KEY on Netlify'

/** Email settings, with the key for order-status links */
export function emailConfig(event?: H3Event): EmailConfig & { ownerEmail: string | null } {
  const c = useRuntimeConfig(event)
  return {
    resendApiKey: c.resendApiKey,
    emailFrom: c.emailFrom,
    emailReplyTo: c.emailReplyTo,
    siteUrl: c.public.siteUrl || (event ? getRequestURL(event).origin : ''),
    statementName: c.statementName,
    orderTokenKey: orderTokenKey(event),
    ownerEmail: c.ownerEmail || null,
  }
}

/** The key for order-status links. Required on Netlify; a fixed one is fine on a developer's machine */
export function orderTokenKey(event?: H3Event): string {
  const key = useRuntimeConfig(event).orderTokenKey
  if (key) return key
  if (process.env.NETLIFY || process.env.SITE_ID) throw createError({ statusCode: 503, statusMessage: 'Ordering is not set up yet' })
  return DEV_ORDER_TOKEN_KEY
}

/**
 * Can the site take money? The live site refuses until the accountant's tax rates are entered or "no tax" is chosen
 * on purpose (TECHNICAL_DESIGN §5, CMP-01). Test sites always can.
 */
export function canTakePayment(siteEnv: string, pricing: { settings: { noTaxConfirmed: boolean }; taxRates: unknown[] }): boolean {
  return siteEnv !== 'live' || pricing.settings.noTaxConfirmed || pricing.taxRates.length > 0
}
