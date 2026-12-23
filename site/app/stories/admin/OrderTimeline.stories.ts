import type { Meta, StoryObj } from '@storybook-vue/nuxt'
import OrderTimeline from '~/components/admin/OrderTimeline.vue'
import { order } from './fixtures'

/** An order's history, newest first */
const meta = {
  title: 'Admin/OrderTimeline',
  component: OrderTimeline,
  tags: ['autodocs'],
  args: { entries: order.log },
} satisfies Meta<typeof OrderTimeline>

export default meta
type Story = StoryObj<typeof meta>

export const Default: Story = {}
export const Empty: Story = { args: { entries: [] } }
