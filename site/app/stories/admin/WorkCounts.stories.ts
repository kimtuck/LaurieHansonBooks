import type { Meta, StoryObj } from '@storybook-vue/nuxt'
import WorkCounts from '~/components/admin/WorkCounts.vue'
import { counts, quietCounts } from './fixtures'

/** The dashboard's "waiting for you" cards; ones needing action now are outlined */
const meta = {
  title: 'Admin/WorkCounts',
  component: WorkCounts,
  tags: ['autodocs'],
  args: { counts },
} satisfies Meta<typeof WorkCounts>

export default meta
type Story = StoryObj<typeof meta>

export const Busy: Story = {}
export const NothingWaiting: Story = { args: { counts: quietCounts } }
