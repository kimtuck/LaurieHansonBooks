import type { Meta, StoryObj } from '@storybook-vue/nuxt'
import CartLink from '~/components/CartLink.vue'

/** The header's cart link. It reads this browser's stored cart, so the count appears once the page has loaded. */
const meta = {
  title: 'Cart/CartLink',
  component: CartLink,
  tags: ['autodocs'],
} satisfies Meta<typeof CartLink>

export default meta
type Story = StoryObj<typeof meta>

/** Whatever is in this browser's cart (usually empty in Storybook) */
export const Default: Story = {}

/** With books in the stored cart */
export const WithBooks: Story = {
  beforeEach: () => {
    const before = localStorage.getItem('lhb.cart')
    localStorage.setItem('lhb.cart', JSON.stringify({ v: 1, lines: [{ editionId: '6e2a9d4b-1c7f-4b0a-8d3e-2f5c7a9b0e02', dedications: ['', ''] }] }))
    return () => (before === null ? localStorage.removeItem('lhb.cart') : localStorage.setItem('lhb.cart', before))
  },
}
