import type { Meta, StoryObj } from '@storybook-vue/nuxt'
import CartLineItem from '~/components/CartLineItem.vue'
import { cara, karma, treasure } from './books'
import { preorderLine, priceChangedLine, treasureLine, twoCopiesLine, unavailableLine } from './orders'

/**
 * One book in the cart (CHK-01, CHK-03, CHK-16): price, copies, and a dedication for each copy. Changes are sent to
 * the page as events; here they show in the Actions panel.
 */
const meta = {
  title: 'Cart/CartLineItem',
  component: CartLineItem,
  tags: ['autodocs'],
  args: { line: treasureLine, book: treasure, maxDedicationLength: 150, maxCopies: 10 },
  decorators: [() => ({ template: '<div style="max-width: 760px"><story /></div>' })],
} satisfies Meta<typeof CartLineItem>

export default meta
type Story = StoryObj<typeof meta>

export const OneCopy: Story = {}

/** Two copies, each with its own message */
export const TwoCopies: Story = { args: { line: twoCopiesLine } }

/** A pre-order, with the month it ships */
export const PreOrder: Story = { args: { line: preorderLine, book: cara } }

/** The price changed since it was added (CHK-16) */
export const PriceChanged: Story = { args: { line: priceChangedLine, book: karma } }

/** No longer for sale: only "Remove" is offered */
export const Unavailable: Story = { args: { line: unavailableLine, book: cara } }

/** At the copy limit, "+" is switched off */
export const AtLimit: Story = { args: { line: twoCopiesLine, maxCopies: 2 } }

export const Phone: Story = { args: { line: twoCopiesLine }, globals: { viewport: { value: 'phone' } } }
