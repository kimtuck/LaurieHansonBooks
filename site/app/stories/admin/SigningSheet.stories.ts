import type { Meta, StoryObj } from '@storybook-vue/nuxt'
import SigningSheet from '~/components/admin/SigningSheet.vue'
import { signingCopies } from './fixtures'

/** Copies waiting to be signed, by book, with each dedication written large */
const meta = {
  title: 'Admin/SigningSheet',
  component: SigningSheet,
  tags: ['autodocs'],
  args: { copies: signingCopies, selectable: true, selected: [] },
} satisfies Meta<typeof SigningSheet>

export default meta
type Story = StoryObj<typeof meta>

export const Default: Story = {}
export const ParcelTicked: Story = { args: { selected: [signingCopies[0]!.shipmentId] } }
export const NothingToSign: Story = { args: { copies: [] } }
