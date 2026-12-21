import type { Meta, StoryObj } from '@storybook-vue/nuxt'
import OrderingPaused from '~/components/OrderingPaused.vue'

/**
 * Shown at the top of a page drawn from the built-in copy of the catalog, because the database couldn't be reached
 * (TECHNICAL_DESIGN §3). The page still shows every book and price; only ordering waits.
 */
const meta = {
  title: 'Site/OrderingPaused',
  component: OrderingPaused,
  tags: ['autodocs'],
  parameters: { layout: 'fullscreen' },
} satisfies Meta<typeof OrderingPaused>

export default meta
type Story = StoryObj<typeof meta>

export const Default: Story = {}

export const Phone: Story = { globals: { viewport: { value: 'phone' } } }
