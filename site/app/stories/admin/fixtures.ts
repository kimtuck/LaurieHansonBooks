/** Sample back-office data for stories */
import type { AdminCounts, AdminOrder, OrderListRow, PackingSlip, PriceSheetEdition, SigningCopy } from '#shared/admin'
import type { Report } from '#shared/reports'

export const counts: AdminCounts = { toSign: 7, ready: 2, waiting: 12, attention: 1, unpaidToday: 3, messagesWeek: 4 }
export const quietCounts: AdminCounts = { toSign: 0, ready: 0, waiting: 0, attention: 0, unpaidToday: 0, messagesWeek: 0 }

const report = (visits: number, funnel: number[], orders: number, revenueCents: number): Report => ({
  visits,
  pageViews: visits * 3,
  funnel,
  abandoned: { count: Math.max(funnel[3]! - funnel[5]!, 0), withOrder: Math.max(funnel[4]! - funnel[5]!, 0), valueCents: 3190 },
  topPages: [
    { page: '/', views: visits, visits: Math.round(visits * 0.8) },
    { page: '/books/treasures-gift', views: Math.round(visits * 0.6), visits: Math.round(visits * 0.5) },
    { page: '/books/cara-nose-it-all', views: Math.round(visits * 0.4), visits: Math.round(visits * 0.3) },
    { page: '/about', views: Math.round(visits * 0.2), visits: Math.round(visits * 0.2) },
  ],
  outbound: [
    { destination: 'amazon', clicks: 14, visits: 11 },
    { destination: 'library', clicks: 5, visits: 4 },
  ],
  failures: [{ reason: 'declined', count: 2 }],
  sales: { orders, items: orders + 3, booksCents: revenueCents + 1595, refundedCents: 1595, revenueCents, withoutVisit: 1 },
})
export const last30 = report(412, [412, 230, 61, 34, 25, 21], 21, 41_250)
export const before30 = report(355, [355, 190, 50, 30, 22, 17], 17, 33_800)
export const fewVisits = report(46, [46, 20, 6, 4, 3, 2], 2, 3_190)

const shipment = (id: string, status: OrderListRow['shipments'][number]['status']) => ({ id: `00000000-0000-4000-8000-${id.padStart(12, '0')}`, status })

export const orderRows: OrderListRow[] = [
  {
    id: '11111111-1111-4111-8111-111111111111', label: 'LH-1042', name: 'Sam Buyer', email: 'sam@example.test', shipName: 'Emma Reader', shipState: 'MN',
    paymentStatus: 'paid', totalCents: 3415, test: false, createdAt: '2026-12-20T15:00:00Z', paidAt: '2026-12-20T15:02:00Z',
    copies: 3, dedications: 2, titles: ["Treasure's Gift", "Treasure's Gift", 'Cara Nose It All'],
    shipments: [shipment('1', 'to_sign'), shipment('2', 'waiting_for_release')],
  },
  {
    id: '22222222-2222-4222-8222-222222222222', label: 'LH-1043', name: 'Pat Grandparent', email: 'pat@example.test', shipName: 'Pat Grandparent', shipState: 'WI',
    paymentStatus: 'paid', totalCents: 900, test: false, createdAt: '2026-12-21T09:30:00Z', paidAt: '2026-12-21T09:31:00Z',
    copies: 1, dedications: 0, titles: ["Treasure's Gift"], shipments: [shipment('3', 'ready')],
  },
  {
    id: '33333333-3333-4333-8333-333333333333', label: 'LH-1044', name: 'Laurie Test', email: 'laurie@example.test', shipName: 'Laurie Test', shipState: 'MN',
    paymentStatus: 'partly_refunded', totalCents: 2490, test: true, createdAt: '2026-12-22T18:10:00Z', paidAt: '2026-12-22T18:11:00Z',
    copies: 2, dedications: 1, titles: ['Good Girl, Karma', "Treasure's Gift"], shipments: [shipment('4', 'shipped')],
  },
  {
    id: '44444444-4444-4444-8444-444444444444', label: 'LH-1045', name: 'Robin Unpaid', email: 'robin@example.test', shipName: 'Robin Unpaid', shipState: 'MN',
    paymentStatus: 'pending', totalCents: 1595, test: false, createdAt: '2026-12-23T08:00:00Z', paidAt: null,
    copies: 1, dedications: 1, titles: ['Cara Nose It All'], shipments: [],
  },
]

export const signingCopies: SigningCopy[] = [
  { itemId: 'a1', orderId: orderRows[0]!.id, label: 'LH-1042', shipmentId: shipment('1', 'to_sign').id, title: "Treasure's Gift", bookSlug: 'treasures-gift', position: 1, dedication: 'For Emma, may you always have a friend like Treasure!', shipName: 'Emma Reader', paidAt: '2026-12-20T15:02:00Z' },
  { itemId: 'a2', orderId: orderRows[0]!.id, label: 'LH-1042', shipmentId: shipment('1', 'to_sign').id, title: "Treasure's Gift", bookSlug: 'treasures-gift', position: 2, dedication: '', shipName: 'Emma Reader', paidAt: '2026-12-20T15:02:00Z' },
  { itemId: 'a3', orderId: orderRows[1]!.id, label: 'LH-1046', shipmentId: shipment('5', 'to_sign').id, title: 'Good Girl, Karma', bookSlug: 'good-girl-karma', position: 1, dedication: 'To Mrs. Olson’s second-grade class at Lincoln Elementary — keep reading!', shipName: 'Lincoln Elementary', paidAt: '2026-12-21T12:00:00Z' },
]

export const slip: PackingSlip = {
  shipmentId: shipment('1', 'to_sign').id,
  orderId: orderRows[0]!.id,
  label: 'LH-1042',
  status: 'to_sign',
  name: 'Sam Buyer',
  ship: { name: 'Emma Reader', line1: '1 Main St', line2: 'Apt 2', city: 'Ramsey', state: 'MN', postal: '55303' },
  items: [
    { title: "Treasure's Gift", dedication: 'For Emma, may you always have a friend like Treasure!' },
    { title: "Treasure's Gift", dedication: '' },
  ],
  paidAt: '2026-12-20T15:02:00Z',
}

export const edition: PriceSheetEdition = {
  id: '55555555-5555-4555-8555-555555555555', bookSlug: 'treasures-gift', bookTitle: "Treasure's Gift", format: 'hardcover',
  availability: 'available', priceCents: 1995, preorderPriceCents: null, listPriceCents: 2295,
}
export const preorderEdition: PriceSheetEdition = {
  id: '66666666-6666-4666-8666-666666666666', bookSlug: 'cara-nose-it-all', bookTitle: 'Cara Nose It All', format: 'softcover',
  availability: 'preorder', priceCents: 1595, preorderPriceCents: 1395, listPriceCents: null,
}

export const order: AdminOrder = {
  id: orderRows[0]!.id,
  label: 'LH-1042',
  paymentStatus: 'paid',
  failureReason: null,
  email: 'sam@example.test',
  name: 'Sam Buyer',
  phone: null,
  marketingOptIn: true,
  test: false,
  ship: slip.ship,
  booksCents: 2595,
  shippingCents: 600,
  taxCents: 220,
  totalCents: 3415,
  createdAt: '2026-12-20T15:00:00Z',
  paidAt: '2026-12-20T15:02:00Z',
  paypalOrderId: '5O190127TN364715T',
  source: 'facebook',
  medium: 'social',
  campaign: null,
  items: [],
  shipments: [],
  payments: [],
  refunds: [],
  emails: [],
  log: [
    { at: '2026-12-20T15:02:00Z', actor: 'PayPal', action: 'note', subject: null, details: { text: 'Paid' } },
    { at: '2026-12-21T10:00:00Z', actor: 'Laurie', action: 'dedication', subject: 'Copy 1', details: { position: 1, from: 'For Ema', to: 'For Emma, may you always have a friend like Treasure!' } },
    { at: '2026-12-21T10:05:00Z', actor: 'Laurie', action: 'note', subject: null, details: { text: 'Grandma called: please wrap it.' } },
    { at: '2026-12-22T09:00:00Z', actor: 'Laurie', action: 'shipment_status', subject: 'Parcel 1', details: { from: 'to_sign', to: 'ready' } },
    { at: '2026-12-22T16:00:00Z', actor: 'Laurie', action: 'shipped', subject: 'Parcel 1', details: { carrier: 'USPS', tracking: '9400 1000 0000 0000 0000 00' } },
  ],
}
