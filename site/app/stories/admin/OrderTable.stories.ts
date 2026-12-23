import type { Meta, StoryObj } from '@storybook-vue/nuxt'
import OrderTable from '~/components/admin/OrderTable.vue'
import { orderRows } from './fixtures'

/** The order list, with ticks for bulk actions */
const meta = {
  title: 'Admin/OrderTable',
  component: OrderTable,
  tags: ['autodocs'],
  args: { rows: orderRows, selectable: true, selected: [orderRows[0]!.id] },
} satisfies Meta<typeof OrderTable>

export default meta
type Story = StoryObj<typeof meta>

export const Default: Story = {}
export const WithoutTicks: Story = { args: { selectable: false, selected: [] } }
export const Empty: Story = { args: { rows: [] } }
