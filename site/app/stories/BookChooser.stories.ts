import type { Meta, StoryObj } from '@storybook-vue/nuxt'
import BookChooser from '~/components/BookChooser.vue'
import { catalogBooks } from './books'

/**
 * "Who is this for?" (CHO-02). Choose an age; for ages where two books meet (5 and 8 today) it also asks whether
 * the child will read with someone or alone.
 */
const meta = {
  title: 'Books/BookChooser',
  component: BookChooser,
  tags: ['autodocs'],
  args: { books: catalogBooks },
  decorators: [() => ({ template: '<div style="max-width: 760px"><story /></div>' })],
} satisfies Meta<typeof BookChooser>

export default meta
type Story = StoryObj<typeof meta>

export const Default: Story = {}

export const Phone: Story = { globals: { viewport: { value: 'phone' } } }
