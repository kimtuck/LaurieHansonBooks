import type { Meta, StoryObj } from '@storybook-vue/nuxt'
import BookComparison from '~/components/BookComparison.vue'
import { catalogBooks, unknownBook } from './books'

/**
 * Every book side by side (CHO-01), built from the catalog. What isn't known yet says "To be announced". On a phone
 * the table scrolls sideways with the row names fixed on the left.
 */
const meta = {
  title: 'Books/BookComparison',
  component: BookComparison,
  tags: ['autodocs'],
  args: { books: catalogBooks },
} satisfies Meta<typeof BookComparison>

export default meta
type Story = StoryObj<typeof meta>

export const ThreeBooks: Story = {}

/** A fourth book adds a column, with no code. */
export const FourBooks: Story = { args: { books: [...catalogBooks, unknownBook] } }

export const Phone: Story = { globals: { viewport: { value: 'phone' } } }
