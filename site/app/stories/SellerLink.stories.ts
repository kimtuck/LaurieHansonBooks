import type { Meta, StoryObj } from '@storybook-vue/nuxt'
import SellerLink from '~/components/SellerLink.vue'
import { treasure, treasureWithLibrary } from './books'

/**
 * A link to another seller or a library catalog (CH-02 to CH-04). It opens in a new tab, and screen readers hear
 * the book and "opens in a new tab". On the site each click is recorded as an `outbound_click`; Storybook leaves
 * analytics out.
 */
const meta = {
  title: 'Books/SellerLink',
  component: SellerLink,
  tags: ['autodocs'],
  args: { link: treasure.links[0]!, book: treasure.slug, title: treasure.title },
} satisfies Meta<typeof SellerLink>

export default meta
type Story = StoryObj<typeof meta>

export const Amazon: Story = {}

export const LibraryCatalog: Story = { args: { link: treasureWithLibrary.links.find((l) => l.seller === 'library')! } }

/** The text can be replaced, keeping the hidden "opens in a new tab". */
export const CustomText: Story = {
  render: (args) => ({
    components: { SellerLink },
    setup: () => ({ args }),
    template: '<SellerLink v-bind="args">Buy it on Amazon</SellerLink>',
  }),
}
