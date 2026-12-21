import type { Meta, StoryObj } from '@storybook-vue/nuxt'
import SignupForm from '~/components/SignupForm.vue'

/**
 * Email signup (WEB-05, NEW-02). The address is checked before sending; MailerLite then emails a link to confirm.
 * Sending needs the site's server, so in Storybook the form shows its states but doesn't send.
 */
const meta = {
  title: 'Site/SignupForm',
  component: SignupForm,
  tags: ['autodocs'],
  args: { interest: 'newsletter' },
  decorators: [() => ({ template: '<div style="max-width: 560px"><story /></div>' })],
} satisfies Meta<typeof SignupForm>

export default meta
type Story = StoryObj<typeof meta>

/** On the front page */
export const Newsletter: Story = {}

/** "Email me when it's out", on a book that isn't out yet */
export const BookNotify: Story = { args: { interest: 'cara-nose-it-all', book: 'cara-nose-it-all', buttonLabel: 'Email me' } }

export const Phone: Story = { globals: { viewport: { value: 'phone' } } }
