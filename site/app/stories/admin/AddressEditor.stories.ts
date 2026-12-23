import type { Meta, StoryObj } from '@storybook-vue/nuxt'
import AddressEditor from '~/components/admin/AddressEditor.vue'
import { slip } from './fixtures'

/** Correcting a shipping address before it ships */
const meta = {
  title: 'Admin/AddressEditor',
  component: AddressEditor,
  tags: ['autodocs'],
  args: { address: slip.ship },
} satisfies Meta<typeof AddressEditor>

export default meta
type Story = StoryObj<typeof meta>

export const Default: Story = {}
export const WithErrors: Story = { args: { error: 'Please check the address.', fields: { postal: 'Please enter a 5-digit ZIP code.', line1: 'Please enter the street address.' } } }
