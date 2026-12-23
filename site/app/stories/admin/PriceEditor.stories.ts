import type { Meta, StoryObj } from '@storybook-vue/nuxt'
import PriceEditor from '~/components/admin/PriceEditor.vue'
import { edition, preorderEdition } from './fixtures'

/** Changing one edition's prices. Type a price above the list price, or $0, to see the "are you sure?" */
const meta = {
  title: 'Admin/PriceEditor',
  component: PriceEditor,
  tags: ['autodocs'],
  args: { edition },
} satisfies Meta<typeof PriceEditor>

export default meta
type Story = StoryObj<typeof meta>

export const OnSale: Story = {}
export const PreOrder: Story = { args: { edition: preorderEdition } }
export const ServerAsksToConfirm: Story = { args: { warnings: ['The price more than doubles, from $19.95 to $49.95.'] } }
export const Saved: Story = { args: { saved: 'Saved. The site shows it now.' } }
export const Failed: Story = { args: { error: "That couldn't be saved. Please try again." } }
