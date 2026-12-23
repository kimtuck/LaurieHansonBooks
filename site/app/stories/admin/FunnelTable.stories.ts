import type { Meta, StoryObj } from '@storybook-vue/nuxt'
import FunnelTable from '~/components/admin/FunnelTable.vue'
import { fewVisits, last30 } from './fixtures'

/** The sales funnel: visits reaching each step, with abandoned checkouts below */
const meta = {
  title: 'Admin/FunnelTable',
  component: FunnelTable,
  tags: ['autodocs'],
  args: { report: last30 },
} satisfies Meta<typeof FunnelTable>

export default meta
type Story = StoryObj<typeof meta>

export const Default: Story = {}
export const TooFewVisits: Story = { args: { report: fewVisits } }
