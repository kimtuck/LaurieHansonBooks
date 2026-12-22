import type { Meta, StoryObj } from '@storybook-vue/nuxt'
import { ref } from 'vue'
import CheckoutForm from '~/components/CheckoutForm.vue'
import type { CheckoutDetails } from '#shared/checkout'

/** The buyer's details on one short form (CHK-02), with the newsletter box unchecked (CHK-13). */
const blank: CheckoutDetails = { email: '', name: '', phone: '', ship: { name: '', line1: '', line2: '', city: '', state: '', postal: '' }, marketingOptIn: false }
const filled: CheckoutDetails = {
  email: 'sam@example.com',
  name: 'Sam Buyer',
  phone: '',
  ship: { name: 'Emma Reader', line1: '1 Main St', line2: 'Apt 2', city: 'Ramsey', state: 'MN', postal: '55303' },
  marketingOptIn: false,
}

const meta = {
  title: 'Checkout/CheckoutForm',
  component: CheckoutForm,
  tags: ['autodocs'],
  args: { modelValue: blank, errors: {} },
  render: (args) => ({
    components: { CheckoutForm },
    setup: () => ({ args, details: ref(JSON.parse(JSON.stringify(args.modelValue)) as CheckoutDetails) }),
    template: '<div style="max-width: 640px"><CheckoutForm v-model="details" :errors="args.errors" /></div>',
  }),
} satisfies Meta<typeof CheckoutForm>

export default meta
type Story = StoryObj<typeof meta>

export const Empty: Story = {}

export const Filled: Story = { args: { modelValue: filled } }

/** What the check found, beside each field */
export const WithErrors: Story = {
  args: {
    modelValue: { ...blank, email: 'sam-at-example' },
    errors: {
      email: 'Please enter a whole email address, like name@example.com.',
      name: 'Please enter your name.',
      'ship.line1': 'Please enter the street address.',
      'ship.postal': 'Please enter a 5-digit ZIP code.',
    },
  },
}

export const Phone: Story = { args: { modelValue: filled }, globals: { viewport: { value: 'phone' } } }
