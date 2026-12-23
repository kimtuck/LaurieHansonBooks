import type { Meta, StoryObj } from '@storybook-vue/nuxt'
import OrderSummary from '~/components/OrderSummary.vue'
import { mixedCart, quoteOf } from './orders'
import { treasure } from './books'

/** Book total, shipping, tax and grand total, before payment (CHK-05). */
const summary = (q: typeof mixedCart) => ({ booksCents: q.booksCents, shippingCents: q.shippingCents, taxCents: q.taxCents, totalCents: q.totalCents, copies: q.copies })

const meta = {
  title: 'Cart/OrderSummary',
  component: OrderSummary,
  tags: ['autodocs'],
  args: summary(mixedCart),
  parameters: { backgrounds: { value: 'white' } },
  decorators: [() => ({ template: '<div style="max-width: 340px"><story /></div>' })],
} satisfies Meta<typeof OrderSummary>

export default meta
type Story = StoryObj<typeof meta>

/** In the cart: tax waits for the address */
export const BeforeTax: Story = {}

/** At checkout, shipping to Minnesota */
export const WithTax: Story = { args: summary(quoteOf([{ book: treasure, dedications: ['', ''] }], 'MN')) }

/** A state with no sales tax */
export const NoTax: Story = { args: summary(quoteOf([{ book: treasure, dedications: [''] }], 'OR')) }
