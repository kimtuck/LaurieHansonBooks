import type { Meta, StoryObj } from '@storybook-vue/nuxt'
import TestimonialCards from '~/components/TestimonialCards.vue'
import { testimonials } from '~/data/testimonials'
import { catalogBooks } from './books'

/** Customer quotes (CMP-06). Once a quote is matched to a book, its title appears under the name. */
const meta = {
  title: 'Site/TestimonialCards',
  component: TestimonialCards,
  tags: ['autodocs'],
  args: { quotes: testimonials, books: catalogBooks },
} satisfies Meta<typeof TestimonialCards>

export default meta
type Story = StoryObj<typeof meta>

/** As today: not yet matched to books. */
export const Unmatched: Story = {}

/** After matching, as on a book page. */
export const MatchedToBooks: Story = {
  args: { quotes: testimonials.map((t, i) => ({ ...t, book: i === 0 ? 'good-girl-karma' : 'treasures-gift' })) },
}
