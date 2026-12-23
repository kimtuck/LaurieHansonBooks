import type { Meta, StoryObj } from '@storybook-vue/nuxt'
import ShippingEditor from '~/components/admin/ShippingEditor.vue'

/** The shipping charge: a base per parcel plus an amount per book */
const meta = {
  title: 'Admin/ShippingEditor',
  component: ShippingEditor,
  tags: ['autodocs'],
  args: { shipping: { baseCents: 300, perBookCents: 100 } },
} satisfies Meta<typeof ShippingEditor>

export default meta
type Story = StoryObj<typeof meta>

export const Default: Story = {}
export const ServerAsksToConfirm: Story = { args: { warnings: ['Shipping would be free.'] } }
