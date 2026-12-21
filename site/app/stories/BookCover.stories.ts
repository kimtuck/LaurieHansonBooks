import type { Meta, StoryObj } from '@storybook-vue/nuxt'
import BookCover from '~/components/BookCover.vue'
import { cara, caraReleased, karma, treasure, unknownBook } from './books'

/**
 * A book's cover, drawn as SVG so its lettering scales. Books with cover art show it. Any other book gets a placeholder
 * with its own title, and bands that follow its availability.
 */
const meta = {
  title: 'Books/BookCover',
  component: BookCover,
  tags: ['autodocs'],
  args: { book: karma },
  decorators: [() => ({ template: '<div style="width: 220px"><story /></div>' })],
} satisfies Meta<typeof BookCover>

export default meta
type Story = StoryObj<typeof meta>

/** Art from inside the book, with our own lettering, until the real cover is available. */
export const GoodGirlKarma: Story = {}

export const TreasuresGift: Story = { args: { book: treasure } }

/** The placeholder while pre-orders are open: "Coming soon" above, "Pre-order now" below. */
export const CaraOnPreOrder: Story = { args: { book: cara } }

/** Before pre-orders open, only "Coming soon". */
export const CaraComingSoon: Story = {
  args: { book: { ...cara, print: { ...cara.print!, availability: 'coming_soon' } } },
}

/** After release, until the real cover arrives: no bands. */
export const CaraReleasedWithoutCoverArt: Story = { args: { book: caraReleased } }

/** A book added to the database before its art: the placeholder uses its own title, split and shrunk to fit. */
export const NewBookWithLongTitle: Story = {
  args: { book: { ...unknownBook, title: 'Treasure and the Extraordinarily Long Winter' } },
}

/** About the size the shelf draws on a small phone: the lettering still scales. */
export const Small: Story = {
  args: { book: cara },
  decorators: [() => ({ template: '<div style="width: 64px"><story /></div>' })],
}
