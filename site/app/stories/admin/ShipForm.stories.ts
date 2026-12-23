import type { Meta, StoryObj } from '@storybook-vue/nuxt'
import ShipForm from '~/components/admin/ShipForm.vue'

/** Marking parcels shipped, with a tracking number each */
const meta = {
  title: 'Admin/ShipForm',
  component: ShipForm,
  tags: ['autodocs'],
  args: { shipments: [{ id: 'a', label: 'LH-1042' }] },
} satisfies Meta<typeof ShipForm>

export default meta
type Story = StoryObj<typeof meta>

export const OneParcel: Story = {}
export const SeveralParcels: Story = { args: { shipments: [{ id: 'a', label: 'LH-1042' }, { id: 'b', label: 'LH-1043' }, { id: 'c', label: 'LH-1046' }] } }
export const Saving: Story = { args: { busy: true } }
export const Failed: Story = { args: { error: "Those couldn't be marked shipped. Please try again." } }
