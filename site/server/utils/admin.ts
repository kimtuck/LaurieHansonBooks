import type { SupabaseClient } from '@supabase/supabase-js'
import type {
  AdminCounts,
  AdminOrder,
  AuditEntry,
  OrderListRow,
  OrderTab,
  PackingSlip,
  PriceSheet,
  PriceSheetEdition,
  ShipAddress,
  SigningCopy,
  StaffInfo,
} from '#shared/admin'
import type { FulfilmentStatus, PaymentStatus } from '#shared/order'
import { buildReport, reportFromDatabase, type Report } from '#shared/reports'
import { orderLabel, type OutboxEmail } from './orders'
import type { MemoryOrder, MemoryState } from './store'

/**
 * The back office's reads and changes (PRD BO-04 to BO-17, BO-31, BO-33, RPT-04, RPT-08; TECHNICAL_DESIGN §12).
 * On Supabase each change and its audit line are one database function (migration 20261223000100); the memory store
 * below does the same for the browser tests and a developer's machine.
 */

/** Who made a change: written to the audit log */
export interface Actor {
  id: string
  name: string
}

export interface StaffMember extends StaffInfo {
  userId: string
}

export interface OrderListQuery {
  tab: OrderTab
  q?: string
  book?: string
  /** ISO instants */
  from?: string
  to?: string
  dedication?: boolean
  limit?: number
  offset?: number
}

export interface EditionValues {
  priceCents: number | null
  preorderPriceCents: number | null
  listPriceCents: number | null
  availability: PriceSheetEdition['availability']
}

export interface AdminStore {
  /** The staff member with this sign-in, or null for anyone else (TECHNICAL_DESIGN §6) */
  getStaff(userId: string): Promise<StaffMember | null>
  listOrders(query: OrderListQuery): Promise<{ total: number; orders: OrderListRow[] }>
  getOrder(id: string): Promise<AdminOrder | null>
  counts(): Promise<AdminCounts>
  /** Returns how many moved; moves that aren't allowed are skipped */
  setShipmentStatus(ids: string[], status: FulfilmentStatus, actor: Actor): Promise<number>
  /** Marks shipments shipped and queues their emails; returns those shipped and their orders */
  markShipped(shipments: { id: string; tracking: string }[], carrier: string, actor: Actor): Promise<{ shipped: string[]; orders: string[] }>
  /** False once everything has shipped */
  updateAddress(orderId: string, ship: ShipAddress, actor: Actor): Promise<boolean>
  /** False once its shipment has shipped */
  updateDedication(itemId: string, dedication: string, actor: Actor): Promise<boolean>
  addNote(orderId: string, text: string, actor: Actor): Promise<void>
  setOrderTest(orderId: string, test: boolean, actor: Actor): Promise<boolean>
  /** Copies waiting to be signed, by book, oldest order first (BO-12) */
  signingSheet(): Promise<SigningCopy[]>
  packingSlips(shipmentIds: string[]): Promise<PackingSlip[]>
  /** Every parcel signed and waiting to be mailed, oldest paid order first: what "print all ready to mail" prints */
  readyShipmentIds(): Promise<string[]>
  priceSheet(): Promise<PriceSheet>
  /** Null for an unknown edition. `released`: shipments that were waiting only for this book */
  updateEdition(id: string, values: EditionValues, actor: Actor): Promise<{ bookSlug: string; released: number } | null>
  updateShipping(baseCents: number, perBookCents: number, actor: Actor): Promise<void>
  report(from: Date, to: Date, includeTest: boolean, now?: Date): Promise<Report>
}

const fail = (what: string, error: { message: string }): never => {
  throw new Error(`${what}: ${error.message}`)
}
const staffJson = (a: Actor) => ({ id: a.id, name: a.name })

export function createSupabaseAdmin(client: SupabaseClient): AdminStore {
  const rpc = async <T>(fn: string, args: Record<string, unknown>): Promise<T> => {
    const { data, error } = await client.rpc(fn, args)
    if (error) fail(fn, error)
    return data as T
  }

  return {
    async getStaff(userId) {
      const { data, error } = await client.from('staff').select('name,role').eq('user_id', userId).maybeSingle()
      if (error) fail('staff', error)
      return data ? { userId, name: data.name, role: data.role } : null
    },
    async listOrders(q) {
      const r = await rpc<{ total: number; orders: Record<string, any>[] }>('admin_list_orders', {
        p: { tab: q.tab, q: q.q ?? null, book: q.book ?? null, from: q.from ?? null, to: q.to ?? null, dedication: q.dedication ?? false, limit: q.limit ?? 50, offset: q.offset ?? 0 },
      })
      return {
        total: Number(r.total),
        orders: r.orders.map((o) => ({
          id: o.id,
          label: orderLabel(o.number),
          name: o.name,
          email: o.email,
          shipName: o.ship_name,
          shipState: o.ship_state,
          paymentStatus: o.payment_status,
          totalCents: o.total_cents,
          test: o.test,
          createdAt: o.created_at,
          paidAt: o.paid_at,
          copies: Number(o.copies),
          dedications: Number(o.dedications),
          titles: o.titles,
          shipments: o.shipments,
        })),
      }
    },
    async getOrder(id) {
      const { data, error } = await client
        .from('orders')
        .select(
          'id,number,payment_status,failure_reason,email,name,phone,marketing_opt_in,test,ship_name,ship_line1,ship_line2,ship_city,ship_state,ship_postal,' +
            'books_cents,shipping_cents,tax_cents,total_cents,created_at,paid_at,paypal_order_id,source,medium,campaign,' +
            'order_items(id,position,title,book_slug,format,preorder,price_cents,dedication,shipment_id),' +
            'shipments(id,status,carrier,tracking,shipped_at,created_at),' +
            'payments(capture_id,status,amount_cents,fee_cents,refunded_cents,created_at),' +
            'refunds(id,amount_cents,status,created_at),' +
            'email_outbox(template,recipient,status,attempts,last_error,sent_at,created_at),' +
            'audit_log(at,actor,action,subject,details)',
        )
        .eq('id', id)
        .maybeSingle()
      if (error) fail('orders', error)
      if (!data) return null
      const o = data as Record<string, any>
      const by = (k: string) => (a: Record<string, any>, b: Record<string, any>) => String(a[k]).localeCompare(String(b[k]))
      return {
        id: o.id,
        label: orderLabel(o.number),
        paymentStatus: o.payment_status,
        failureReason: o.failure_reason,
        email: o.email,
        name: o.name,
        phone: o.phone,
        marketingOptIn: o.marketing_opt_in,
        test: o.test,
        ship: { name: o.ship_name, line1: o.ship_line1, line2: o.ship_line2, city: o.ship_city, state: o.ship_state, postal: o.ship_postal },
        booksCents: o.books_cents,
        shippingCents: o.shipping_cents,
        taxCents: o.tax_cents,
        totalCents: o.total_cents,
        createdAt: o.created_at,
        paidAt: o.paid_at,
        paypalOrderId: o.paypal_order_id,
        source: o.source,
        medium: o.medium,
        campaign: o.campaign,
        items: [...o.order_items].sort((a, b) => a.position - b.position).map((i) => ({
          id: i.id, position: i.position, title: i.title, bookSlug: i.book_slug, format: i.format, preorder: i.preorder,
          priceCents: i.price_cents, dedication: i.dedication, shipmentId: i.shipment_id,
        })),
        shipments: [...o.shipments].sort(by('created_at')).map((s) => ({
          id: s.id, status: s.status, carrier: s.carrier, tracking: s.tracking, shippedAt: s.shipped_at, createdAt: s.created_at,
        })),
        payments: [...o.payments].sort(by('created_at')).map((p) => ({
          captureId: p.capture_id, status: p.status, amountCents: p.amount_cents, feeCents: p.fee_cents, refundedCents: p.refunded_cents, createdAt: p.created_at,
        })),
        refunds: [...o.refunds].sort(by('created_at')).map((r) => ({ id: r.id, amountCents: r.amount_cents, status: r.status, createdAt: r.created_at })),
        emails: [...o.email_outbox].sort(by('created_at')).map((m) => ({
          template: m.template, recipient: m.recipient, status: m.status, attempts: m.attempts, lastError: m.last_error, sentAt: m.sent_at, createdAt: m.created_at,
        })),
        log: [...o.audit_log].sort(by('at')).map((e) => ({ at: e.at, actor: e.actor, action: e.action, subject: e.subject, details: e.details })),
      }
    },
    async counts() {
      const r = await rpc<Record<string, number>>('admin_counts', {})
      return {
        toSign: Number(r.to_sign),
        ready: Number(r.ready),
        waiting: Number(r.waiting),
        attention: Number(r.attention),
        unpaidToday: Number(r.unpaid_today),
        messagesWeek: Number(r.messages_week),
      }
    },
    async setShipmentStatus(ids, status, actor) {
      return Number(await rpc('admin_set_shipment_status', { p_ids: ids, p_status: status, p_staff: staffJson(actor) }))
    },
    async markShipped(shipments, carrier, actor) {
      return rpc('admin_mark_shipped', { p_shipments: shipments, p_carrier: carrier, p_staff: staffJson(actor) })
    },
    async updateAddress(orderId, ship, actor) {
      return rpc('admin_update_address', { p_order: orderId, p_ship: ship, p_staff: staffJson(actor) })
    },
    async updateDedication(itemId, dedication, actor) {
      return rpc('admin_update_dedication', { p_item: itemId, p_dedication: dedication, p_staff: staffJson(actor) })
    },
    async addNote(orderId, text, actor) {
      const { error } = await client.from('audit_log').insert({ staff_id: actor.id, actor: actor.name, action: 'note', order_id: orderId, details: { text } })
      if (error) fail('audit_log', error)
    },
    async setOrderTest(orderId, test, actor) {
      return rpc('admin_set_order_test', { p_order: orderId, p_test: test, p_staff: staffJson(actor) })
    },
    async signingSheet() {
      const { data, error } = await client
        .from('order_items')
        .select('id,order_id,position,title,book_slug,dedication,shipment_id,shipments!inner(status),orders!inner(number,ship_name,paid_at)')
        .eq('shipments.status', 'to_sign')
      if (error) fail('order_items', error)
      return sortSigning(
        (data as Record<string, any>[]).map((i) => ({
          itemId: i.id,
          orderId: i.order_id,
          label: orderLabel(i.orders.number),
          shipmentId: i.shipment_id,
          title: i.title,
          bookSlug: i.book_slug,
          position: i.position,
          dedication: i.dedication,
          shipName: i.orders.ship_name,
          paidAt: i.orders.paid_at,
        })),
      )
    },
    async packingSlips(ids) {
      if (!ids.length) return []
      const { data, error } = await client
        .from('shipments')
        .select('id,order_id,status,orders!inner(number,name,ship_name,ship_line1,ship_line2,ship_city,ship_state,ship_postal,paid_at),order_items(title,dedication,position)')
        .in('id', ids)
      if (error) fail('shipments', error)
      const slips = (data as Record<string, any>[]).map((s) => ({
        shipmentId: s.id,
        orderId: s.order_id,
        label: orderLabel(s.orders.number),
        status: s.status,
        name: s.orders.name,
        ship: { name: s.orders.ship_name, line1: s.orders.ship_line1, line2: s.orders.ship_line2, city: s.orders.ship_city, state: s.orders.ship_state, postal: s.orders.ship_postal },
        items: [...s.order_items].sort((a, b) => a.position - b.position).map((i) => ({ title: i.title, dedication: i.dedication })),
        paidAt: s.orders.paid_at,
      }))
      return ids.map((id) => slips.find((s) => s.shipmentId === id)).filter((s): s is PackingSlip => !!s)
    },
    async readyShipmentIds() {
      const { data, error } = await client
        .from('shipments')
        .select('id,orders!inner(paid_at,created_at,payment_status)')
        .eq('status', 'ready')
        .in('orders.payment_status', PAID)
        .limit(1000)
      if (error) fail('shipments', error)
      return (data as Record<string, any>[])
        .map((s) => ({ id: s.id as string, at: (s.orders.paid_at ?? s.orders.created_at) as string }))
        .sort((a, b) => a.at.localeCompare(b.at))
        .map((s) => s.id)
    },
    async priceSheet() {
      const [editions, shipping] = await Promise.all([
        client.from('editions').select('id,format,availability,price_cents,preorder_price_cents,list_price_cents,books(slug,title,sort_order)'),
        client.from('shipping_rule').select('base_cents,per_book_cents').single(),
      ])
      if (editions.error) fail('editions', editions.error)
      if (shipping.error) fail('shipping_rule', shipping.error)
      const rows = editions.data as unknown as (Record<string, any> & { books: { slug: string; title: string; sort_order: number } })[]
      return {
        editions: rows
          .sort((a, b) => a.books.sort_order - b.books.sort_order || String(a.format).localeCompare(String(b.format)))
          .map((e) => ({
            id: e.id, bookSlug: e.books.slug, bookTitle: e.books.title, format: e.format, availability: e.availability,
            priceCents: e.price_cents, preorderPriceCents: e.preorder_price_cents, listPriceCents: e.list_price_cents,
          })),
        shipping: { baseCents: shipping.data!.base_cents, perBookCents: shipping.data!.per_book_cents },
      }
    },
    async updateEdition(id, values, actor) {
      const r = await rpc<{ book_slug: string; released: number } | null>('admin_update_edition', {
        p_edition: id,
        p: { price_cents: values.priceCents, preorder_price_cents: values.preorderPriceCents, list_price_cents: values.listPriceCents, availability: values.availability },
        p_staff: staffJson(actor),
      })
      return r ? { bookSlug: r.book_slug, released: Number(r.released) } : null
    },
    async updateShipping(baseCents, perBookCents, actor) {
      await rpc('admin_update_shipping', { p_base_cents: baseCents, p_per_book_cents: perBookCents, p_staff: staffJson(actor) })
    },
    async report(from, to, includeTest, now = new Date()) {
      return reportFromDatabase(
        await rpc('admin_report', { p_from: from.toISOString(), p_to: to.toISOString(), p_include_test: includeTest, p_now: now.toISOString() }),
      )
    },
  }
}

const sortSigning = (copies: SigningCopy[]) =>
  copies.sort((a, b) => a.title.localeCompare(b.title) || String(a.paidAt).localeCompare(String(b.paidAt)) || a.label.localeCompare(b.label) || a.position - b.position)

// ---------------------------------------------------------------------------------------------------------------
// The memory store's back office, for the browser tests and a developer's machine

/**
 * Sign-ins for the memory store's stand-in for Supabase Auth (staff-auth.ts), which is refused on Netlify.
 * Laurie has an authenticator set up; the helper hasn't, so is asked to set one up; the stranger isn't staff.
 */
export const FAKE_STAFF = [
  { userId: 'f0000000-0000-4000-8000-000000000001', email: 'laurie@example.test', password: 'signed-copies-1', name: 'Laurie', role: 'owner' as const, enrolled: true },
  { userId: 'f0000000-0000-4000-8000-000000000002', email: 'helper@example.test', password: 'signed-copies-2', name: 'Helper', role: 'staff' as const, enrolled: false },
  { userId: 'f0000000-0000-4000-8000-000000000003', email: 'stranger@example.test', password: 'signed-copies-3', name: 'Stranger', role: null, enrolled: true },
]
/** The one code the stand-in accepts */
export const FAKE_CODE = '123456'

export interface MemoryAuditEntry extends AuditEntry {
  orderId: string | null
  staffId: string | null
}

type Queue = (key: string, template: OutboxEmail['template'], recipient: string, ids: { orderId?: string; shipmentId?: string }) => void

/** The moves admin_set_shipment_status allows */
const ALLOWED: Record<FulfilmentStatus, FulfilmentStatus[]> = {
  to_sign: ['ready', 'on_hold', 'cancelled'],
  ready: ['to_sign', 'on_hold', 'cancelled'],
  waiting_for_release: ['to_sign', 'on_hold', 'cancelled'],
  on_hold: ['to_sign', 'ready', 'waiting_for_release', 'cancelled'],
  cancelled: ['to_sign', 'on_hold'],
  shipped: [],
}
const PAID: PaymentStatus[] = ['paid', 'partly_refunded']

export function createMemoryAdmin(
  state: MemoryState,
  helpers: { log: (e: Omit<MemoryAuditEntry, 'at'>) => void; queue: Queue; staff: typeof FAKE_STAFF },
): AdminStore {
  const { log, queue } = helpers
  const orderOf = (id: string) => state.orders.find((o) => o.detail.id === id)
  const shipmentOf = (id: string) => {
    for (const o of state.orders) {
      const s = o.detail.shipments.find((x) => x.id === id)
      if (s) return { o, s }
    }
    return null
  }
  const number = (o: MemoryOrder) => Number(o.detail.label.slice(3))
  const statuses = (o: MemoryOrder) => o.detail.shipments.map((s) => s.status)
  const actorFields = (a: Actor) => ({ staffId: a.id, actor: a.name })

  const tabMatches = (o: MemoryOrder, tab: OrderTab) => {
    const has = (s: FulfilmentStatus) => statuses(o).includes(s)
    switch (tab) {
      case 'to_sign': return has('to_sign')
      case 'ready': return has('ready')
      case 'waiting': return has('waiting_for_release')
      case 'shipped': return has('shipped')
      case 'attention': return o.detail.paymentStatus === 'needs_review' || has('on_hold')
      case 'unpaid': return ['pending', 'failed'].includes(o.detail.paymentStatus)
      case 'refunded': return ['refunded', 'partly_refunded'].includes(o.detail.paymentStatus)
      default: return true
    }
  }
  const queryMatches = (o: MemoryOrder, q: string) => {
    const d = o.detail
    if (/^(lh-?)?\d{1,9}$/i.test(q) && number(o) === Number(q.replace(/\D/g, ''))) return true
    const needle = q.toLowerCase()
    return [d.name, d.email, d.ship.name].some((x) => x.toLowerCase().includes(needle))
  }

  return {
    async getStaff(userId) {
      const s = helpers.staff.find((x) => x.userId === userId && x.role)
      return s ? { userId, name: s.name, role: s.role! } : null
    },
    async listOrders(q) {
      const work = ['to_sign', 'ready', 'waiting'].includes(q.tab)
      const matched = state.orders
        .filter((o) => tabMatches(o, q.tab))
        .filter((o) => !q.q?.trim() || queryMatches(o, q.q.trim()))
        .filter((o) => !q.book || o.detail.items.some((i) => i.bookSlug === q.book))
        .filter((o) => !q.from || o.detail.createdAt >= q.from)
        .filter((o) => !q.to || o.detail.createdAt < q.to)
        .filter((o) => !q.dedication || o.detail.items.some((i) => i.dedication !== ''))
        .sort((a, b) =>
          work
            ? String(a.detail.paidAt ?? a.detail.createdAt).localeCompare(String(b.detail.paidAt ?? b.detail.createdAt))
            : b.detail.createdAt.localeCompare(a.detail.createdAt),
        )
      const offset = q.offset ?? 0
      return {
        total: matched.length,
        orders: matched.slice(offset, offset + (q.limit ?? 50)).map((o) => ({
          id: o.detail.id,
          label: o.detail.label,
          name: o.detail.name,
          email: o.detail.email,
          shipName: o.detail.ship.name,
          shipState: o.detail.ship.state,
          paymentStatus: o.detail.paymentStatus,
          totalCents: o.detail.totalCents,
          test: o.detail.test,
          createdAt: o.detail.createdAt,
          paidAt: o.detail.paidAt,
          copies: o.detail.items.length,
          dedications: o.detail.items.filter((i) => i.dedication !== '').length,
          titles: o.detail.items.map((i) => i.title),
          shipments: o.detail.shipments.map((s) => ({ id: s.id, status: s.status })),
        })),
      }
    },
    async getOrder(id) {
      const o = orderOf(id)
      if (!o) return null
      const d = o.detail
      return structuredClone({
        id: d.id,
        label: d.label,
        paymentStatus: d.paymentStatus,
        failureReason: o.failureReason,
        email: d.email,
        name: d.name,
        phone: d.phone,
        marketingOptIn: d.marketingOptIn,
        test: d.test,
        ship: d.ship,
        booksCents: d.booksCents,
        shippingCents: d.shippingCents,
        taxCents: d.taxCents,
        totalCents: d.totalCents,
        createdAt: d.createdAt,
        paidAt: d.paidAt,
        paypalOrderId: o.paypalOrderId,
        source: o.source,
        medium: null,
        campaign: null,
        items: d.items.map((item, i) => ({ ...item, id: o.items[i]!.id, position: i + 1, shipmentId: o.items[i]!.shipmentId })),
        shipments: d.shipments.map((s) => ({ id: s.id, status: s.status, carrier: s.carrier, tracking: s.tracking, shippedAt: s.shippedAt, createdAt: d.paidAt ?? d.createdAt })),
        payments: state.payments.filter((p) => p.orderId === id).map(({ orderId: _o, ...p }) => p),
        refunds: state.refunds.filter((r) => r.orderId === id).map((r) => ({ id: r.id, amountCents: r.amountCents, status: r.status, createdAt: r.createdAt })),
        emails: state.outbox.filter((m) => m.orderId === id).map((m) => ({
          template: m.template, recipient: m.recipient, status: m.status, attempts: m.attempts, lastError: null, sentAt: m.sentAt, createdAt: m.createdAt,
        })),
        log: state.audit.filter((e) => e.orderId === id).map(({ at, actor, action, subject, details }) => ({ at, actor, action, subject, details })),
      } satisfies AdminOrder)
    },
    async counts() {
      const copiesIn = (status: FulfilmentStatus) =>
        state.orders.reduce((n, o) => n + o.items.filter((i) => o.detail.shipments.find((s) => s.id === i.shipmentId)?.status === status).length, 0)
      const dayAgo = Date.now() - 24 * 3600_000
      return {
        toSign: copiesIn('to_sign'),
        ready: state.orders.reduce((n, o) => n + statuses(o).filter((s) => s === 'ready').length, 0),
        waiting: copiesIn('waiting_for_release'),
        attention: state.orders.filter((o) => tabMatches(o, 'attention')).length,
        unpaidToday: state.orders.filter((o) => tabMatches(o, 'unpaid') && new Date(o.detail.createdAt).getTime() > dayAgo).length,
        messagesWeek: state.inquiries.filter((i) => new Date(i.createdAt).getTime() > Date.now() - 7 * 24 * 3600_000).length,
      }
    },
    async setShipmentStatus(ids, status, actor) {
      let changed = 0
      for (const id of ids) {
        const found = shipmentOf(id)
        if (!found || !PAID.includes(found.o.detail.paymentStatus) || !ALLOWED[found.s.status].includes(status)) continue
        log({ orderId: found.o.detail.id, ...actorFields(actor), action: 'shipment_status', subject: id, details: { from: found.s.status, to: status } })
        found.s.status = status
        changed++
      }
      return changed
    },
    async markShipped(list, carrier, actor) {
      const shipped: string[] = []
      const orders: string[] = []
      for (const { id, tracking } of list) {
        const found = shipmentOf(id)
        if (!found || !PAID.includes(found.o.detail.paymentStatus) || !['to_sign', 'ready', 'on_hold'].includes(found.s.status)) continue
        const from = found.s.status
        Object.assign(found.s, { status: 'shipped', carrier: carrier.trim() || null, tracking: tracking.trim() || null, shippedAt: new Date().toISOString() })
        queue(`shipment-${id}-shipped`, 'order_shipped', found.o.detail.email, { orderId: found.o.detail.id, shipmentId: id })
        log({ orderId: found.o.detail.id, ...actorFields(actor), action: 'shipped', subject: id, details: { from, carrier: found.s.carrier, tracking: found.s.tracking } })
        shipped.push(id)
        if (!orders.includes(found.o.detail.id)) orders.push(found.o.detail.id)
      }
      return { shipped, orders }
    },
    async updateAddress(orderId, ship, actor) {
      const o = orderOf(orderId)
      if (!o) return false
      const open = statuses(o).filter((s) => s !== 'shipped' && s !== 'cancelled')
      if (o.detail.shipments.length && !open.length) return false
      const from = { ...o.detail.ship }
      o.detail.ship = { ...ship, line2: ship.line2 || null, state: ship.state.toUpperCase() }
      log({ orderId, ...actorFields(actor), action: 'address', subject: null, details: { from, to: ship } })
      return true
    },
    async updateDedication(itemId, dedication, actor) {
      for (const o of state.orders) {
        const i = o.items.findIndex((x) => x.id === itemId)
        if (i < 0) continue
        if (o.detail.shipments.find((s) => s.id === o.items[i]!.shipmentId)?.status === 'shipped') return false
        const item = o.detail.items[i]!
        if (item.dedication === dedication) return true
        log({ orderId: o.detail.id, ...actorFields(actor), action: 'dedication', subject: itemId, details: { position: i + 1, from: item.dedication, to: dedication } })
        item.dedication = dedication
        o.items[i]!.dedication = dedication
        return true
      }
      return false
    },
    async addNote(orderId, text, actor) {
      log({ orderId, ...actorFields(actor), action: 'note', subject: null, details: { text } })
    },
    async setOrderTest(orderId, test, actor) {
      const o = orderOf(orderId)
      if (!o || o.detail.test === test) return false
      o.detail.test = test
      log({ orderId, ...actorFields(actor), action: 'test_flag', subject: null, details: { to: test } })
      return true
    },
    async signingSheet() {
      const copies: SigningCopy[] = []
      for (const o of state.orders) {
        o.items.forEach((item, i) => {
          if (o.detail.shipments.find((s) => s.id === item.shipmentId)?.status !== 'to_sign') return
          const d = o.detail.items[i]!
          copies.push({
            itemId: item.id, orderId: o.detail.id, label: o.detail.label, shipmentId: item.shipmentId!, title: d.title, bookSlug: d.bookSlug,
            position: i + 1, dedication: d.dedication, shipName: o.detail.ship.name, paidAt: o.detail.paidAt,
          })
        })
      }
      return sortSigning(copies)
    },
    async packingSlips(ids) {
      return ids
        .map((id) => shipmentOf(id))
        .filter((x) => x !== null)
        .map(({ o, s }) => ({
          shipmentId: s.id,
          orderId: o.detail.id,
          label: o.detail.label,
          status: s.status,
          name: o.detail.name,
          ship: o.detail.ship,
          items: o.items.flatMap((item, i) => (item.shipmentId === s.id ? [{ title: o.detail.items[i]!.title, dedication: o.detail.items[i]!.dedication }] : [])),
          paidAt: o.detail.paidAt,
        }))
    },
    async readyShipmentIds() {
      return state.orders
        .filter((o) => PAID.includes(o.detail.paymentStatus))
        .flatMap((o) => o.detail.shipments.filter((s) => s.status === 'ready').map((s) => ({ id: s.id, at: o.detail.paidAt ?? o.detail.createdAt })))
        .sort((a, b) => a.at.localeCompare(b.at))
        .map((s) => s.id)
    },
    async priceSheet() {
      return {
        editions: state.pricing.editions.map((e) => ({
          id: e.id, bookSlug: e.bookSlug, bookTitle: e.bookTitle, format: e.format, availability: e.availability,
          priceCents: e.priceCents, preorderPriceCents: e.preorderPriceCents,
          listPriceCents: state.books.find((b) => b.print?.id === e.id)?.print?.listPriceCents ?? null,
        })),
        shipping: { ...state.pricing.shipping },
      }
    },
    async updateEdition(id, values, actor) {
      const edition = state.pricing.editions.find((e) => e.id === id)
      const book = state.books.find((b) => b.print?.id === id)
      if (!edition || !book?.print) return null
      // The checks the editions table makes
      if (values.availability === 'available' && values.priceCents === null) throw new Error('editions: violates check constraint (an available edition needs a price)')
      if (values.availability === 'preorder' && values.preorderPriceCents === null && values.priceCents === null) throw new Error('editions: violates check constraint (a pre-order needs a price)')
      const before = { price_cents: edition.priceCents, preorder_price_cents: edition.preorderPriceCents, list_price_cents: book.print.listPriceCents, availability: edition.availability }
      Object.assign(edition, { priceCents: values.priceCents, preorderPriceCents: values.preorderPriceCents, availability: values.availability })
      Object.assign(book.print, values)
      log({
        orderId: null, ...actorFields(actor), action: 'edition', subject: id,
        details: { book: edition.bookSlug, from: before, to: { price_cents: values.priceCents, preorder_price_cents: values.preorderPriceCents, list_price_cents: values.listPriceCents, availability: values.availability } },
      })
      let released = 0
      if (before.availability === 'preorder' && values.availability === 'available') {
        const stillPreorder = new Set(state.pricing.editions.filter((e) => e.availability === 'preorder').map((e) => e.id))
        for (const o of state.orders.filter((x) => PAID.includes(x.detail.paymentStatus))) {
          for (const s of o.detail.shipments.filter((x) => x.status === 'waiting_for_release')) {
            const copies = o.items.filter((i) => i.shipmentId === s.id)
            if (!copies.some((c) => c.editionId === id) || copies.some((c) => stillPreorder.has(c.editionId))) continue
            s.status = 'to_sign'
            log({ orderId: o.detail.id, ...actorFields(actor), action: 'released', subject: s.id, details: { book: edition.bookSlug } })
            released++
          }
        }
      }
      return { bookSlug: edition.bookSlug, released }
    },
    async updateShipping(baseCents, perBookCents, actor) {
      const before = state.pricing.shipping
      state.pricing.shipping = { baseCents, perBookCents }
      log({
        orderId: null, ...actorFields(actor), action: 'shipping', subject: 'shipping',
        details: { from: { base_cents: before.baseCents, per_book_cents: before.perBookCents }, to: { base_cents: baseCents, per_book_cents: perBookCents } },
      })
    },
    async report(from, to, includeTest, now = new Date()) {
      return buildReport(
        state.events.map((e) => ({ visit_id: e.visit_id, name: e.name, occurred_at: e.occurred_at, page: e.page, destination: e.destination, test: e.test, props: e.props })),
        state.orders.map((o) => ({
          visitId: o.visitId,
          createdAt: o.detail.createdAt,
          paidAt: o.detail.paidAt,
          booksCents: o.detail.booksCents,
          items: o.detail.items.length,
          test: o.detail.test,
          refundedCents: state.refunds.filter((r) => r.orderId === o.detail.id && r.status === 'COMPLETED').reduce((n, r) => n + r.amountCents, 0),
        })),
        from,
        to,
        includeTest,
        now,
      )
    },
  }
}
