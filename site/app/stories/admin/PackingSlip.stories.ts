import type { Meta, StoryObj } from '@storybook-vue/nuxt'
import PackingSlip from '~/components/admin/PackingSlip.vue'
import { slip } from './fixtures'

/** One packing slip; never shows prices */
const meta = {
  title: 'Admin/PackingSlip',
  component: PackingSlip,
  tags: ['autodocs'],
  args: { slip },
} satisfies Meta<typeof PackingSlip>

export default meta
type Story = StoryObj<typeof meta>

export const Gift: Story = {}
export const ToTheBuyer: Story = { args: { slip: { ...slip, ship: { ...slip.ship, name: 'Sam Buyer', line2: null } } } }
