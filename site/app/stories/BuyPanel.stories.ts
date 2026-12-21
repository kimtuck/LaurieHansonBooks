import type { Meta, StoryObj } from '@storybook-vue/nuxt'
import BuyPanel from '~/components/BuyPanel.vue'
import { cara, karma, treasure } from './books'

/**
 * Every way to buy one book, with the signed copy first (BK-02). The button stays switched off until the cart arrives
 * in stage 3. Other sellers appear only when the book has a link for them (CH-05).
 */
const meta = {
  title: 'Books/BuyPanel',
  component: BuyPanel,
  tags: ['autodocs'],
  args: { book: treasure },
  decorators: [() => ({ template: '<div style="max-width: 340px"><story /></div>' })],
} satisfies Meta<typeof BuyPanel>

export default meta
type Story = StoryObj<typeof meta>

/** On sale, with an Amazon link. */
export const WithAmazon: Story = {}

/** No other sellers yet, so that part is left out. */
export const SignedCopyOnly: Story = { args: { book: karma } }

/** Pre-order: the pre-order price, the list price and the expected month. */
export const PreOrder: Story = { args: { book: cara } }

/** Before pre-orders open: no price and no button. */
export const ComingSoon: Story = {
  args: { book: { ...cara, print: { ...cara.print!, availability: 'coming_soon' } } },
}
