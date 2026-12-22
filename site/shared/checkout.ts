import * as v from 'valibot'
import { US_STATES } from './pricing'

/** What the cart and checkout pages send to the server (PRD CHK; TECHNICAL_DESIGN §5). Shared by both sides. */

export const MAX_CHECKOUT_BODY_BYTES = 32 * 1024
/** A hard ceiling on what a request may carry, whatever the settings say; the real limit comes from `settings` */
const MAX_LINES = 20
const MAX_COPIES_IN_REQUEST = 50

const uuid = v.pipe(v.string(), v.uuid())
const label = v.nullable(v.pipe(v.string(), v.maxLength(100)))

export const CartLineSchema = v.object({
  editionId: uuid,
  dedications: v.pipe(v.array(v.pipe(v.string(), v.maxLength(1000))), v.minLength(1), v.maxLength(MAX_COPIES_IN_REQUEST)),
  shownPriceCents: v.optional(v.pipe(v.number(), v.integer(), v.minValue(0), v.maxValue(1_000_000))),
})
export const CartSchema = v.pipe(v.array(CartLineSchema), v.maxLength(MAX_LINES))

/** The visit, for analytics (ANALYTICS §5). Optional: the buyer may have turned analytics off */
export const VisitSchema = v.object({
  visitId: uuid,
  page: v.pipe(v.string(), v.startsWith('/'), v.maxLength(300)),
  device: v.picklist(['phone', 'tablet', 'desktop']),
  source: v.pipe(v.string(), v.maxLength(100)),
  medium: v.pipe(v.string(), v.maxLength(100)),
  campaign: label,
  firstSource: label,
  firstMedium: label,
  firstCampaign: label,
  /** Our own device */
  test: v.boolean(),
})
export type VisitInfo = v.InferOutput<typeof VisitSchema>

export const QuoteRequestSchema = v.object({
  lines: CartSchema,
  state: v.optional(v.nullable(v.pipe(v.string(), v.regex(/^[A-Za-z]{2}$/)))),
})

export const BeginCheckoutSchema = v.object({
  lines: CartSchema,
  visit: v.optional(v.nullable(VisitSchema)),
  /** Made by the page and kept for the visit, so a reload doesn't count a second begin_checkout */
  eventId: uuid,
})

const text = (max: number, message: string) => v.pipe(v.string(), v.trim(), v.nonEmpty(message), v.maxLength(max, message))
const optionalText = (max: number) => v.pipe(v.optional(v.nullable(v.string()), ''), v.transform((s) => (s ?? '').trim() || null), v.nullable(v.pipe(v.string(), v.maxLength(max))))
const STATE_CODES = US_STATES.map(([code]) => code)

export const DetailsSchema = v.object({
  email: v.pipe(v.string(), v.trim(), v.toLowerCase(), v.maxLength(254), v.email('Please enter a whole email address, like name@example.com.')),
  name: text(100, 'Please enter your name.'),
  phone: optionalText(30),
  ship: v.object({
    name: text(100, "Please enter the name of the person you're sending to."),
    line1: text(120, 'Please enter the street address.'),
    line2: optionalText(120),
    city: text(80, 'Please enter the city.'),
    state: v.pipe(v.string(), v.toUpperCase(), v.picklist(STATE_CODES, 'Please choose the state.')),
    postal: v.pipe(v.string(), v.trim(), v.regex(/^\d{5}(-\d{4})?$/, 'Please enter a 5-digit ZIP code.')),
  }),
  marketingOptIn: v.boolean(),
})
export type CheckoutDetails = v.InferInput<typeof DetailsSchema>
export type ValidDetails = v.InferOutput<typeof DetailsSchema>

export const CreateOrderSchema = v.object({
  /** Made by the page for this attempt: becomes the order's ID, so pressing Pay twice makes one order */
  attemptId: uuid,
  lines: CartSchema,
  details: DetailsSchema,
  /** The total the buyer was shown. If today's differs, nothing is charged and the new total is shown (CHK-16) */
  expectedTotalCents: v.pipe(v.number(), v.integer(), v.minValue(0)),
  visit: v.optional(v.nullable(VisitSchema)),
})

export const CaptureSchema = v.object({
  token: v.pipe(v.string(), v.regex(/^[A-Za-z0-9_-]{43}$/)),
  paypalOrderId: v.pipe(v.string(), v.maxLength(64)),
})

/** Why a payment didn't go through, as the analytics `payment_failed` reason (ANALYTICS §4) */
export const FAILURE_REASONS = ['cancelled', 'declined', 'error', 'not_approved'] as const
export type FailureReason = (typeof FAILURE_REASONS)[number]

export const PaymentFailedSchema = v.object({
  token: v.pipe(v.string(), v.regex(/^[A-Za-z0-9_-]{43}$/)),
  reason: v.picklist(FAILURE_REASONS),
  visit: v.optional(v.nullable(VisitSchema)),
})

/** First message for the field that failed, keyed by its path, e.g. 'ship.postal' */
export function fieldErrors(issues: v.BaseIssue<unknown>[]): Record<string, string> {
  const out: Record<string, string> = {}
  for (const issue of issues) {
    const key = (issue.path ?? []).map((p) => String(p.key)).join('.')
    out[key] ??= issue.message
  }
  return out
}

/** How the browser should pay: PayPal's buttons, or the stand-in for tests and a developer's machine */
export interface PaymentSetup {
  mode: 'sandbox' | 'live' | 'fake'
  clientId: string | null
}
