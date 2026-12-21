import type { Meta, StoryObj } from '@storybook-vue/nuxt'
import BookShelf from '~/components/BookShelf.vue'
import { cara, catalogBooks, karma, treasure, unknownBook } from './books'

/**
 * The front page's shelf: books spaced evenly, each above its own section of the age guide. The guide isn't to scale,
 * so adding a book adds a section. Below 900px the guide gives way to ages under each book, and below 560px the award
 * badges are hidden (the awards appear in full in the book list).
 */
const meta = {
  title: 'Books/BookShelf',
  component: BookShelf,
  tags: ['autodocs'],
  args: { books: catalogBooks },
  parameters: { layout: 'fullscreen' },
  decorators: [() => ({ template: '<div class="wrap" style="padding-block: 24px"><story /></div>' })],
} satisfies Meta<typeof BookShelf>

export default meta
type Story = StoryObj<typeof meta>

/** The three books from the catalog, as on the front page. */
export const Catalog: Story = {}

export const Tablet: Story = { globals: { viewport: { value: 'tablet' } } }

/** Ages hang below each book; badges are hidden. */
export const Phone: Story = { globals: { viewport: { value: 'phone' } } }

export const SmallPhone: Story = { globals: { viewport: { value: 'small' } } }

/** If a book is retired, the shelf closes up. */
export const TwoBooks: Story = { args: { books: [karma, treasure] } }

/** A fourth book adds a fourth section to the age guide; without cover art it gets a placeholder. */
export const FourBooks: Story = {
  args: { books: [karma, treasure, cara, { ...unknownBook, ageFrom: 12, ageTo: 99, stage: 'grown-ups' }] },
}
