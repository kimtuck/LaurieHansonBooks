import type { Meta, StoryObj } from '@storybook-vue/nuxt'
import DedicationEditor from '~/components/admin/DedicationEditor.vue'

/** Correcting one copy's dedication before it is signed */
const meta = {
  title: 'Admin/DedicationEditor',
  component: DedicationEditor,
  tags: ['autodocs'],
  args: { itemId: 'a1', dedication: 'For Ema, may you always have a friend like Treasure!' },
} satisfies Meta<typeof DedicationEditor>

export default meta
type Story = StoryObj<typeof meta>

export const Default: Story = {}
export const SignatureOnly: Story = { args: { dedication: '' } }
export const Refused: Story = { args: { error: 'This copy has shipped, so its dedication can no longer change.' } }
