import type { Meta, StoryObj } from '@storybook-vue/nuxt'
import SummaryCards from '~/components/admin/SummaryCards.vue'
import { before30, fewVisits, last30 } from './fixtures'

/** The last 30 days against the 30 before, on the dashboard */
const meta = {
  title: 'Admin/SummaryCards',
  component: SummaryCards,
  tags: ['autodocs'],
  args: { current: last30, previous: before30 },
} satisfies Meta<typeof SummaryCards>

export default meta
type Story = StoryObj<typeof meta>

export const Growing: Story = {}
export const Shrinking: Story = { args: { current: before30, previous: last30 } }
export const TooFewVisits: Story = { args: { current: fewVisits, previous: fewVisits } }
