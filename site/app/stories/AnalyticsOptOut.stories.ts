import type { Meta, StoryObj } from '@storybook-vue/nuxt'
import AnalyticsOptOut from '~/components/AnalyticsOptOut.vue'

/**
 * The privacy page's switch for visit counting. Storybook leaves the analytics plugin out, so the switch changes only
 * what it shows here.
 */
const meta = {
  title: 'Site/AnalyticsOptOut',
  component: AnalyticsOptOut,
  tags: ['autodocs'],
  decorators: [() => ({ template: '<div style="max-width: 560px"><story /></div>' })],
} satisfies Meta<typeof AnalyticsOptOut>

export default meta
type Story = StoryObj<typeof meta>

export const Default: Story = {}
