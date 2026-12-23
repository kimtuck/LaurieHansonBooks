import { createClient, type SupabaseClient } from '@supabase/supabase-js'
import { BOOK_SELECT, toCatalogBooks, type BookRow, type CatalogBook } from '#shared/catalog'
import { priceCart, type PricingData, type PricedEdition, type TaxRate } from '#shared/pricing'
import type { FulfilmentStatus, OrderViewItem, OrderViewShipment, PaymentStatus } from '#shared/order'
import type { EventRow } from './events'
import { createMemoryAdmin, createSupabaseAdmin, FAKE_STAFF, type AdminStore, type MemoryAuditEntry } from './admin'
import {
  orderLabel,
  type CaptureInput,
  type CaptureResult,
  type InquiryRow,
  type OrderDetail,
  type OrderRecord,
  type OutboxEmail,
  type PendingOrderInput,
  type PendingOrderResult,
  type RefundResult,
  type SavedInquiry,
} from './orders'
import snapshot from '../data/catalog-snapshot.json'

/**
 * Everything the server reads or writes goes through a Store (docs/TECHNICAL_DESIGN.md §2).
 * - `supabase`: the real database, through supabase-js and the secret key. Steps that must happen together are database functions.
 * - `memory`: for `npm run dev` without a database, and for the browser tests. Refused on Netlify.
 */
export interface Store {
  kind: 'supabase' | 'memory'
  loadCatalog(signal: AbortSignal): Promise<CatalogBook[]>
  /** Saves events, ignoring any ID already saved. Returns how many were new. */
  insertEvents(rows: EventRow[]): Promise<number>
  /** Saves a signup, or refreshes the one already saved for this email and interest. */
  saveSignup(row: SignupRow): Promise<SavedSignup>
  /** Records one attempt to add a signup to MailerLite: `error` null means it worked. */
  recordSignupSync(id: string, attempts: number, error: string | null): Promise<void>
  /** Signups not yet in MailerLite, with fewer than `maxAttempts` tries */
  unsyncedSignups(maxAttempts: number, limit: number): Promise<{ id: string; email: string; interest: string; attempts: number }[]>

  /** Today's prices, shipping, limits and tax rates (stage 3) */
  loadPricing(): Promise<PricingData>
  /** Prices and saves a pending order in one step (`create_pending_order`) */
  createPendingOrder(input: PendingOrderInput): Promise<PendingOrderResult>
  setPayPalOrderId(orderId: string, paypalOrderId: string): Promise<void>
  getOrder(id: string): Promise<OrderRecord | null>
  /** The whole order, by its ID or by the hash of its status-link secret */
  getOrderDetail(by: { id: string } | { tokenHash: string }): Promise<OrderDetail | null>
  /** Saves a capture and, if it completes the payment, marks the order paid with its shipments and emails (`record_capture`) */
  recordCapture(input: CaptureInput): Promise<CaptureResult>
  /** Marks a pending order failed. False when it wasn't pending */
  markOrderFailed(id: string, reason: string): Promise<boolean>
  /** Sets a pending order aside for the owner, and queues the owner's email about it when an address is given. False when it wasn't pending */
  markOrderForReview(id: string, reason: string, ownerEmail: string | null): Promise<boolean>
  /** Pending orders created before `before`, oldest first, for the scheduled check */
  listPendingOrders(before: Date, limit: number): Promise<OrderRecord[]>
  /** Saves a PayPal notification once. `processed` says whether an earlier delivery finished it */
  saveWebhookEvent(e: { id: string; type: string; resourceId: string | null; payload: unknown }): Promise<{ processed: boolean; attempts: number }>
  /** `error` null: processed */
  markWebhookEvent(id: string, attempts: number, error: string | null): Promise<void>
  /** Emails waiting to go, oldest first; for one order or inquiry when given */
  pendingEmails(maxAttempts: number, limit: number, forId?: { orderId?: string; inquiryId?: string }): Promise<OutboxEmail[]>
  recordEmail(id: string, attempts: number, result: { ok: true; resendId: string | null } | { ok: false; error: string; final: boolean }): Promise<void>
  /** Saves a contact message and queues its notification to the owner, when an address is set */
  saveInquiry(row: InquiryRow, ownerEmail: string | null): Promise<SavedInquiry>
  getInquiry(id: string): Promise<SavedInquiry | null>

  /** Saves a refund made in PayPal; a completed one updates the order and queues the buyer's email (`record_refund`) */
  recordRefund(captureId: string, refundId: string, amountCents: number, status: string): Promise<RefundResult>
  /** Notifications saved but not finished, received before `before`, oldest first, for the scheduled check */
  unprocessedWebhookEvents(before: Date, maxAttempts: number, limit: number): Promise<{ id: string; payload: any; attempts: number }[]>
  /** The back office (stage 4): see admin.ts */
  admin: AdminStore
}

/** A row for `public.signups` */
export interface SignupRow {
  email: string
  interest: string
  page: string
  source: string | null
  medium: string | null
  campaign: string | null
  test: boolean
}

export interface SavedSignup {
  id: string
  /** Already in MailerLite from an earlier signup */
  synced: boolean
  attempts: number
}

export interface StoreConfig {
  dataStore?: string
  supabaseUrl?: string
  supabaseSecretKey?: string
}

export class StoreConfigError extends Error {}

const fail = (what: string, error: { message: string }): never => {
  throw new Error(`${what}: ${error.message}`)
}

interface OrderRow {
  id: string
  number: number
  payment_status: PaymentStatus
  total_cents: number
  paypal_order_id: string | null
  created_at: string
  test: boolean
}
const ORDER_COLUMNS = 'id,number,payment_status,total_cents,paypal_order_id,created_at,test'
const toOrderRecord = (r: OrderRow): OrderRecord => ({
  id: r.id,
  number: r.number,
  paymentStatus: r.payment_status,
  totalCents: r.total_cents,
  paypalOrderId: r.paypal_order_id,
  createdAt: r.created_at,
  test: r.test,
})

const DETAIL_COLUMNS =
  'id,number,payment_status,email,name,phone,ship_name,ship_line1,ship_line2,ship_city,ship_state,ship_postal,marketing_opt_in,' +
  'books_cents,shipping_cents,tax_cents,total_cents,test,created_at,paid_at,' +
  'order_items(position,title,book_slug,format,preorder,price_cents,dedication,shipment_id),' +
  'shipments(id,status,carrier,tracking,shipped_at,created_at),refunds(id,amount_cents,status,created_at)'

interface DetailRow {
  id: string
  number: number
  payment_status: PaymentStatus
  email: string
  name: string
  phone: string | null
  ship_name: string
  ship_line1: string
  ship_line2: string | null
  ship_city: string
  ship_state: string
  ship_postal: string
  marketing_opt_in: boolean
  books_cents: number
  shipping_cents: number
  tax_cents: number
  total_cents: number
  test: boolean
  created_at: string
  paid_at: string | null
  order_items: { position: number; title: string; book_slug: string; format: OrderViewItem['format']; preorder: boolean; price_cents: number; dedication: string; shipment_id: string | null }[]
  shipments: { id: string; status: FulfilmentStatus; carrier: string | null; tracking: string | null; shipped_at: string | null; created_at: string }[]
  refunds: { id: string; amount_cents: number; status: string; created_at: string }[]
}

function toOrderDetail(r: DetailRow, expectedRelease: string | null): OrderDetail {
  const items = [...r.order_items].sort((a, b) => a.position - b.position)
  const shipments: OrderDetail['shipments'] = [...r.shipments]
    .sort((a, b) => a.created_at.localeCompare(b.created_at))
    .map((s) => ({
      id: s.id,
      status: s.status,
      carrier: s.carrier,
      tracking: s.tracking,
      shippedAt: s.shipped_at,
      titles: items.filter((i) => i.shipment_id === s.id).map((i) => i.title),
    }))
  return {
    id: r.id,
    label: orderLabel(r.number),
    paymentStatus: r.payment_status,
    email: r.email,
    name: r.name,
    phone: r.phone,
    marketingOptIn: r.marketing_opt_in,
    test: r.test,
    ship: { name: r.ship_name, line1: r.ship_line1, line2: r.ship_line2, city: r.ship_city, state: r.ship_state, postal: r.ship_postal },
    items: items.map((i) => ({ title: i.title, bookSlug: i.book_slug, format: i.format, preorder: i.preorder, priceCents: i.price_cents, dedication: i.dedication })),
    shipments,
    refunds: (r.refunds ?? []).filter((x) => x.status === 'COMPLETED').map((x) => ({ id: x.id, amountCents: x.amount_cents, createdAt: x.created_at })),
    booksCents: r.books_cents,
    shippingCents: r.shipping_cents,
    taxCents: r.tax_cents,
    totalCents: r.total_cents,
    createdAt: r.created_at,
    paidAt: r.paid_at,
    expectedRelease,
  }
}

export function createSupabaseStore(url: string, secretKey: string): Store {
  const client: SupabaseClient = createClient(url, secretKey, {
    auth: { persistSession: false, autoRefreshToken: false, detectSessionInUrl: false },
  })

  const expectedReleaseFor = async (slugs: string[]): Promise<string | null> => {
    if (!slugs.length) return null
    const { data, error } = await client.from('books').select('expected_release').in('slug', slugs).not('expected_release', 'is', null)
    if (error) fail('books', error)
    const dates = (data ?? []).map((d) => d.expected_release as string).sort()
    return dates.at(-1) ?? null
  }

  return {
    kind: 'supabase',
    async loadCatalog(signal) {
      const { data, error } = await client.from('books').select(BOOK_SELECT).abortSignal(signal)
      if (error) throw new Error(`catalog: ${error.message}`)
      return toCatalogBooks((data ?? []) as unknown as BookRow[])
    },
    async insertEvents(rows) {
      const { data, error } = await client.rpc('insert_events', { p_events: rows })
      if (error) throw new Error(`insert_events: ${error.message}`)
      return Number(data ?? 0)
    },
    async saveSignup(row) {
      const { data, error } = await client
        .from('signups')
        .upsert(row, { onConflict: 'email,interest' })
        .select('id,synced_at,sync_attempts')
        .single()
      if (error) throw new Error(`signups: ${error.message}`)
      return { id: data.id, synced: data.synced_at !== null, attempts: data.sync_attempts }
    },
    async recordSignupSync(id, attempts, syncError) {
      const update = syncError === null
        ? { synced_at: new Date().toISOString(), sync_attempts: attempts, sync_error: null }
        : { sync_attempts: attempts, sync_error: syncError.slice(0, 500) }
      const { error } = await client.from('signups').update(update).eq('id', id)
      if (error) throw new Error(`signups: ${error.message}`)
    },
    async unsyncedSignups(maxAttempts, limit) {
      const { data, error } = await client
        .from('signups')
        .select('id,email,interest,sync_attempts')
        .is('synced_at', null)
        .lt('sync_attempts', maxAttempts)
        .order('created_at')
        .limit(limit)
      if (error) fail('signups', error)
      return (data ?? []).map((s) => ({ id: s.id, email: s.email, interest: s.interest, attempts: s.sync_attempts }))
    },

    async loadPricing() {
      const [editions, shipping, settings, tax] = await Promise.all([
        client.from('editions').select('id,format,availability,price_cents,preorder_price_cents,books(slug,title,expected_release)'),
        client.from('shipping_rule').select('base_cents,per_book_cents').single(),
        client.from('settings').select('max_copies_per_order,max_dedication_length,no_tax_confirmed').single(),
        client.from('tax_rates').select('place,rate_millionths,books,shipping,ebooks'),
      ])
      if (editions.error) fail('editions', editions.error)
      if (shipping.error) fail('shipping_rule', shipping.error)
      if (settings.error) fail('settings', settings.error)
      if (tax.error) fail('tax_rates', tax.error)
      type EditionJoin = { id: string; format: PricedEdition['format']; availability: PricedEdition['availability']; price_cents: number | null; preorder_price_cents: number | null; books: { slug: string; title: string; expected_release: string | null } }
      return {
        editions: (editions.data as unknown as EditionJoin[]).map((e) => ({
          id: e.id,
          bookSlug: e.books.slug,
          bookTitle: e.books.title,
          format: e.format,
          availability: e.availability,
          priceCents: e.price_cents,
          preorderPriceCents: e.preorder_price_cents,
          expectedRelease: e.books.expected_release,
        })),
        shipping: { baseCents: shipping.data!.base_cents, perBookCents: shipping.data!.per_book_cents },
        settings: {
          maxCopiesPerOrder: settings.data!.max_copies_per_order,
          maxDedicationLength: settings.data!.max_dedication_length,
          noTaxConfirmed: settings.data!.no_tax_confirmed,
        },
        taxRates: (tax.data ?? []).map((t) => ({ place: t.place, rateMillionths: t.rate_millionths, books: t.books, shipping: t.shipping, ebooks: t.ebooks })),
      }
    },
    async createPendingOrder(o) {
      const { data, error } = await client.rpc('create_pending_order', {
        p_order: {
          id: o.id,
          token_hash: o.tokenHash,
          email: o.email,
          name: o.name,
          phone: o.phone,
          ship: o.ship,
          marketing_opt_in: o.marketingOptIn,
          visit_id: o.visitId,
          source: o.source,
          medium: o.medium,
          campaign: o.campaign,
          first_source: o.firstSource,
          first_medium: o.firstMedium,
          first_campaign: o.firstCampaign,
          test: o.test,
          items: o.items.map((i) => ({ edition_id: i.editionId, dedication: i.dedication })),
          expected_total_cents: o.expectedTotalCents,
        },
      })
      if (error) fail('create_pending_order', error)
      const r = data as Record<string, unknown>
      return {
        status: r.status as PendingOrderResult['status'],
        id: r.id as string | undefined,
        number: r.number as number | undefined,
        booksCents: r.books_cents as number | undefined,
        shippingCents: r.shipping_cents as number | undefined,
        taxCents: r.tax_cents as number | undefined,
        totalCents: r.total_cents as number | undefined,
        paypalOrderId: (r.paypal_order_id as string | null | undefined) ?? null,
        paymentStatus: r.payment_status as PaymentStatus | undefined,
        sameBuyer: r.same_buyer as boolean | undefined,
      }
    },
    async setPayPalOrderId(orderId, paypalOrderId) {
      const { error } = await client.from('orders').update({ paypal_order_id: paypalOrderId }).eq('id', orderId)
      if (error) fail('orders', error)
    },
    async getOrder(id) {
      const { data, error } = await client.from('orders').select(ORDER_COLUMNS).eq('id', id).maybeSingle()
      if (error) fail('orders', error)
      return data ? toOrderRecord(data as OrderRow) : null
    },
    async getOrderDetail(by) {
      let query = client.from('orders').select(DETAIL_COLUMNS)
      query = 'id' in by ? query.eq('id', by.id) : query.eq('token_hash', by.tokenHash)
      const { data, error } = await query.maybeSingle()
      if (error) fail('orders', error)
      if (!data) return null
      const row = data as unknown as DetailRow
      const preSlugs = [...new Set(row.order_items.filter((i) => i.preorder).map((i) => i.book_slug))]
      return toOrderDetail(row, await expectedReleaseFor(preSlugs))
    },
    async recordCapture(c) {
      const { data, error } = await client.rpc('record_capture', {
        p_order_id: c.orderId,
        p_capture_id: c.captureId,
        p_status: c.status,
        p_amount_cents: c.amountCents,
        p_currency: c.currency,
        p_fee_cents: c.feeCents,
        p_owner_email: c.ownerEmail,
      })
      if (error) fail('record_capture', error)
      return data as CaptureResult
    },
    async markOrderFailed(id, reason) {
      const { data, error } = await client
        .from('orders')
        .update({ payment_status: 'failed', failure_reason: reason.slice(0, 200) })
        .eq('id', id)
        .eq('payment_status', 'pending')
        .select('id')
      if (error) fail('orders', error)
      return (data ?? []).length > 0
    },
    async markOrderForReview(id, reason, ownerEmail) {
      const { data, error } = await client
        .from('orders')
        .update({ payment_status: 'needs_review', failure_reason: reason.slice(0, 200) })
        .eq('id', id)
        .eq('payment_status', 'pending')
        .select('id')
      if (error) fail('orders', error)
      const changed = (data ?? []).length > 0
      if (changed && ownerEmail) {
        // The same key as record_capture's, so the owner hears about an order once whichever way it got here
        const { error: queueError } = await client
          .from('email_outbox')
          .upsert(
            { idempotency_key: `order-${id}-payment-review`, template: 'owner_payment_review', recipient: ownerEmail, order_id: id },
            { onConflict: 'idempotency_key', ignoreDuplicates: true },
          )
        if (queueError) fail('email_outbox', queueError)
      }
      return changed
    },
    async listPendingOrders(before, limit) {
      const { data, error } = await client
        .from('orders')
        .select(ORDER_COLUMNS)
        .eq('payment_status', 'pending')
        .lt('created_at', before.toISOString())
        .order('created_at')
        .limit(limit)
      if (error) fail('orders', error)
      return (data as OrderRow[]).map(toOrderRecord)
    },
    async saveWebhookEvent(e) {
      const { error } = await client
        .from('webhook_events')
        .upsert({ id: e.id, type: e.type, resource_id: e.resourceId, payload: e.payload }, { onConflict: 'id', ignoreDuplicates: true })
      if (error) fail('webhook_events', error)
      const { data, error: readError } = await client.from('webhook_events').select('processed_at,attempts').eq('id', e.id).single()
      if (readError) fail('webhook_events', readError)
      return { processed: data!.processed_at !== null, attempts: data!.attempts }
    },
    async markWebhookEvent(id, attempts, err) {
      const update = err === null
        ? { processed_at: new Date().toISOString(), attempts, last_error: null }
        : { attempts, last_error: err.slice(0, 500) }
      const { error } = await client.from('webhook_events').update(update).eq('id', id)
      if (error) fail('webhook_events', error)
    },
    async pendingEmails(maxAttempts, limit, forId) {
      let query = client
        .from('email_outbox')
        .select('id,idempotency_key,template,recipient,order_id,inquiry_id,shipment_id,refund_id,attempts')
        .eq('status', 'pending')
        .lt('attempts', maxAttempts)
      if (forId?.orderId) query = query.eq('order_id', forId.orderId)
      if (forId?.inquiryId) query = query.eq('inquiry_id', forId.inquiryId)
      const { data, error } = await query.order('created_at').limit(limit)
      if (error) fail('email_outbox', error)
      return (data ?? []).map((m) => ({
        id: m.id,
        idempotencyKey: m.idempotency_key,
        template: m.template,
        recipient: m.recipient,
        orderId: m.order_id,
        inquiryId: m.inquiry_id,
        shipmentId: m.shipment_id,
        refundId: m.refund_id,
        attempts: m.attempts,
      }))
    },
    async recordEmail(id, attempts, result) {
      const update = result.ok
        ? { status: 'sent', attempts, resend_id: result.resendId, sent_at: new Date().toISOString(), last_error: null }
        : { status: result.final ? 'failed' : 'pending', attempts, last_error: result.error.slice(0, 500) }
      const { error } = await client.from('email_outbox').update(update).eq('id', id)
      if (error) fail('email_outbox', error)
    },
    async saveInquiry(row, ownerEmail) {
      // The message and its notification in one transaction, so neither is saved without the other
      const { data, error } = await client.rpc('save_inquiry', { p_inquiry: row, p_owner_email: ownerEmail })
      if (error) fail('save_inquiry', error)
      return { ...row, id: data as string, createdAt: new Date().toISOString() }
    },
    async getInquiry(id) {
      const { data, error } = await client.from('inquiries').select('id,type,name,email,organization,message,page,test,created_at').eq('id', id).maybeSingle()
      if (error) fail('inquiries', error)
      if (!data) return null
      const { created_at, ...rest } = data
      return { ...rest, createdAt: created_at } as SavedInquiry
    },
    async recordRefund(captureId, refundId, amountCents, status) {
      const { data, error } = await client.rpc('record_refund', { p_capture_id: captureId, p_refund_id: refundId, p_amount_cents: amountCents, p_status: status })
      if (error) fail('record_refund', error)
      const r = data as Record<string, any>
      return { status: r.status, orderId: r.order_id, paymentStatus: r.payment_status }
    },
    async unprocessedWebhookEvents(before, maxAttempts, limit) {
      const { data, error } = await client
        .from('webhook_events')
        .select('id,payload,attempts')
        .is('processed_at', null)
        .lt('received_at', before.toISOString())
        .lt('attempts', maxAttempts)
        .order('received_at')
        .limit(limit)
      if (error) fail('webhook_events', error)
      return data ?? []
    },
    admin: createSupabaseAdmin(client),
  }
}

export interface MemorySignup extends SignupRow {
  id: string
  syncedAt: string | null
  attempts: number
  error: string | null
}

/** What the memory store keeps for an order: the detail plus what PayPal and the database would hold */
export interface MemoryOrder {
  detail: OrderDetail
  tokenHash: string
  paypalOrderId: string | null
  failureReason: string | null
  visitId: string | null
  source: string | null
  /** In the order of detail.items; `shipmentId` is one of detail.shipments' IDs */
  items: { id: string; editionId: string; dedication: string; preorder: boolean; format: string; shipmentId: string | null }[]
}

export interface MemoryState {
  events: EventRow[]
  signups: MemorySignup[]
  orders: MemoryOrder[]
  payments: { orderId: string; captureId: string; status: string; amountCents: number; feeCents: number | null; refundedCents: number; createdAt: string }[]
  refunds: { id: string; captureId: string; orderId: string; amountCents: number; status: string; createdAt: string }[]
  webhookEvents: { id: string; type: string; processed: boolean; attempts: number; payload: unknown; receivedAt: string }[]
  outbox: (OutboxEmail & { status: 'pending' | 'sent' | 'failed'; createdAt: string; sentAt: string | null })[]
  inquiries: SavedInquiry[]
  audit: MemoryAuditEntry[]
  /** Today's prices; the back office changes them */
  pricing: PricingData
  /** The catalog the pages show; price changes are copied into it */
  books: CatalogBook[]
}

/** Pricing data from the catalog snapshot: the print editions, today's shipping rule and limits, no tax */
export function snapshotPricing(books: CatalogBook[]): PricingData {
  return {
    editions: books
      .filter((b) => b.print)
      .map((b) => ({
        id: b.print!.id,
        bookSlug: b.slug,
        bookTitle: b.title,
        format: b.print!.format,
        availability: b.print!.availability,
        priceCents: b.print!.priceCents,
        preorderPriceCents: b.print!.preorderPriceCents,
        expectedRelease: b.expectedRelease,
      })),
    shipping: { baseCents: 300, perBookCents: 100 },
    settings: { maxCopiesPerOrder: 10, maxDedicationLength: 150, noTaxConfirmed: false },
    taxRates: [] as TaxRate[],
  }
}

export function createMemoryStore(books: CatalogBook[] = snapshot.books as CatalogBook[]): Store & MemoryState & { number: number } {
  const state: MemoryState & { number: number } = {
    events: [],
    signups: [],
    orders: [],
    payments: [],
    refunds: [],
    webhookEvents: [],
    outbox: [],
    inquiries: [],
    audit: [],
    pricing: snapshotPricing(books),
    books: structuredClone(books),
    number: 1000,
  }
  const byToken = (hash: string) => state.orders.find((o) => o.tokenHash === hash)
  const byId = (id: string) => state.orders.find((o) => o.detail.id === id)
  const record = (o: MemoryOrder): OrderRecord => ({
    id: o.detail.id,
    number: Number(o.detail.label.slice(3)),
    paymentStatus: o.detail.paymentStatus,
    totalCents: o.detail.totalCents,
    paypalOrderId: o.paypalOrderId,
    createdAt: o.detail.createdAt,
    test: o.detail.test,
  })
  const queue = (key: string, template: OutboxEmail['template'], recipient: string, ids: { orderId?: string; inquiryId?: string; shipmentId?: string; refundId?: string }) => {
    if (state.outbox.some((m) => m.idempotencyKey === key)) return
    state.outbox.push({
      id: crypto.randomUUID(),
      idempotencyKey: key,
      template,
      recipient,
      orderId: ids.orderId ?? null,
      inquiryId: ids.inquiryId ?? null,
      shipmentId: ids.shipmentId ?? null,
      refundId: ids.refundId ?? null,
      attempts: 0,
      status: 'pending',
      createdAt: new Date().toISOString(),
      sentAt: null,
    })
  }
  const log = (entry: Omit<MemoryAuditEntry, 'at'>) => state.audit.push({ ...entry, at: new Date().toISOString() })

  return Object.assign(state, {
    kind: 'memory' as const,
    async saveSignup(row: SignupRow) {
      let saved = state.signups.find((x) => x.email === row.email && x.interest === row.interest)
      if (saved) Object.assign(saved, row)
      else state.signups.push((saved = { ...row, id: crypto.randomUUID(), syncedAt: null, attempts: 0, error: null }))
      return { id: saved.id, synced: saved.syncedAt !== null, attempts: saved.attempts }
    },
    async recordSignupSync(id: string, attempts: number, error: string | null) {
      const saved = state.signups.find((x) => x.id === id)
      if (!saved) return
      saved.attempts = attempts
      saved.error = error
      if (error === null) saved.syncedAt = new Date().toISOString()
    },
    async unsyncedSignups(maxAttempts: number, limit: number) {
      return state.signups
        .filter((s) => !s.syncedAt && s.attempts < maxAttempts)
        .slice(0, limit)
        .map((s) => ({ id: s.id, email: s.email, interest: s.interest, attempts: s.attempts }))
    },
    async loadCatalog() {
      return structuredClone(state.books)
    },
    async insertEvents(rows: EventRow[]) {
      const seen = new Set(state.events.map((e) => e.id))
      const fresh = rows.filter((r) => !seen.has(r.id) && seen.add(r.id))
      state.events.push(...fresh)
      return fresh.length
    },

    async loadPricing() {
      return structuredClone(state.pricing)
    },
    async createPendingOrder(o: PendingOrderInput): Promise<PendingOrderResult> {
      const existing = byId(o.id)
      if (existing) {
        const d = existing.detail
        return { status: 'existing', id: d.id, number: Number(d.label.slice(3)), booksCents: d.booksCents, shippingCents: d.shippingCents, taxCents: d.taxCents, totalCents: d.totalCents, paypalOrderId: existing.paypalOrderId, paymentStatus: d.paymentStatus, sameBuyer: d.email === o.email.trim().toLowerCase() }
      }
      const pricing = state.pricing
      if (!o.items.length) return { status: 'empty' }
      if (o.items.length > pricing.settings.maxCopiesPerOrder) return { status: 'over_limit' }
      // One line per copy, the way the database receives them
      const quote = priceCart(o.items.map((i) => ({ editionId: i.editionId, dedications: [i.dedication] })), pricing, o.ship.state)
      if (quote.lines.some((l) => l.problem === 'unavailable')) return { status: 'unavailable' }
      if (quote.lines.some((l) => l.problem === 'dedication_too_long')) return { status: 'dedication_too_long' }
      const totals = { booksCents: quote.booksCents, shippingCents: quote.shippingCents, taxCents: quote.taxCents ?? 0, totalCents: quote.totalCents }
      if (o.expectedTotalCents !== null && o.expectedTotalCents !== quote.totalCents) return { status: 'repriced', ...totals }
      const number = ++state.number
      const lines = quote.lines
      state.orders.push({
        tokenHash: o.tokenHash,
        paypalOrderId: null,
        failureReason: null,
        visitId: o.visitId,
        source: o.source,
        items: lines.map((l, i) => ({ id: crypto.randomUUID(), editionId: l.editionId, dedication: o.items[i]!.dedication, preorder: l.preorder, format: l.format, shipmentId: null })),
        detail: {
          id: o.id,
          label: orderLabel(number),
          paymentStatus: 'pending',
          email: o.email,
          name: o.name,
          phone: o.phone,
          marketingOptIn: o.marketingOptIn,
          test: o.test,
          ship: { ...o.ship, state: o.ship.state.toUpperCase() },
          items: lines.map((l) => ({ title: l.bookTitle, bookSlug: l.bookSlug, format: l.format, preorder: l.preorder, priceCents: l.unitPriceCents, dedication: l.dedications[0] ?? '' })),
          shipments: [],
          refunds: [],
          ...totals,
          createdAt: new Date().toISOString(),
          paidAt: null,
          expectedRelease: lines.filter((l) => l.preorder).map((l) => l.expectedRelease).filter(Boolean).sort().at(-1) ?? null,
        },
      })
      return { status: 'created', id: o.id, number, ...totals, paypalOrderId: null, paymentStatus: 'pending' }
    },
    async setPayPalOrderId(orderId: string, paypalOrderId: string) {
      const o = byId(orderId)
      if (o) o.paypalOrderId = paypalOrderId
    },
    async getOrder(id: string) {
      const o = byId(id)
      return o ? record(o) : null
    },
    async getOrderDetail(by: { id: string } | { tokenHash: string }) {
      const o = 'id' in by ? byId(by.id) : byToken(by.tokenHash)
      return o ? structuredClone(o.detail) : null
    },
    async recordCapture(c: CaptureInput): Promise<CaptureResult> {
      const o = byId(c.orderId)
      if (!o) return { status: 'not_found', changed: false }
      const number = Number(o.detail.label.slice(3))
      const payment = state.payments.find((p) => p.captureId === c.captureId)
      if (payment) payment.status = c.status
      else state.payments.push({ orderId: c.orderId, captureId: c.captureId, status: c.status, amountCents: c.amountCents, feeCents: c.feeCents, refundedCents: 0, createdAt: new Date().toISOString() })
      if (c.status !== 'COMPLETED') return { status: 'not_completed', changed: false, number }
      if (c.amountCents !== o.detail.totalCents || c.currency !== 'USD') {
        if (o.detail.paymentStatus === 'pending' || o.detail.paymentStatus === 'failed') {
          o.detail.paymentStatus = 'needs_review'
          if (c.ownerEmail) queue(`order-${c.orderId}-payment-review`, 'owner_payment_review', c.ownerEmail, { orderId: c.orderId })
        }
        return { status: 'mismatch', changed: false, number }
      }
      if (o.detail.paymentStatus !== 'pending' && o.detail.paymentStatus !== 'failed') return { status: 'already_paid', changed: false, number }
      o.detail.paymentStatus = 'paid'
      o.detail.paidAt = new Date().toISOString()
      // As record_capture does: what can ship now in one shipment, pre-orders in another
      for (const [preorder, status] of [[false, 'to_sign'], [true, 'waiting_for_release']] as const) {
        const copies = o.items.filter((i) => i.format !== 'ebook' && i.preorder === preorder)
        if (!copies.length) continue
        const id = crypto.randomUUID()
        for (const copy of copies) copy.shipmentId = id
        o.detail.shipments.push({ id, status, carrier: null, tracking: null, shippedAt: null, titles: copies.map((c) => o.detail.items[o.items.indexOf(c)]!.title) })
      }
      queue(`order-${c.orderId}-confirmation`, 'order_confirmation', o.detail.email, { orderId: c.orderId })
      if (c.ownerEmail) queue(`order-${c.orderId}-owner-alert`, 'owner_order_alert', c.ownerEmail, { orderId: c.orderId })
      return { status: 'paid', changed: true, number }
    },
    async markOrderFailed(id: string, reason: string) {
      const o = byId(id)
      if (!o || o.detail.paymentStatus !== 'pending') return false
      o.detail.paymentStatus = 'failed'
      o.failureReason = reason
      return true
    },
    async markOrderForReview(id: string, reason: string, ownerEmail: string | null) {
      const o = byId(id)
      if (!o || o.detail.paymentStatus !== 'pending') return false
      o.detail.paymentStatus = 'needs_review'
      o.failureReason = reason
      if (ownerEmail) queue(`order-${id}-payment-review`, 'owner_payment_review', ownerEmail, { orderId: id })
      return true
    },
    async listPendingOrders(before: Date, limit: number) {
      return state.orders
        .filter((o) => o.detail.paymentStatus === 'pending' && new Date(o.detail.createdAt) < before)
        .slice(0, limit)
        .map(record)
    },
    async saveWebhookEvent(e: { id: string; type: string; payload: unknown }) {
      let saved = state.webhookEvents.find((w) => w.id === e.id)
      if (!saved) state.webhookEvents.push((saved = { id: e.id, type: e.type, processed: false, attempts: 0, payload: e.payload, receivedAt: new Date().toISOString() }))
      return { processed: saved.processed, attempts: saved.attempts }
    },
    async markWebhookEvent(id: string, attempts: number, error: string | null) {
      const saved = state.webhookEvents.find((w) => w.id === id)
      if (!saved) return
      saved.attempts = attempts
      if (error === null) saved.processed = true
    },
    async pendingEmails(maxAttempts: number, limit: number, forId?: { orderId?: string; inquiryId?: string }) {
      return state.outbox
        .filter((m) => m.status === 'pending' && m.attempts < maxAttempts)
        .filter((m) => (!forId?.orderId || m.orderId === forId.orderId) && (!forId?.inquiryId || m.inquiryId === forId.inquiryId))
        .slice(0, limit)
        .map(({ status: _status, createdAt: _c, sentAt: _s, ...m }) => m)
    },
    async recordEmail(id: string, attempts: number, result: { ok: true; resendId: string | null } | { ok: false; error: string; final: boolean }) {
      const m = state.outbox.find((x) => x.id === id)
      if (!m) return
      m.attempts = attempts
      m.status = result.ok ? 'sent' : result.final ? 'failed' : 'pending'
      if (result.ok) m.sentAt = new Date().toISOString()
    },
    async saveInquiry(row: InquiryRow, ownerEmail: string | null) {
      const saved: SavedInquiry = { ...row, id: crypto.randomUUID(), createdAt: new Date().toISOString() }
      state.inquiries.push(saved)
      if (ownerEmail) queue(`inquiry-${saved.id}-notification`, 'inquiry_notification', ownerEmail, { inquiryId: saved.id })
      return saved
    },
    async getInquiry(id: string) {
      return state.inquiries.find((i) => i.id === id) ?? null
    },
    async recordRefund(captureId: string, refundId: string, amountCents: number, status: string): Promise<RefundResult> {
      const payment = state.payments.find((p) => p.captureId === captureId)
      if (!payment) return { status: 'unknown_capture' }
      const o = byId(payment.orderId)!
      const existing = state.refunds.find((r) => r.id === refundId)
      if (existing?.status === 'COMPLETED') return { status: 'already', orderId: o.detail.id, paymentStatus: o.detail.paymentStatus }
      if (existing) Object.assign(existing, { status, amountCents })
      else state.refunds.push({ id: refundId, captureId, orderId: o.detail.id, amountCents, status, createdAt: new Date().toISOString() })
      if (status !== 'COMPLETED') return { status: 'not_completed', orderId: o.detail.id, paymentStatus: o.detail.paymentStatus }

      const done = state.refunds.filter((r) => r.status === 'COMPLETED')
      payment.refundedCents = done.filter((r) => r.captureId === captureId).reduce((n, r) => n + r.amountCents, 0)
      const refunded = done.filter((r) => r.orderId === o.detail.id).reduce((n, r) => n + r.amountCents, 0)
      const paid = state.payments.filter((p) => p.orderId === o.detail.id && p.status === 'COMPLETED').reduce((n, p) => n + p.amountCents, 0)
      if (['paid', 'partly_refunded', 'refunded'].includes(o.detail.paymentStatus)) {
        o.detail.paymentStatus = refunded >= Math.max(paid, o.detail.totalCents) ? 'refunded' : 'partly_refunded'
      }
      o.detail.refunds.push({ id: refundId, amountCents, createdAt: new Date().toISOString() })
      log({ orderId: o.detail.id, staffId: null, actor: 'PayPal', action: 'refunded', subject: refundId, details: { amount_cents: amountCents, capture: captureId, refunded_cents: refunded } })
      if (o.detail.paymentStatus === 'refunded') {
        for (const s of o.detail.shipments.filter((x) => x.status !== 'shipped' && x.status !== 'cancelled')) {
          log({ orderId: o.detail.id, staffId: null, actor: 'PayPal', action: 'shipment_status', subject: s.id, details: { from: s.status, to: 'cancelled' } })
          s.status = 'cancelled'
        }
      }
      queue(`refund-${refundId}`, 'order_refunded', o.detail.email, { orderId: o.detail.id, refundId })
      return { status: 'recorded', orderId: o.detail.id, paymentStatus: o.detail.paymentStatus }
    },
    async unprocessedWebhookEvents(before: Date, maxAttempts: number, limit: number) {
      return state.webhookEvents
        .filter((w) => !w.processed && w.attempts < maxAttempts && new Date(w.receivedAt) < before)
        .slice(0, limit)
        .map((w) => ({ id: w.id, payload: w.payload, attempts: w.attempts }))
    },
    admin: createMemoryAdmin(state, { log, queue, staff: FAKE_STAFF }),
  })
}

/**
 * Choose the store from configuration. With no database configured, a developer's machine uses the memory store,
 * and anywhere else that is an error: the catalog then falls back to its snapshot and events are refused.
 */
export function selectStore(config: StoreConfig, env: { dev: boolean; onNetlify: boolean }): Store {
  const wanted = config.dataStore || (config.supabaseUrl ? 'supabase' : env.dev ? 'memory' : 'supabase')
  if (wanted === 'memory') {
    if (env.onNetlify) throw new StoreConfigError('The memory store is for local use only')
    return createMemoryStore()
  }
  if (wanted !== 'supabase') throw new StoreConfigError(`Unknown data store "${wanted}"`)
  if (!config.supabaseUrl || !config.supabaseSecretKey) throw new StoreConfigError('Supabase address or secret key missing')
  return createSupabaseStore(config.supabaseUrl, config.supabaseSecretKey)
}
