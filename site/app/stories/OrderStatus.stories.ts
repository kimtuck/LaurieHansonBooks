import type { Meta, StoryObj } from '@storybook-vue/nuxt'
import OrderStatus from '~/components/OrderStatus.vue'
import { paidOrder } from './orders'

/** An order as its buyer sees it, on the page their email links to (POST-01, POST-02). */
const meta = {
  title: 'Checkout/OrderStatus',
  component: OrderStatus,
  tags: ['autodocs'],
  args: { order: paidOrder },
  decorators: [() => ({ template: '<div style="max-width: 760px"><story /></div>' })],
} satisfies Meta<typeof OrderStatus>

export default meta
type Story = StoryObj<typeof meta>

/** Paid: books to sign now, and a pre-order that ships at release */
export const Paid: Story = {}

/** A payment PayPal is still checking: no shipments yet */
export const PaymentBeingChecked: Story = { args: { order: { ...paidOrder, paymentStatus: 'pending', shipments: [], paidAt: null } } }

/** Shipped, with tracking */
export const Shipped: Story = {
  args: {
    order: {
      ...paidOrder,
      items: paidOrder.items.slice(0, 2),
      expectedRelease: null,
      shipments: [{ status: 'shipped', carrier: 'USPS', tracking: '9400 1000 0000 0000 0000 00', shippedAt: '2026-12-28T15:00:00Z', titles: ["Treasure's Gift", "Treasure's Gift"] }],
    },
  },
}

/** A carrier with no tracking page on the site: the number is shown as plain text, without a link */
export const TrackingWithoutLink: Story = {
  args: {
    order: {
      ...paidOrder,
      items: paidOrder.items.slice(0, 1),
      expectedRelease: null,
      shipments: [{ status: 'shipped', carrier: 'Local courier', tracking: 'LC-20417', shippedAt: '2026-12-28T15:00:00Z', titles: ["Treasure's Gift"] }],
    },
  },
}

/** A dedication with HTML in it is shown as typed, never run (SEC-06) */
export const DedicationWithMarkup: Story = {
  args: { order: { ...paidOrder, items: [{ ...paidOrder.items[0]!, dedication: 'For <b>Emma</b> <script>alert(1)</script>' }] } },
}

export const Phone: Story = { globals: { viewport: { value: 'phone' } } }
