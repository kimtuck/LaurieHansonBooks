import type { Meta, StoryObj } from '@storybook-vue/nuxt'
import BookGallery from '~/components/BookGallery.vue'
import { galleryFor } from '~/data/books'

/**
 * A look inside the book (BK-04, BK-08). The reader moves it, by swiping, scrolling, the keyboard or the buttons;
 * it never moves on its own. The last card leads to the buying panel.
 */
const meta = {
  title: 'Books/BookGallery',
  component: BookGallery,
  tags: ['autodocs'],
  args: { title: 'Good Girl, Karma', pages: galleryFor('good-girl-karma'), ctaHref: '#buy', ctaLabel: 'Get a signed copy' },
  decorators: [() => ({ template: '<div style="max-width: 720px"><story /></div>' })],
} satisfies Meta<typeof BookGallery>

export default meta
type Story = StoryObj<typeof meta>

/** Square watercolor pages, with smaller copies for phones. */
export const GoodGirlKarma: Story = {}

/** Pages of different shapes, including an open spread, fitted into the same frame. */
export const TreasuresGift: Story = { args: { title: "Treasure's Gift", pages: galleryFor('treasures-gift') } }

export const Phone: Story = { globals: { viewport: { value: 'phone' } } }
