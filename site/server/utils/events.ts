import * as v from 'valibot'
import { isbot } from 'isbot'
import { EVENT_NAMES, EVENT_SCHEMA_VERSION, MAX_EVENTS_BODY_BYTES, MAX_EVENTS_PER_REQUEST } from '#shared/analytics/events'

const uuid = v.pipe(v.string(), v.uuid())
const label = v.pipe(v.string(), v.maxLength(100))
const optionalLabel = v.nullable(label)

const EventSchema = v.object({
  id: uuid,
  name: v.picklist(EVENT_NAMES),
  visitId: uuid,
  page: v.pipe(v.string(), v.startsWith('/'), v.maxLength(300)),
  device: v.picklist(['phone', 'tablet', 'desktop']),
  source: label,
  medium: label,
  campaign: optionalLabel,
  firstSource: optionalLabel,
  firstMedium: optionalLabel,
  firstCampaign: optionalLabel,
  test: v.boolean(),
  book: v.optional(v.pipe(v.string(), v.regex(/^[a-z0-9]+(?:-[a-z0-9]+)*$/), v.maxLength(80))),
  edition: v.optional(uuid),
  preorder: v.optional(v.boolean()),
  quantity: v.optional(v.pipe(v.number(), v.integer(), v.minValue(0), v.maxValue(100))),
  valueCents: v.optional(v.pipe(v.number(), v.integer(), v.minValue(0), v.maxValue(10_000_000))),
  destination: v.optional(v.pipe(v.string(), v.maxLength(200))),
  props: v.optional(
    v.pipe(
      v.record(v.pipe(v.string(), v.maxLength(40)), v.nullable(v.union([v.pipe(v.string(), v.maxLength(200)), v.number(), v.boolean()]))),
      v.check((r) => Object.keys(r).length <= 10, 'Too many props'),
    ),
  ),
})

const BatchSchema = v.object({
  events: v.pipe(v.array(EventSchema), v.minLength(1), v.maxLength(MAX_EVENTS_PER_REQUEST)),
})

export type ValidEvent = v.InferOutput<typeof EventSchema>

/** A row for `public.events` / `insert_events`. The time is the server's, never the browser's. */
export interface EventRow {
  id: string
  occurred_at: string
  schema_version: number
  name: string
  visit_id: string
  page: string
  book: string | null
  edition: string | null
  preorder: boolean | null
  quantity: number | null
  value_cents: number | null
  destination: string | null
  device: string
  source: string
  medium: string
  campaign: string | null
  first_source: string | null
  first_medium: string | null
  first_campaign: string | null
  test: boolean
  props: Record<string, unknown>
}

export type ParseResult = { ok: true; events: ValidEvent[] } | { ok: false; status: 400 | 413; reason: string }

/** Size check, JSON parse and schema check for a request body. */
export function parseEventBatch(body: string | undefined | null): ParseResult {
  if (!body) return { ok: false, status: 400, reason: 'empty body' }
  if (new TextEncoder().encode(body).length > MAX_EVENTS_BODY_BYTES) return { ok: false, status: 413, reason: 'body too large' }
  let json: unknown
  try {
    json = JSON.parse(body)
  } catch {
    return { ok: false, status: 400, reason: 'not JSON' }
  }
  const result = v.safeParse(BatchSchema, json)
  if (!result.success) return { ok: false, status: 400, reason: v.summarize(result.issues) }
  return { ok: true, events: result.output.events }
}

/**
 * Turn checked events into rows. `forceTest` marks everything as test, for every site except live,
 * so previews and local runs never count in reports.
 */
export function toEventRows(events: ValidEvent[], now: Date, forceTest: boolean): EventRow[] {
  const at = now.toISOString()
  return events.map((e) => ({
    id: e.id.toLowerCase(),
    occurred_at: at,
    schema_version: EVENT_SCHEMA_VERSION,
    name: e.name,
    visit_id: e.visitId.toLowerCase(),
    page: e.page,
    book: e.book ?? null,
    edition: e.edition ?? null,
    preorder: e.preorder ?? null,
    quantity: e.quantity ?? null,
    value_cents: e.valueCents ?? null,
    destination: e.destination ?? null,
    device: e.device,
    source: e.source.toLowerCase(),
    medium: e.medium.toLowerCase(),
    campaign: e.campaign?.toLowerCase() ?? null,
    first_source: e.firstSource?.toLowerCase() ?? null,
    first_medium: e.firstMedium?.toLowerCase() ?? null,
    first_campaign: e.firstCampaign?.toLowerCase() ?? null,
    test: forceTest || e.test,
    props: e.props ?? {},
  }))
}

export interface RequestFacts {
  origin?: string | null
  secFetchSite?: string | null
  host?: string | null
  userAgent?: string | null
}

/**
 * Accept only requests sent by our own pages. Browsers send `Sec-Fetch-Site`; older ones send `Origin`.
 * A request with neither (a script, a crawler) is refused.
 */
export function isFromOurSite({ origin, secFetchSite, host }: RequestFacts): boolean {
  if (secFetchSite) return secFetchSite === 'same-origin'
  if (!origin || !host) return false
  try {
    return new URL(origin).host.toLowerCase() === host.toLowerCase()
  } catch {
    return false
  }
}

/** Known bots, and anything without a browser name. */
export const isBotRequest = (userAgent: string | null | undefined) => !userAgent || isbot(userAgent)
