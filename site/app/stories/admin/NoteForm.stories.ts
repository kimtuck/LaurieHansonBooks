import type { Meta, StoryObj } from '@storybook-vue/nuxt'
import NoteForm from '~/components/admin/NoteForm.vue'

/** Adding a staff-only note to an order */
const meta = {
  title: 'Admin/NoteForm',
  component: NoteForm,
  tags: ['autodocs'],
} satisfies Meta<typeof NoteForm>

export default meta
type Story = StoryObj<typeof meta>

export const Default: Story = {}
export const Failed: Story = { args: { error: "The note couldn't be saved." } }
