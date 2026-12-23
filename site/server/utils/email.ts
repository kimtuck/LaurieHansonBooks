import { trackingUrl } from '#shared/order'
import { expectedLabel, formatCents } from '#shared/catalog'
import { groupItems } from '#shared/order'
import { orderToken, type OrderDetail, type OutboxEmail, type SavedInquiry } from './orders'
import type { Store } from './store'

/**
 * Order and inquiry emails through Resend (PRD EM-01 to EM-05, POST-01, POST-04; TECHNICAL_DESIGN §5).
 * Every email is first saved in `email_outbox`; this sends what's waiting there. Without an API key (a developer's
 * machine) emails are printed to the console instead. Everything a buyer typed is escaped (SEC-06).
 */

export const MAX_EMAIL_ATTEMPTS = 5

/** Emails sent to a buyer, which the owner is blind-copied on */
const BUYER_TEMPLATES = ['order_confirmation', 'order_shipped', 'order_refunded']

export interface EmailConfig {
  resendApiKey?: string
  /** e.g. 'Laurie Hanson Books <orders@mail.lauriehansonbooks.com>' */
  emailFrom?: string
  /** Where replies go: a monitored inbox */
  emailReplyTo?: string
  siteUrl?: string
  /** What the charge is called on a bank statement, e.g. 'PAYPAL *LAURIEHANSON' */
  statementName?: string
  /** Key for order-status links (orders.ts) */
  orderTokenKey?: string
  /** The owner's address: blind-copied on what buyers are sent, so every such email is also in the owner's inbox */
  ownerEmail?: string | null
}

export interface Message {
  subject: string
  html: string
  text: string
}

export const escapeHtml = (s: string) =>
  s.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;').replace(/'/g, '&#39;')

/** Escaped, with line breaks kept */
const para = (s: string) => escapeHtml(s).replace(/\n/g, '<br>')

const layout = (body: string) => `<!doctype html><html lang="en"><body style="margin:0;background:#fbf6ec;font-family:Georgia,serif;color:#3b2f2a">
<div style="max-width:560px;margin:0 auto;padding:28px 22px;font-size:16px;line-height:1.5">${body}
<p style="margin-top:32px;font-size:13px;color:#6b5d55">Laurie Hanson Books · Ramsey, Minnesota</p></div></body></html>`

function shipTime(order: OrderDetail): string {
  const now = order.items.some((i) => !i.preorder)
  const later = order.items.some((i) => i.preorder)
  const release = expectedLabel(order.expectedRelease)
  const preorderLine = `Pre-ordered books ship when the book is released${release ? `, expected ${release}` : ''}.`
  if (now && later) return `Books available now ship within 1 week. ${preorderLine}`
  if (later) return preorderLine
  return 'Laurie signs your books and ships them within 1 week.'
}

const addressLines = (o: OrderDetail) => [o.ship.name, o.ship.line1, o.ship.line2, `${o.ship.city}, ${o.ship.state} ${o.ship.postal}`].filter(Boolean) as string[]

export function orderConfirmation(order: OrderDetail, statusUrl: string | null, config: EmailConfig): Message {
  const subject = `Thank you for your order, ${order.label}`
  const copies = order.items
  const statement = config.statementName ? ` It will appear on your statement as ${config.statementName}.` : ' The charge is from PayPal, for Laurie Hanson Books.'
  const totals: [string, number][] = [['Books', order.booksCents], ['Shipping', order.shippingCents]]
  if (order.taxCents) totals.push(['Tax', order.taxCents])
  totals.push(['Total', order.totalCents])

  const text = [
    `Dear ${order.name},`,
    '',
    "Thank you so much for your order! I'll sign each book by hand, with your message inside, and send it on its way.",
    '— Laurie',
    '',
    `Order ${order.label}`,
    ...copies.map((c, i) => `${i + 1}. ${c.title}${c.preorder ? ' (pre-order)' : ''}, ${formatCents(c.priceCents)}\n   Dedication: ${c.dedication || "Laurie's signature only"}`),
    '',
    ...totals.map(([k, v]) => `${k}: ${formatCents(v)}`),
    `Paid with PayPal.${statement}`,
    '',
    'Shipping to:',
    ...addressLines(order),
    '',
    shipTime(order),
    statusUrl ? `\nSee your order at any time: ${statusUrl}` : '',
    '',
    'Questions, or a dedication to change? Just reply to this email.',
  ].join('\n')

  const html = layout(`
<p style="font-family:'Caveat',cursive;font-size:24px;color:#9a5f12;margin:0">Thank you!</p>
<h1 style="font-size:26px;margin:4px 0 16px">Your order ${escapeHtml(order.label)}</h1>
<p>Dear ${escapeHtml(order.name)},</p>
<p>Thank you so much for your order! I'll sign each book by hand, with your message inside, and send it on its way.</p>
<p style="font-family:'Caveat',cursive;font-size:22px;margin:0 0 20px">— Laurie</p>
<table role="presentation" style="width:100%;border-collapse:collapse;background:#fff;border-radius:12px">
${copies
  .map(
    (c) => `<tr><td style="padding:12px 14px;border-bottom:1px solid #f3ead8"><strong>${escapeHtml(c.title)}</strong>${c.preorder ? ' <em>(pre-order)</em>' : ''}<br>
<span style="font-size:14px;color:#6b5d55">${c.dedication ? `Dedication: “${para(c.dedication)}”` : "Laurie's signature only"}</span></td>
<td style="padding:12px 14px;border-bottom:1px solid #f3ead8;text-align:right;white-space:nowrap">${formatCents(c.priceCents)}</td></tr>`,
  )
  .join('\n')}
${totals.map(([k, v]) => `<tr><td style="padding:6px 14px;text-align:right">${k}</td><td style="padding:6px 14px;text-align:right">${k === 'Total' ? `<strong>${formatCents(v)}</strong>` : formatCents(v)}</td></tr>`).join('\n')}
</table>
<p style="font-size:14px;color:#6b5d55">Paid with PayPal.${escapeHtml(statement)}</p>
<h2 style="font-size:18px;margin:24px 0 6px">Shipping to</h2>
<p style="margin:0">${addressLines(order).map(escapeHtml).join('<br>')}</p>
<p>${escapeHtml(shipTime(order))}</p>
${statusUrl ? `<p><a href="${escapeHtml(statusUrl)}" style="color:#9a5f12;font-weight:bold">See your order at any time</a></p>` : ''}
<p>Questions, or a dedication to change? Just reply to this email.</p>`)
  return { subject, html, text }
}

export function ownerOrderAlert(order: OrderDetail, config: EmailConfig): Message {
  const groups = groupItems(order.items)
  const subject = `${order.test ? '[TEST] ' : ''}New order ${order.label}: ${groups.map((g) => `${g.count} × ${g.title}`).join(', ')}`
  const lines = [
    `${order.name} <${order.email}>${order.phone ? `, ${order.phone}` : ''}`,
    `Total ${formatCents(order.totalCents)} (books ${formatCents(order.booksCents)}, shipping ${formatCents(order.shippingCents)}, tax ${formatCents(order.taxCents)})`,
    '',
    ...order.items.map((c, i) => `${i + 1}. ${c.title}${c.preorder ? ' (PRE-ORDER: ships at release)' : ''}\n   Dedication: ${c.dedication || '(signature only)'}`),
    '',
    'Ship to:',
    ...addressLines(order),
    '',
    order.marketingOptIn ? 'Wants the newsletter.' : 'No newsletter.',
    config.siteUrl ? `\nBack office: ${config.siteUrl}/admin` : '',
  ]
  const text = lines.join('\n')
  return { subject, text, html: layout(`<pre style="font-family:inherit;white-space:pre-wrap">${escapeHtml(text)}</pre>`) }
}

/** To the owner: money arrived that doesn't match the order, or PayPal has held a payment for a week */
export function ownerPaymentReview(order: OrderDetail, config: EmailConfig): Message {
  const subject = `${order.test ? '[TEST] ' : ''}Order ${order.label} needs checking before it ships`
  const text = [
    `PayPal's payment for order ${order.label} doesn't match what the order should cost, or PayPal has been holding it for a week.`,
    'The order is set aside: nothing has been queued to sign or ship, and the buyer has had no confirmation yet.',
    '',
    `Order total ${formatCents(order.totalCents)}. Look up the order in your PayPal account to see what was paid.`,
    `${order.name} <${order.email}>`,
    config.siteUrl ? `\nBack office: ${config.siteUrl}/admin` : '',
  ].join('\n')
  return { subject, text, html: layout(`<pre style="font-family:inherit;white-space:pre-wrap">${escapeHtml(text)}</pre>`) }
}

/** To the buyer, when a shipment is marked shipped (EM-02) */
export function orderShipped(order: OrderDetail, shipment: OrderDetail['shipments'][number], statusUrl: string | null): Message {
  const many = shipment.titles.length > 1
  const subject = `Your signed ${many ? 'books are' : 'book is'} on the way, ${order.label}`
  const link = trackingUrl(shipment.carrier, shipment.tracking)
  const how = shipment.carrier === 'Hand delivered'
    ? 'Laurie is delivering it by hand.'
    : `Sent${shipment.carrier ? ` by ${shipment.carrier}` : ''}${shipment.tracking ? `, tracking number ${shipment.tracking}` : ''}.`
  const waiting = order.shipments.some((s) => s.id !== shipment.id && s.status === 'waiting_for_release')
  const text = [
    `Dear ${order.name},`,
    '',
    `Good news: Laurie has signed your ${many ? 'books' : 'book'} and ${many ? 'they are' : 'it is'} on the way to:`,
    ...addressLines(order),
    '',
    ...shipment.titles.map((t) => `- ${t}`),
    '',
    how,
    link ? `Track it: ${link}` : '',
    waiting ? 'Your pre-ordered book follows when it is released; we will email you then too.' : '',
    statusUrl ? `\nSee your order at any time: ${statusUrl}` : '',
    '',
    'Thank you for reading!',
    '— Laurie',
  ].filter((l, i, all) => l !== '' || all[i - 1] !== '').join('\n')
  const html = layout(`
<h1 style="font-size:24px;margin:0 0 16px">Your signed ${many ? 'books are' : 'book is'} on the way</h1>
<p>Dear ${escapeHtml(order.name)},</p>
<p>Good news: Laurie has signed your ${many ? 'books' : 'book'} and ${many ? 'they are' : 'it is'} on the way to:</p>
<p style="margin-left:14px">${addressLines(order).map(escapeHtml).join('<br>')}</p>
<ul>${shipment.titles.map((t) => `<li>${escapeHtml(t)}</li>`).join('')}</ul>
<p>${escapeHtml(how)}${link ? ` <a href="${escapeHtml(link)}" style="color:#9a5f12;font-weight:bold">Track it</a>` : ''}</p>
${waiting ? '<p>Your pre-ordered book follows when it is released; we will email you then too.</p>' : ''}
${statusUrl ? `<p><a href="${escapeHtml(statusUrl)}" style="color:#9a5f12">See your order at any time</a></p>` : ''}
<p>Thank you for reading!</p>
<p style="font-family:'Caveat',cursive;font-size:22px;margin:0">— Laurie</p>`)
  return { subject, text, html }
}

/** To the buyer, when a refund made in PayPal is recorded (EM-03) */
export function orderRefunded(order: OrderDetail, refund: OrderDetail['refunds'][number], statusUrl: string | null): Message {
  const full = order.paymentStatus === 'refunded'
  const subject = `Your refund for order ${order.label}`
  const lines = [
    `Dear ${order.name},`,
    '',
    `We have refunded ${formatCents(refund.amountCents)} for order ${order.label}.`,
    'PayPal returns it to the account or card you paid with. Your bank may take a few days to show it.',
    full ? 'The order is now fully refunded, so nothing more will be sent.' : '',
    statusUrl ? `\nSee your order at any time: ${statusUrl}` : '',
    '',
    'Questions? Just reply to this email.',
    '— Laurie',
  ]
  const text = lines.filter((l, i, all) => l !== '' || all[i - 1] !== '').join('\n')
  const html = layout(`
<h1 style="font-size:24px;margin:0 0 16px">Your refund for order ${escapeHtml(order.label)}</h1>
<p>Dear ${escapeHtml(order.name)},</p>
<p>We have refunded <strong>${formatCents(refund.amountCents)}</strong> for order ${escapeHtml(order.label)}.
PayPal returns it to the account or card you paid with. Your bank may take a few days to show it.</p>
${full ? '<p>The order is now fully refunded, so nothing more will be sent.</p>' : ''}
${statusUrl ? `<p><a href="${escapeHtml(statusUrl)}" style="color:#9a5f12">See your order at any time</a></p>` : ''}
<p>Questions? Just reply to this email.</p>
<p style="font-family:'Caveat',cursive;font-size:22px;margin:0">— Laurie</p>`)
  return { subject, text, html }
}

const INQUIRY_TYPES: Record<SavedInquiry['type'], string> = {
  general: 'Message',
  order: 'Question about an order',
  bulk: 'Library, school or bulk order',
  visit: 'School visit or reading',
}

export function inquiryNotification(inquiry: SavedInquiry): Message {
  const subject = `${inquiry.test ? '[TEST] ' : ''}${INQUIRY_TYPES[inquiry.type]} from ${inquiry.name}`
  const text = [
    `${inquiry.name} <${inquiry.email}>${inquiry.organization ? `, ${inquiry.organization}` : ''}`,
    `Sent from ${inquiry.page}`,
    '',
    inquiry.message,
    '',
    'Reply to this email to answer them.',
  ].join('\n')
  return { subject, text, html: layout(`<pre style="font-family:inherit;white-space:pre-wrap">${escapeHtml(text)}</pre>`) }
}

export type SendResult = { ok: true; id: string | null } | { ok: false; error: string; retry: boolean }

/** One email through Resend. The idempotency key stops a repeat within 24 hours from sending twice. `bcc` is blind-copied. */
export async function sendEmail(
  config: EmailConfig,
  to: string,
  message: Message,
  idempotencyKey: string,
  replyTo: string | null,
  fetcher: typeof fetch = fetch,
  bcc: string | null = null,
): Promise<SendResult> {
  if (!config.resendApiKey) {
    console.info(`[email] (not sent: no Resend key) to ${to}: ${message.subject}\n${message.text}`)
    return { ok: true, id: null }
  }
  if (!config.emailFrom) return { ok: false, error: 'No sending address (NUXT_EMAIL_FROM)', retry: false }
  try {
    const res = await fetcher('https://api.resend.com/emails', {
      method: 'POST',
      headers: { authorization: `Bearer ${config.resendApiKey}`, 'content-type': 'application/json', 'idempotency-key': idempotencyKey },
      body: JSON.stringify({ from: config.emailFrom, to: [to], subject: message.subject, html: message.html, text: message.text, ...(replyTo ? { reply_to: replyTo } : {}), ...(bcc ? { bcc: [bcc] } : {}) }),
    })
    if (res.ok) return { ok: true, id: ((await res.json()) as { id?: string }).id ?? null }
    const detail = await res.text().catch(() => '')
    // 429 and 5xx are worth trying again; anything else (a bad address, a bad key) won't fix itself
    return { ok: false, error: `${res.status} ${detail.slice(0, 200)}`, retry: res.status === 429 || res.status >= 500 }
  } catch (error) {
    return { ok: false, error: error instanceof Error ? error.message : String(error), retry: true }
  }
}

/** The status link for an order, when the site's address and the key are set */
export const statusUrlFor = (config: EmailConfig, orderId: string) =>
  config.siteUrl && config.orderTokenKey ? `${config.siteUrl.replace(/\/$/, '')}/order/${orderToken(config.orderTokenKey, orderId)}` : null

/**
 * Send what's waiting in the outbox: for one order or inquiry straight after it's saved, or everything for the
 * scheduled job. Never throws; returns how many were sent.
 */
export async function deliverOutbox(
  store: Store,
  config: EmailConfig,
  options: { forId?: { orderId?: string; inquiryId?: string }; limit?: number } = {},
  fetcher: typeof fetch = fetch,
): Promise<number> {
  let sent = 0
  let emails: OutboxEmail[]
  try {
    emails = await store.pendingEmails(MAX_EMAIL_ATTEMPTS, options.limit ?? 20, options.forId)
  } catch (error) {
    console.error('[email] outbox not read:', error instanceof Error ? error.message : error)
    return 0
  }
  for (const email of emails) {
    try {
      let message: Message | null = null
      let replyTo: string | null = config.emailReplyTo ?? null
      if (email.orderId) {
        const order = await store.getOrderDetail({ id: email.orderId })
        if (order && email.template === 'order_confirmation') message = orderConfirmation(order, statusUrlFor(config, order.id), config)
        if (order && email.template === 'owner_order_alert') {
          message = ownerOrderAlert(order, config)
          replyTo = order.email
        }
        if (order && email.template === 'owner_payment_review') {
          message = ownerPaymentReview(order, config)
          replyTo = order.email
        }
        const shipment = order?.shipments.find((s) => s.id === email.shipmentId)
        if (order && shipment && email.template === 'order_shipped') message = orderShipped(order, shipment, statusUrlFor(config, order.id))
        const refund = order?.refunds.find((r) => r.id === email.refundId)
        if (order && refund && email.template === 'order_refunded') message = orderRefunded(order, refund, statusUrlFor(config, order.id))
      } else if (email.inquiryId) {
        const inquiry = await store.getInquiry(email.inquiryId)
        if (inquiry) {
          message = inquiryNotification(inquiry)
          replyTo = inquiry.email
        }
      }
      const attempts = email.attempts + 1
      if (!message) {
        await store.recordEmail(email.id, attempts, { ok: false, error: 'Nothing to send: its order, shipment, refund or inquiry is missing', final: true })
        continue
      }
      const owner = config.ownerEmail?.trim().toLowerCase()
      const bcc = owner && BUYER_TEMPLATES.includes(email.template) && owner !== email.recipient.trim().toLowerCase() ? config.ownerEmail! : null
      const result = await sendEmail(config, email.recipient, message, email.idempotencyKey, replyTo, fetcher, bcc)
      if (result.ok) sent++
      else console.error(`[email] ${email.idempotencyKey} not sent:`, result.error)
      await store.recordEmail(email.id, attempts, result.ok ? { ok: true, resendId: result.id } : { ok: false, error: result.error, final: !result.retry || attempts >= MAX_EMAIL_ATTEMPTS })
    } catch (error) {
      console.error(`[email] ${email.idempotencyKey} failed:`, error instanceof Error ? error.message : error)
    }
  }
  return sent
}
