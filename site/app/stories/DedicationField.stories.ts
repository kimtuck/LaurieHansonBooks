import type { Meta, StoryObj } from '@storybook-vue/nuxt'
import { expect, userEvent, within } from 'storybook/test'
import { ref } from 'vue'
import DedicationField from '~/components/DedicationField.vue'

/**
 * The message for one copy (CHK-03, CHK-04): blank means signature only; a count of what's left; ideas; and a preview
 * in Laurie's style of hand.
 */
const meta = {
  title: 'Cart/DedicationField',
  component: DedicationField,
  tags: ['autodocs'],
  args: { label: 'Dedication', maxLength: 150, modelValue: '' },
  render: (args) => ({
    components: { DedicationField },
    setup: () => ({ args, text: ref(args.modelValue) }),
    template: '<div style="max-width: 520px"><DedicationField v-bind="args" v-model="text" /></div>',
  }),
} satisfies Meta<typeof DedicationField>

export default meta
type Story = StoryObj<typeof meta>

/** Blank: Laurie's signature only */
export const SignatureOnly: Story = {}

/** With a message, and its preview */
export const WithMessage: Story = { args: { modelValue: 'For Emma, may you always have a friend like Treasure!' } }

/** One of several copies */
export const SecondCopy: Story = { args: { label: 'Copy 2', modelValue: 'For Leo' } }

/** Over the limit: the count turns red and says by how much */
export const TooLong: Story = { args: { modelValue: 'x'.repeat(160) } }

/** Picking an idea fills in the message and shows the preview. */
export const PickAnIdea: Story = {
  play: async ({ canvasElement }) => {
    const canvas = within(canvasElement)
    await userEvent.click(canvas.getByText('Ideas for a message'))
    await userEvent.click(canvas.getByRole('button', { name: 'Happy 6th birthday, Leo! Love, Grandma and Grandpa' }))
    await expect(canvas.getByRole('textbox')).toHaveValue('Happy 6th birthday, Leo! Love, Grandma and Grandpa')
    await expect(canvas.getByLabelText('Preview')).toHaveTextContent('Happy 6th birthday, Leo!')
  },
}
