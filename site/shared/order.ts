/** An order as the buyer sees it: on the status page and in the confirmation email (PRD POST-01, POST-02). */

/** `needs_review`: money arrived that doesn't match the order; the owner checks it by hand */
export type PaymentStatus = 'pending' | 'paid' | 'partly_refunded' | 'refunded' | 'failed' | 'needs_review'
export type FulfilmentStatus = 'waiting_for_release' | 'to_sign' | 'ready' | 'shipped' | 'on_hold' | 'cancelled'

export interface OrderViewItem {
  title: string
  bookSlug: string
  format: 'hardcover' | 'softcover' | 'ebook'
  preorder: boolean
  priceCents: number
  dedication: string
}

export interface OrderViewShipment {
  status: FulfilmentStatus
  carrier: string | null
  tracking: string | null
  shippedAt: string | null
  /** Titles in this shipment, one entry per copy */
  titles: string[]
}

export interface OrderView {
  /** 'LH-1042' */
  label: string
  paymentStatus: PaymentStatus
  name: string
  ship: { name: string; line1: string; line2: string | null; city: string; state: string; postal: string }
  items: OrderViewItem[]
  shipments: OrderViewShipment[]
  booksCents: number
  shippingCents: number
  taxCents: number
  totalCents: number
  createdAt: string
  paidAt: string | null
  /** Expected release of any pre-ordered book, '2027-03-01' */
  expectedRelease: string | null
}

/** Plain-language status for the buyer */
export function paymentLabel(status: PaymentStatus): string {
  return {
    pending: 'Payment being checked',
    paid: 'Paid',
    partly_refunded: 'Partly refunded',
    refunded: 'Refunded',
    failed: 'Payment not completed',
    needs_review: 'Payment being checked',
  }[status]
}

export function shipmentLabel(status: FulfilmentStatus): string {
  return {
    waiting_for_release: 'Pre-order: ships when the book is released',
    to_sign: 'Waiting for Laurie to sign',
    ready: 'Signed and ready to mail',
    shipped: 'Shipped',
    on_hold: 'On hold',
    cancelled: 'Cancelled',
  }[status]
}

/** Copies grouped by title and dedication, for a short summary: "2 × Treasure's Gift" */
export function groupItems(items: OrderViewItem[]): { title: string; preorder: boolean; count: number; priceCents: number }[] {
  const groups = new Map<string, { title: string; preorder: boolean; count: number; priceCents: number }>()
  for (const item of items) {
    const key = `${item.title}|${item.priceCents}|${item.preorder}`
    const g = groups.get(key)
    if (g) g.count++
    else groups.set(key, { title: item.title, preorder: item.preorder, count: 1, priceCents: item.priceCents })
  }
  return [...groups.values()]
}

/** The carrier's tracking page, when it is one we know */
export function trackingUrl(carrier: string | null, tracking: string | null): string | null {
  if (!tracking) return null
  const t = encodeURIComponent(tracking.replace(/\s+/g, ''))
  switch ((carrier ?? '').toLowerCase()) {
    case 'usps':
      return `https://tools.usps.com/go/TrackConfirmAction?tLabels=${t}`
    case 'ups':
      return `https://www.ups.com/track?tracknum=${t}`
    case 'fedex':
      return `https://www.fedex.com/fedextrack/?trknbr=${t}`
    default:
      return null
  }
}
