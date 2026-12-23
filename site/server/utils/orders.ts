import { createHash, createHmac } from 'node:crypto'
import type { PaymentStatus, FulfilmentStatus, OrderView, OrderViewShipment } from '#shared/order'

/** Types and small helpers for orders on the server (TECHNICAL_DESIGN §4, §5). */

export interface ShipTo {
  name: string
  line1: string
  line2: string | null
  city: string
  state: string
  postal: string
}

/** What `create_pending_order` takes. Prices are never part of it: the database works them out. */
export interface PendingOrderInput {
  id: string
  tokenHash: string
  email: string
  name: string
  phone: string | null
  ship: ShipTo
  marketingOptIn: boolean
  visitId: string | null
  source: string | null
  medium: string | null
  campaign: string | null
  firstSource: string | null
  firstMedium: string | null
  firstCampaign: string | null
  test: boolean
  items: { editionId: string; dedication: string }[]
  expectedTotalCents: number | null
}

export type PendingOrderStatus = 'created' | 'existing' | 'repriced' | 'unavailable' | 'over_limit' | 'dedication_too_long' | 'empty'

export interface PendingOrderResult {
  status: PendingOrderStatus
  id?: string
  number?: number
  booksCents?: number
  shippingCents?: number
  taxCents?: number
  totalCents?: number
  paypalOrderId?: string | null
  paymentStatus?: PaymentStatus
  /** For an existing order: was it asked for again with the same email? */
  sameBuyer?: boolean
}

/** An order as the server needs it to talk to PayPal */
export interface OrderRecord {
  id: string
  number: number
  paymentStatus: PaymentStatus
  totalCents: number
  paypalOrderId: string | null
  createdAt: string
  test: boolean
}

export interface CaptureInput {
  orderId: string
  captureId: string
  /** PayPal's capture status: COMPLETED, PENDING, DECLINED, ... */
  status: string
  amountCents: number
  currency: string
  feeCents: number | null
  ownerEmail: string | null
}

export type CaptureStatus = 'paid' | 'already_paid' | 'not_completed' | 'mismatch' | 'not_found'
export interface CaptureResult {
  status: CaptureStatus
  changed: boolean
  number?: number
}

/** The full order, for emails and the status page (which shows only its OrderView part) */
export interface OrderDetail extends OrderView {
  id: string
  email: string
  phone: string | null
  marketingOptIn: boolean
  test: boolean
  shipments: (OrderViewShipment & { id: string })[]
  /** Completed refunds made in PayPal */
  refunds: { id: string; amountCents: number; createdAt: string }[]
}

/** What `record_refund` answers */
export interface RefundResult {
  status: 'recorded' | 'already' | 'not_completed' | 'unknown_capture'
  orderId?: string
  paymentStatus?: PaymentStatus
}

export interface OutboxEmail {
  id: string
  idempotencyKey: string
  template: 'order_confirmation' | 'owner_order_alert' | 'owner_payment_review' | 'inquiry_notification' | 'order_shipped' | 'order_refunded'
  recipient: string
  orderId: string | null
  inquiryId: string | null
  /** The shipment a shipping notice is about */
  shipmentId: string | null
  /** The refund a refund notice is about */
  refundId: string | null
  attempts: number
}

export interface InquiryRow {
  type: 'general' | 'order' | 'bulk' | 'visit'
  name: string
  email: string
  organization: string | null
  message: string
  page: string
  test: boolean
}

export interface SavedInquiry extends InquiryRow {
  id: string
  createdAt: string
}

export type { PaymentStatus, FulfilmentStatus }

/**
 * The secret in an order's status link (POST-02): an HMAC of the order's ID with the server's key, so any email,
 * sent at any time, can carry the link. Only its hash is stored, so the database alone can't produce a link.
 */
export const orderToken = (key: string, orderId: string) => createHmac('sha256', key).update(`order-status:${orderId}`).digest('base64url')
export const hashToken = (token: string) => createHash('sha256').update(token).digest('hex')
export const isOrderToken = (token: unknown): token is string => typeof token === 'string' && /^[A-Za-z0-9_-]{43}$/.test(token)

/** 'LH-1042' */
export const orderLabel = (number: number) => `LH-${number}`
