import type { Meta, StoryObj } from '@storybook-vue/nuxt'
import SignInForm from '~/components/admin/SignInForm.vue'

/**
 * Staff sign-in: password, then the code from an authenticator app, with a one-time set-up step. Storybook has no
 * server, so submitting shows the error message.
 */
const qr = `data:image/svg+xml;utf-8,${encodeURIComponent('<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 10 10"><rect width="10" height="10" fill="#fff"/><rect x="1" y="1" width="3" height="3"/><rect x="6" y="1" width="3" height="3"/><rect x="1" y="6" width="3" height="3"/><rect x="6" y="6" width="1" height="1"/></svg>')}`

const meta = {
  title: 'Admin/SignInForm',
  component: SignInForm,
  tags: ['autodocs'],
  decorators: [() => ({ template: '<div class="adm"><story /></div>' })],
} satisfies Meta<typeof SignInForm>

export default meta
type Story = StoryObj<typeof meta>

export const Password: Story = {}
export const Code: Story = { args: { step: 'verify' } }
export const SetUpAuthenticator: Story = { args: { step: 'enroll', enrollment: { factorId: 'f', qrCode: qr, secret: 'JBSWY3DPEHPK3PXP' } } }
