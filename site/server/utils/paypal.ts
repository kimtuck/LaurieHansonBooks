/**
 * PayPal's REST API with plain fetch, no SDK (TECHNICAL_DESIGN §5). The automated tests and the memory store use the
 * fake at the end, which never reaches PayPal and can't be chosen on Netlify or on the live site (SEC-08).
 */

export interface PayPalItem {
  name: string
  sku: string
  quantity: number
  unitCents: number
  digital: boolean
}

export interface CreateOrderInput {
  /** Our order's UUID: PayPal's custom_id, and the request ID that makes a repeat return the same PayPal order */
  orderId: string
  invoiceId: string
  booksCents: number
  shippingCents: number
  taxCents: number
  totalCents: number
  items: PayPalItem[]
  ship: { name: string; line1: string; line2: string | null; city: string; state: string; postal: string }
  email: string
}

export interface PayPalCapture {
  captureId: string
  /** COMPLETED, PENDING, DECLINED, FAILED, ... */
  status: string
  amountCents: number
  currency: string
  feeCents: number | null
}

export interface PayPalOrder {
  id: string
  /** CREATED, SAVED, APPROVED, VOIDED, COMPLETED, PAYER_ACTION_REQUIRED */
  status: string
  customId: string | null
  capture: PayPalCapture | null
}

export type CaptureOutcome =
  | { ok: true; order: PayPalOrder }
  /** declined: the buyer can try another card or account. other: anything else */
  | { ok: false; reason: 'declined' | 'not_approved' | 'other'; message: string }

export interface PayPal {
  mode: 'sandbox' | 'live' | 'fake'
  createOrder(input: CreateOrderInput): Promise<{ id: string }>
  captureOrder(paypalOrderId: string): Promise<CaptureOutcome>
  getOrder(paypalOrderId: string): Promise<PayPalOrder>
  /** Checks a notification's signature with PayPal. `rawBody` is exactly what arrived */
  verifyWebhook(headers: Headers, rawBody: string): Promise<boolean>
  /**
   * Tells PayPal a parcel's tracking number, which can release funds PayPal holds for a new seller
   * (TECHNICAL_DESIGN §5). The buyer isn't emailed by PayPal: our own shipping email does that
   */
  addTracking(input: TrackingInput): Promise<void>
}

export interface TrackingInput {
  paypalOrderId: string
  captureId: string
  trackingNumber: string
  carrier: string
}

/** PayPal's names for the carriers the back office offers; other ways of sending have no tracking to report */
export const PAYPAL_CARRIERS: Record<string, string> = { usps: 'USPS', ups: 'UPS', fedex: 'FEDEX' }

export interface PayPalConfig {
  paypalMode?: string
  paypalClientId?: string
  paypalSecret?: string
  paypalWebhookId?: string
}

export class PayPalConfigError extends Error {}

export const toCents = (value: string): number => {
  const m = /^(\d+)(?:\.(\d{1,2}))?$/.exec(value.trim())
  if (!m) throw new Error(`Not an amount: ${value}`)
  return Number(m[1]) * 100 + Number((m[2] ?? '0').padEnd(2, '0'))
}
export const toValue = (cents: number) => `${Math.floor(cents / 100)}.${String(cents % 100).padStart(2, '0')}`

/** Pull our view out of a PayPal order or capture response */
export function readOrder(body: Record<string, any>): PayPalOrder {
  const unit = body.purchase_units?.[0] ?? {}
  const c = unit.payments?.captures?.[0]
  return {
    id: body.id,
    status: body.status,
    customId: unit.custom_id ?? c?.custom_id ?? null,
    capture: c
      ? {
          captureId: c.id,
          status: c.status,
          amountCents: toCents(c.amount.value),
          currency: c.amount.currency_code,
          feeCents: c.seller_receivable_breakdown?.paypal_fee?.value ? toCents(c.seller_receivable_breakdown.paypal_fee.value) : null,
        }
      : null,
  }
}

/** The request body for a new PayPal order. Items, books, shipping and tax must add up exactly, or PayPal refuses it */
export function orderBody(input: CreateOrderInput) {
  const money = (cents: number) => ({ currency_code: 'USD', value: toValue(cents) })
  return {
    intent: 'CAPTURE',
    purchase_units: [
      {
        custom_id: input.orderId,
        invoice_id: input.invoiceId,
        description: 'Signed books from Laurie Hanson',
        amount: {
          ...money(input.totalCents),
          breakdown: { item_total: money(input.booksCents), shipping: money(input.shippingCents), tax_total: money(input.taxCents) },
        },
        items: input.items.map((i) => ({
          name: i.name.slice(0, 127),
          sku: i.sku.slice(0, 127),
          quantity: String(i.quantity),
          unit_amount: money(i.unitCents),
          category: i.digital ? 'DIGITAL_GOODS' : 'PHYSICAL_GOODS',
        })),
        shipping: {
          name: { full_name: input.ship.name.slice(0, 300) },
          address: {
            address_line_1: input.ship.line1,
            ...(input.ship.line2 ? { address_line_2: input.ship.line2 } : {}),
            admin_area_2: input.ship.city,
            admin_area_1: input.ship.state,
            postal_code: input.ship.postal,
            country_code: 'US',
          },
        },
      },
    ],
    payer: { email_address: input.email },
    application_context: { brand_name: 'Laurie Hanson Books', shipping_preference: 'SET_PROVIDED_ADDRESS', user_action: 'PAY_NOW' },
  }
}

export function createPayPal(mode: 'sandbox' | 'live', clientId: string, secret: string, webhookId: string, fetcher: typeof fetch = fetch): PayPal {
  const base = mode === 'live' ? 'https://api-m.paypal.com' : 'https://api-m.sandbox.paypal.com'
  let token: { value: string; expires: number } | null = null

  const accessToken = async () => {
    if (token && token.expires > Date.now() + 60_000) return token.value
    const res = await fetcher(`${base}/v1/oauth2/token`, {
      method: 'POST',
      headers: { authorization: `Basic ${btoa(`${clientId}:${secret}`)}`, 'content-type': 'application/x-www-form-urlencoded' },
      body: 'grant_type=client_credentials',
    })
    if (!res.ok) throw new Error(`PayPal sign-in: ${res.status}`)
    const body = (await res.json()) as { access_token: string; expires_in: number }
    token = { value: body.access_token, expires: Date.now() + body.expires_in * 1000 }
    return token.value
  }

  /** `body` is sent as JSON; a string is sent exactly as given */
  const call = async (path: string, init: { method: string; body?: unknown; requestId?: string }) => {
    const res = await fetcher(`${base}${path}`, {
      method: init.method,
      headers: {
        authorization: `Bearer ${await accessToken()}`,
        'content-type': 'application/json',
        prefer: 'return=representation',
        ...(init.requestId ? { 'paypal-request-id': init.requestId } : {}),
      },
      body: init.body === undefined ? undefined : typeof init.body === 'string' ? init.body : JSON.stringify(init.body),
    })
    const text = await res.text()
    const body = text ? (JSON.parse(text) as Record<string, any>) : {}
    return { status: res.status, ok: res.ok, body }
  }

  const issueOf = (body: Record<string, any>): string => body.details?.[0]?.issue ?? body.name ?? 'UNKNOWN'
  /** PayPal's issue, its explanation and its debug ID: what PayPal's support asks for. Holds no card or buyer details */
  const explain = (body: Record<string, any>): string =>
    [issueOf(body), body.details?.[0]?.description ?? body.message, body.debug_id ? `debug_id ${body.debug_id}` : null].filter(Boolean).join(' | ')

  const paypal: PayPal = {
    mode,
    async createOrder(input) {
      const r = await call('/v2/checkout/orders', { method: 'POST', body: orderBody(input), requestId: input.orderId })
      if (!r.ok) throw new Error(`PayPal create order: ${r.status} ${issueOf(r.body)}`)
      return { id: r.body.id as string }
    },
    async captureOrder(paypalOrderId) {
      // No request ID here: after a declined card the buyer tries another with the same PayPal order, and a repeated
      // ID would replay the decline. A second capture of a paid order is safe: it answers ORDER_ALREADY_CAPTURED
      const r = await call(`/v2/checkout/orders/${encodeURIComponent(paypalOrderId)}/capture`, { method: 'POST', body: {} })
      if (r.ok) return { ok: true, order: readOrder(r.body) }
      const issue = issueOf(r.body)
      if (issue === 'ORDER_ALREADY_CAPTURED') return { ok: true, order: await paypal.getOrder(paypalOrderId) }
      if (issue === 'INSTRUMENT_DECLINED' || issue === 'PAYER_ACTION_REQUIRED') return { ok: false, reason: 'declined', message: explain(r.body) }
      if (issue === 'ORDER_NOT_APPROVED') return { ok: false, reason: 'not_approved', message: explain(r.body) }
      return { ok: false, reason: 'other', message: `${r.status} ${explain(r.body)}` }
    },
    async getOrder(paypalOrderId) {
      const r = await call(`/v2/checkout/orders/${encodeURIComponent(paypalOrderId)}`, { method: 'GET' })
      if (!r.ok) throw new Error(`PayPal get order: ${r.status} ${issueOf(r.body)}`)
      return readOrder(r.body)
    },
    async verifyWebhook(headers, rawBody) {
      if (!webhookId) return false
      // The notification goes back exactly as it arrived: parsing and re-serialising it could change its bytes
      // (number formats, escapes) and so fail the signature check
      JSON.parse(rawBody) // only to refuse something that isn't JSON
      const fields = {
        auth_algo: headers.get('paypal-auth-algo'),
        cert_url: headers.get('paypal-cert-url'),
        transmission_id: headers.get('paypal-transmission-id'),
        transmission_sig: headers.get('paypal-transmission-sig'),
        transmission_time: headers.get('paypal-transmission-time'),
        webhook_id: webhookId,
      }
      const body = `${JSON.stringify(fields).slice(0, -1)},"webhook_event":${rawBody}}`
      const r = await call('/v1/notifications/verify-webhook-signature', { method: 'POST', body })
      return r.ok && r.body.verification_status === 'SUCCESS'
    },
    async addTracking(input) {
      const carrier = PAYPAL_CARRIERS[input.carrier.toLowerCase()]
      if (!carrier) return
      const r = await call(`/v2/checkout/orders/${encodeURIComponent(input.paypalOrderId)}/track`, {
        method: 'POST',
        body: { capture_id: input.captureId, tracking_number: input.trackingNumber.replace(/\s+/g, ''), carrier, notify_payer: false },
        requestId: `track-${input.captureId}-${input.trackingNumber.replace(/\s+/g, '')}`.slice(0, 108),
      })
      if (!r.ok) throw new Error(`PayPal tracking: ${r.status} ${explain(r.body)}`)
    },
  }
  return paypal
}

/** The signature the fake accepts on a notification */
export const FAKE_WEBHOOK_SIGNATURE = 'fake-paypal-signature'
/** Buyer names that make the fake refuse a payment, for the tests */
export const FAKE_DECLINE_NAME = 'Decline Me'
export const FAKE_PENDING_NAME = 'Hold Me'

/**
 * A stand-in for PayPal, for the browser tests and a developer's machine. Approves everything, except buyers named
 * FAKE_DECLINE_NAME (declined) or FAKE_PENDING_NAME (held for review).
 */
export function createFakePayPal(): PayPal & { orders: Map<string, { input: CreateOrderInput; status: string; capture: PayPalCapture | null }>; tracking: TrackingInput[] } {
  const orders = new Map<string, { input: CreateOrderInput; status: string; capture: PayPalCapture | null }>()
  const tracking: TrackingInput[] = []
  const view = (id: string): PayPalOrder => {
    const o = orders.get(id)
    if (!o) throw new Error(`PayPal get order: 404 RESOURCE_NOT_FOUND`)
    return { id, status: o.status, customId: o.input.orderId, capture: o.capture }
  }
  return {
    mode: 'fake',
    orders,
    tracking,
    async createOrder(input) {
      for (const [id, o] of orders) if (o.input.orderId === input.orderId) return { id }
      const id = `FAKE-${crypto.randomUUID().slice(0, 13).toUpperCase()}`
      orders.set(id, { input, status: 'APPROVED', capture: null })
      return { id }
    },
    async captureOrder(id) {
      const o = orders.get(id)
      if (!o) return { ok: false, reason: 'other', message: '404 RESOURCE_NOT_FOUND' }
      if (o.capture) return { ok: true, order: view(id) }
      if (o.input.ship.name === FAKE_DECLINE_NAME) return { ok: false, reason: 'declined', message: 'INSTRUMENT_DECLINED' }
      const held = o.input.ship.name === FAKE_PENDING_NAME
      o.status = 'COMPLETED'
      o.capture = { captureId: `CAP-${crypto.randomUUID().slice(0, 13).toUpperCase()}`, status: held ? 'PENDING' : 'COMPLETED', amountCents: o.input.totalCents, currency: 'USD', feeCents: Math.round(o.input.totalCents * 0.0349) + 49 }
      return { ok: true, order: view(id) }
    },
    async getOrder(id) {
      return view(id)
    },
    async verifyWebhook(headers) {
      return headers.get('paypal-transmission-sig') === FAKE_WEBHOOK_SIGNATURE
    },
    async addTracking(input) {
      if (!orders.has(input.paypalOrderId)) throw new Error('PayPal tracking: 404 RESOURCE_NOT_FOUND')
      if (PAYPAL_CARRIERS[input.carrier.toLowerCase()]) tracking.push(input)
    },
  }
}

/**
 * Choose PayPal from configuration. The fake only where it can't take a real order: never on Netlify, never live.
 */
export function selectPayPal(config: PayPalConfig, env: { onNetlify: boolean; siteEnv: string; dev: boolean }): PayPal {
  const mode = config.paypalMode || (config.paypalClientId ? 'sandbox' : env.dev ? 'fake' : '')
  if (mode === 'fake') {
    if (env.onNetlify || env.siteEnv === 'live') throw new PayPalConfigError('The fake PayPal is for local use only')
    return createFakePayPal()
  }
  if (mode !== 'sandbox' && mode !== 'live') throw new PayPalConfigError(mode ? `Unknown PayPal mode "${mode}"` : 'PayPal is not set up')
  if (mode === 'sandbox' && env.siteEnv === 'live') throw new PayPalConfigError('The live site must use live PayPal')
  if (!config.paypalClientId || !config.paypalSecret) throw new PayPalConfigError('PayPal client ID or secret missing')
  return createPayPal(mode, config.paypalClientId, config.paypalSecret, config.paypalWebhookId ?? '')
}
