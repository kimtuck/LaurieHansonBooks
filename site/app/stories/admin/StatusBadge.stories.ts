import type { Meta, StoryObj } from '@storybook-vue/nuxt'
import StatusBadge from '~/components/admin/StatusBadge.vue'

/** Order and parcel statuses in the back office. The words carry the meaning; colour only helps */
const meta = {
  title: 'Admin/StatusBadge',
  component: StatusBadge,
  tags: ['autodocs'],
} satisfies Meta<typeof StatusBadge>

export default meta
type Story = StoryObj<typeof meta>

export const ToSign: Story = { args: { kind: 'shipment', status: 'to_sign' } }
export const Shipped: Story = { args: { kind: 'shipment', status: 'shipped' } }
export const Waiting: Story = { args: { kind: 'shipment', status: 'waiting_for_release' } }
export const NeedsReview: Story = { args: { kind: 'payment', status: 'needs_review' } }
export const Test: Story = { args: { kind: 'test' } }
export const All: Story = {
  args: { kind: 'test' },
  render: () => ({
    components: { StatusBadge },
    setup: () => ({
      shipments: ['waiting_for_release', 'to_sign', 'ready', 'shipped', 'on_hold', 'cancelled'],
      payments: ['pending', 'paid', 'partly_refunded', 'refunded', 'failed', 'needs_review'],
    }),
    template: `<div style="display:flex;flex-wrap:wrap;gap:8px">
      <StatusBadge v-for="s in shipments" :key="s" kind="shipment" :status="s" />
      <StatusBadge v-for="s in payments" :key="s" kind="payment" :status="s" />
      <StatusBadge kind="test" />
    </div>`,
  }),
}
