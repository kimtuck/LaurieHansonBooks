import type { Meta, StoryObj } from '@storybook-vue/nuxt'
import { expect, userEvent, within } from 'storybook/test'
import ContactForm from '~/components/ContactForm.vue'

/**
 * A message to Laurie (PG-04, LIB-03). Sending needs the site's server, so in Storybook the form shows its states and
 * its checks but doesn't send.
 */
const meta = {
  title: 'Site/ContactForm',
  component: ContactForm,
  tags: ['autodocs'],
  decorators: [() => ({ template: '<div style="max-width: 640px"><story /></div>' })],
} satisfies Meta<typeof ContactForm>

export default meta
type Story = StoryObj<typeof meta>

/** On the contact page */
export const General: Story = {}

/** On the libraries page: bulk orders, with a field for the school or library */
export const BulkOrder: Story = { args: { type: 'bulk' } }

export const Phone: Story = { globals: { viewport: { value: 'phone' } } }

/** Sending with nothing filled in points out each missing field. */
export const MissingFields: Story = {
  play: async ({ canvasElement }) => {
    const canvas = within(canvasElement)
    await userEvent.click(canvas.getByRole('button', { name: 'Send message' }))
    await expect(await canvas.findByText('Please enter your name.')).toBeVisible()
    await expect(canvas.getByText('Please write your message.')).toBeVisible()
    await expect(canvas.getByLabelText('Your name')).toHaveAttribute('aria-invalid', 'true')
  },
}
