import type { Meta, StoryObj } from '@storybook-vue/nuxt'
import TopList from '~/components/admin/TopList.vue'
import { last30 } from './fixtures'

/** A short ranked table on the reports page */
const meta = {
  title: 'Admin/TopList',
  component: TopList,
  tags: ['autodocs'],
  args: { caption: 'Most-viewed pages', columns: ['Page', 'Views', 'Visits'], rows: last30.topPages.map((p) => [p.page, p.views, p.visits]) },
} satisfies Meta<typeof TopList>

export default meta
type Story = StoryObj<typeof meta>

export const Pages: Story = {}
export const Empty: Story = { args: { caption: "Payments that didn't go through", columns: ['Reason', 'Times'], rows: [] } }
