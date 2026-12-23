import type { Meta, StoryObj } from '@storybook-vue/nuxt'
import { expect, fn, userEvent, within } from 'storybook/test'
import PayPalButtons from '~/components/PayPalButtons.vue'

/**
 * How the buyer pays (CHK-06). The real buttons come from PayPal and need its client ID; Storybook shows the stand-in
 * used by the tests and on a developer's machine, which runs the same steps without PayPal.
 */
const meta = {
  title: 'Checkout/PayPalButtons',
  component: PayPalButtons,
  tags: ['autodocs'],
  args: {
    payment: { mode: 'fake', clientId: null },
    validate: fn(() => true),
    createOrder: fn(async () => 'FAKE-ORDER'),
    approve: fn(async () => 'done' as const),
    cancel: fn(),
    fail: fn(),
  },
  decorators: [() => ({ template: '<div style="max-width: 340px"><story /></div>' })],
} satisfies Meta<typeof PayPalButtons>

export default meta
type Story = StoryObj<typeof meta>

/** Pressing Pay checks the form, creates the order, then captures it. */
export const TestMode: Story = {
  play: async ({ canvasElement, args }) => {
    await userEvent.click(within(canvasElement).getByRole('button', { name: 'Pay with test PayPal' }))
    await expect(args.validate).toHaveBeenCalled()
    await expect(args.createOrder).toHaveBeenCalled()
    await expect(args.approve).toHaveBeenCalledWith('FAKE-ORDER')
  },
}

/** A form that isn't ready stops everything before PayPal is asked. */
export const FormNotReady: Story = {
  args: { validate: fn(() => false) },
  play: async ({ canvasElement, args }) => {
    await userEvent.click(within(canvasElement).getByRole('button', { name: 'Pay with test PayPal' }))
    await expect(args.createOrder).not.toHaveBeenCalled()
  },
}
