import * as v from 'valibot'
import { formatCents } from './catalog'
import type { FulfilmentStatus, PaymentStatus } from './order'
import { US_STATES } from './pricing'

/** What the back office shows and sends (PRD BO-01 to BO-17, BO-31, BO-33; TECHNICAL_DESIGN §12). */

export type StaffRole = 'owner' | 'staff'
export interface StaffInfo {
  name: string
  role: StaffRole
}

/** Who is signed in, and where: test sites show all their (test) data, and say so */
export interface AdminMe extends StaffInfo {
  testSite: boolean
}

export const ORDER_TABS = [
  { id: 'to_sign', label: 'To sign' },
  { id: 'ready', label: 'Ready to mail' },
  { id: 'waiting', label: 'Pre-orders' },
  { id: 'attention', label: 'Needs attention' },
  { id: 'shipped', label: 'Shipped' },
  { id: 'unpaid', label: 'Unpaid' },
  { id: 'refunded', label: 'Refunded' },
  { id: 'all', label: 'All' },
] as const
export type OrderTab = (typeof ORDER_TABS)[number]['id']
export const isOrderTab = (x: unknown): x is OrderTab => ORDER_TABS.some((t) => t.id === x)

export interface OrderListRow {
  id: string
  label: string
  name: string
  email: string
  shipName: string
  shipState: string
  paymentStatus: PaymentStatus
  totalCents: number
  test: boolean
  createdAt: string
  paidAt: string | null
  copies: number
  dedications: number
  titles: string[]
  shipments: { id: string; status: FulfilmentStatus }[]
}

export interface ShipAddress {
  name: string
  line1: string
  line2: string | null
  city: string
  state: string
  postal: string
}

export interface AdminOrderItem {
  id: string
  position: number
  title: string
  bookSlug: string
  format: 'hardcover' | 'softcover' | 'ebook'
  preorder: boolean
  priceCents: number
  dedication: string
  shipmentId: string | null
}

export interface AdminShipment {
  id: string
  status: FulfilmentStatus
  carrier: string | null
  tracking: string | null
  shippedAt: string | null
  createdAt: string
}

export interface AuditEntry {
  at: string
  actor: string
  action: string
  subject: string | null
  details: Record<string, any>
}

export interface AdminOrder {
  id: string
  label: string
  paymentStatus: PaymentStatus
  failureReason: string | null
  email: string
  name: string
  phone: string | null
  marketingOptIn: boolean
  test: boolean
  ship: ShipAddress
  booksCents: number
  shippingCents: number
  taxCents: number
  totalCents: number
  createdAt: string
  paidAt: string | null
  paypalOrderId: string | null
  source: string | null
  medium: string | null
  campaign: string | null
  items: AdminOrderItem[]
  shipments: AdminShipment[]
  payments: { captureId: string; status: string; amountCents: number; feeCents: number | null; refundedCents: number; createdAt: string }[]
  refunds: { id: string; amountCents: number; status: string; createdAt: string }[]
  emails: { template: string; recipient: string; status: string; attempts: number; lastError: string | null; sentAt: string | null; createdAt: string }[]
  log: AuditEntry[]
}

/** One copy on the signing sheet (BO-12) */
export interface SigningCopy {
  itemId: string
  orderId: string
  label: string
  shipmentId: string
  title: string
  bookSlug: string
  position: number
  dedication: string
  shipName: string
  paidAt: string | null
}

/** One packing slip (BO-13). Never shows prices, so a gift arrives without them */
export interface PackingSlip {
  shipmentId: string
  orderId: string
  label: string
  status: FulfilmentStatus
  name: string
  ship: ShipAddress
  items: { title: string; dedication: string }[]
  paidAt: string | null
}

export interface AdminCounts {
  /** Copies waiting to be signed */
  toSign: number
  /** Shipments signed and ready to mail */
  ready: number
  /** Pre-ordered copies waiting for their book's release */
  waiting: number
  attention: number
  unpaidToday: number
  messagesWeek: number
}

export interface PriceSheetEdition {
  id: string
  bookSlug: string
  bookTitle: string
  format: 'hardcover' | 'softcover' | 'ebook'
  availability: 'available' | 'preorder' | 'coming_soon' | 'retired'
  priceCents: number | null
  preorderPriceCents: number | null
  listPriceCents: number | null
}
export interface PriceSheet {
  editions: PriceSheetEdition[]
  shipping: { baseCents: number; perBookCents: number }
}

/** Plain words for the staff (the buyer's words are in order.ts) */
export function staffPaymentLabel(status: PaymentStatus): string {
  return {
    pending: 'Unpaid',
    paid: 'Paid',
    partly_refunded: 'Partly refunded',
    refunded: 'Refunded',
    failed: 'Payment failed',
    needs_review: 'Payment needs checking',
  }[status]
}

export function staffShipmentLabel(status: FulfilmentStatus): string {
  return {
    waiting_for_release: 'Waiting for release',
    to_sign: 'To sign',
    ready: 'Ready to mail',
    shipped: 'Shipped',
    on_hold: 'On hold',
    cancelled: 'Cancelled',
  }[status]
}

/** The moves a person may make by hand; the database checks them again (admin_set_shipment_status) */
export const SHIPMENT_MOVES: Record<FulfilmentStatus, { to: FulfilmentStatus; label: string }[]> = {
  to_sign: [{ to: 'ready', label: 'Mark signed' }, { to: 'on_hold', label: 'Put on hold' }, { to: 'cancelled', label: 'Cancel' }],
  ready: [{ to: 'to_sign', label: 'Back to "to sign"' }, { to: 'on_hold', label: 'Put on hold' }, { to: 'cancelled', label: 'Cancel' }],
  waiting_for_release: [{ to: 'to_sign', label: 'Release now' }, { to: 'on_hold', label: 'Put on hold' }, { to: 'cancelled', label: 'Cancel' }],
  on_hold: [{ to: 'to_sign', label: 'Back to "to sign"' }, { to: 'ready', label: 'Ready to mail' }, { to: 'cancelled', label: 'Cancel' }],
  cancelled: [{ to: 'to_sign', label: 'Restore' }],
  shipped: [],
}

export const CARRIERS = ['USPS', 'UPS', 'FedEx', 'Hand delivered'] as const

export { trackingUrl } from './order'

const TEMPLATE_NAMES: Record<string, string> = {
  order_confirmation: 'Order confirmation',
  owner_order_alert: 'New-order alert to the owner',
  owner_payment_review: 'Payment check alert to the owner',
  order_shipped: 'Shipping notice',
  order_refunded: 'Refund notice',
  inquiry_notification: 'Message notification',
}
export const templateName = (t: string) => TEMPLATE_NAMES[t] ?? t

const money = (c: unknown) => (typeof c === 'number' ? formatCents(c) : 'none')

/** A line of the audit log as a sentence, for the order's timeline */
export function describeLog(e: AuditEntry): string {
  const d = e.details
  switch (e.action) {
    case 'shipment_status':
      return `${staffShipmentLabel(d.from)} → ${staffShipmentLabel(d.to)}`
    case 'shipped':
      return `Shipped${d.carrier ? ` by ${d.carrier}` : ''}${d.tracking ? `, tracking ${d.tracking}` : ''}`
    case 'address':
      return 'Changed the shipping address'
    case 'dedication':
      return `Changed copy ${d.position}'s dedication from “${d.from || '(signature only)'}” to “${d.to || '(signature only)'}”`
    case 'note':
      return String(d.text ?? '')
    case 'test_flag':
      return d.to ? 'Marked as a test order' : 'Marked as a real order'
    case 'released':
      return 'Released: the pre-ordered book is out'
    case 'refunded':
      return `Refunded ${money(d.amount_cents)} in PayPal`
    case 'edition':
      return `Changed ${d.book}: price ${money(d.from?.price_cents)} → ${money(d.to?.price_cents)}`
    case 'shipping':
      return `Changed shipping: ${money(d.from?.base_cents)} + ${money(d.from?.per_book_cents)} a book → ${money(d.to?.base_cents)} + ${money(d.to?.per_book_cents)} a book`
    default:
      return e.action
  }
}

/** Dates and times as Laurie reads them: Minnesota time */
export function formatWhen(iso: string | null, withTime = true): string {
  if (!iso) return ''
  return new Intl.DateTimeFormat('en-US', {
    timeZone: 'America/Chicago',
    month: 'short',
    day: 'numeric',
    year: 'numeric',
    ...(withTime ? { hour: 'numeric', minute: '2-digit' } : {}),
  }).format(new Date(iso))
}

/**
 * Unusual price changes that ask "are you sure?" (BO-31): above the list price, free, more than double, or less
 * than half of today's. The server checks these again; the screen only asks first.
 */
export function priceWarnings(before: { priceCents: number | null }, after: { priceCents: number | null; preorderPriceCents: number | null; listPriceCents: number | null }): string[] {
  const out: string[] = []
  for (const [label, cents] of [['price', after.priceCents], ['pre-order price', after.preorderPriceCents]] as const) {
    if (cents === null) continue
    if (cents === 0) out.push(`The ${label} is $0.00: the book would be free.`)
    if (after.listPriceCents !== null && cents > after.listPriceCents) out.push(`The ${label} (${formatCents(cents)}) is above the list price (${formatCents(after.listPriceCents)}).`)
  }
  if (before.priceCents && after.priceCents !== null && after.priceCents > 0) {
    if (after.priceCents > before.priceCents * 2) out.push(`The price more than doubles, from ${formatCents(before.priceCents)} to ${formatCents(after.priceCents)}.`)
    if (after.priceCents * 2 < before.priceCents) out.push(`The price drops by more than half, from ${formatCents(before.priceCents)} to ${formatCents(after.priceCents)}.`)
  }
  return out
}

export function shippingWarnings(before: { baseCents: number; perBookCents: number }, after: { baseCents: number; perBookCents: number }): string[] {
  const out: string[] = []
  const one = (s: { baseCents: number; perBookCents: number }) => s.baseCents + s.perBookCents
  if (one(after) === 0) out.push('Shipping would be free.')
  if (one(before) > 0 && one(after) > one(before) * 2) out.push(`Shipping for one book more than doubles, from ${formatCents(one(before))} to ${formatCents(one(after))}.`)
  if (after.baseCents > 2000 || after.perBookCents > 1000) out.push('That is a lot for shipping: over $20 a parcel or $10 a book.')
  return out
}

// What the back office's forms send. The database checks again; these give helpful messages first.

const cents = v.pipe(v.number(), v.integer(), v.minValue(0, 'Please enter an amount of $0.00 or more.'), v.maxValue(100_000, 'That is more than $1,000.'))
const text = (max: number) => v.pipe(v.string(), v.trim(), v.maxLength(max, `Please keep it under ${max} characters.`))
const required = (max: number, what: string) => v.pipe(text(max), v.minLength(1, `Please enter ${what}.`))
const uuid = v.pipe(v.string(), v.uuid())

export const SignInSchema = v.object({
  email: v.pipe(v.string(), v.trim(), v.toLowerCase(), v.email('Please enter your email address.'), v.maxLength(254)),
  password: v.pipe(v.string(), v.minLength(1, 'Please enter your password.'), v.maxLength(200)),
})

export const CodeSchema = v.object({
  code: v.pipe(v.string(), v.trim(), v.regex(/^\d{6}$/, 'Please enter the 6-digit code from your authenticator app.')),
  factorId: v.optional(v.pipe(v.string(), v.maxLength(100))),
})

export const AddressSchema = v.object({
  name: required(100, 'a name'),
  line1: required(120, 'the street address'),
  line2: v.nullish(text(120), null),
  city: required(80, 'the city'),
  state: v.pipe(v.string(), v.trim(), v.toUpperCase(), v.picklist(US_STATES.map(([code]) => code), 'Please choose a state.')),
  postal: v.pipe(v.string(), v.trim(), v.regex(/^\d{5}(-\d{4})?$/, 'Please enter a 5-digit ZIP code.')),
})

export const DedicationSchema = v.object({ itemId: uuid, dedication: text(1000) })
export const NoteSchema = v.object({ text: required(2000, 'a note') })
export const TestFlagSchema = v.object({ test: v.boolean() })

export const ShipmentStatusSchema = v.object({
  ids: v.pipe(v.array(uuid), v.minLength(1), v.maxLength(200)),
  status: v.picklist(['to_sign', 'ready', 'on_hold', 'cancelled', 'waiting_for_release']),
})

export const ShipSchema = v.object({
  carrier: text(40),
  shipments: v.pipe(v.array(v.object({ id: uuid, tracking: v.optional(text(60), '') })), v.minLength(1), v.maxLength(200)),
})

export const EditionPriceSchema = v.object({
  id: uuid,
  priceCents: v.nullable(cents),
  preorderPriceCents: v.nullable(cents),
  listPriceCents: v.nullable(cents),
  availability: v.picklist(['available', 'preorder', 'coming_soon', 'retired']),
  confirm: v.optional(v.boolean(), false),
})

export const ShippingSchema = v.object({
  baseCents: cents,
  perBookCents: cents,
  confirm: v.optional(v.boolean(), false),
})

export const MAX_ADMIN_BODY_BYTES = 32 * 1024
