import type { Meta, StoryObj } from '@storybook-vue/nuxt'
import { expect, userEvent, within } from 'storybook/test'
import BuyPanel from '~/components/BuyPanel.vue'
import { cara, karma, treasure, treasureWithLibrary, unknownBook } from './books'

/**
 * Every way to buy one book, with the signed copy first (BK-02). "Add to cart" puts one signed copy in this browser's
 * cart and offers the way to the cart. Other sellers appear only when the book has a link for them (CH-05).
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

/** Several sellers: each is its own link, in display order (CH-06). */
export const SeveralSellers: Story = { args: { book: treasureWithLibrary } }

/** Pre-order: the pre-order price, the list price, the expected month, and the note about the e-book (NEW-06). */
export const PreOrder: Story = { args: { book: cara } }

/** A book with no extra notes and no other sellers: just the signed copy. */
export const NewBook: Story = { args: { book: unknownBook } }

/** Before pre-orders open: no price and no button. */
export const ComingSoon: Story = {
  args: { book: { ...cara, print: { ...cara.print!, availability: 'coming_soon' } } },
}

/** While the database can't be reached, the page shows the built-in catalog and ordering pauses. */
export const OrderingPaused: Story = { args: { orderingPaused: true } }

/** Adding a copy says so, and offers the way to the cart to write a dedication. */
export const AddToCart: Story = {
  beforeEach: () => {
    const before = localStorage.getItem('lhb.cart')
    return () => (before === null ? localStorage.removeItem('lhb.cart') : localStorage.setItem('lhb.cart', before))
  },
  play: async ({ canvasElement }) => {
    const canvas = within(canvasElement)
    await userEvent.click(canvas.getByRole('button', { name: 'Add to cart' }))
    await expect(await canvas.findByRole('link', { name: 'Add a dedication and check out' })).toBeVisible()
  },
}
