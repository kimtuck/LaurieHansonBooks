import type { Meta, StoryObj } from '@storybook-vue/nuxt'
import { expect, userEvent, within } from 'storybook/test'
import BookChooser from '~/components/BookChooser.vue'
import { cara, catalogBooks, karma } from './books'

/**
 * "Who is this for?" (CHO-02). Choose an age; for ages where two books meet (5 and 8 today) it also asks whether
 * the child will read with someone or alone.
 */
const meta = {
  title: 'Books/BookChooser',
  component: BookChooser,
  tags: ['autodocs'],
  args: { books: catalogBooks },
  decorators: [() => ({ template: '<div style="max-width: 760px"><story /></div>' })],
} satisfies Meta<typeof BookChooser>

export default meta
type Story = StoryObj<typeof meta>

export const Default: Story = {}

export const Phone: Story = { globals: { viewport: { value: 'phone' } } }

/** One age, one book: the answer appears straight away. */
export const OneBookFits: Story = {
  play: async ({ canvasElement }) => {
    const canvas = within(canvasElement)
    await userEvent.selectOptions(canvas.getByLabelText('How old is the reader?'), '3')
    await expect(await canvas.findByRole('heading', { level: 3, name: 'Good Girl, Karma' })).toBeVisible()
  },
}

/** Age 5, where two books meet: it asks how they'll read, then answers. */
export const TwoBooksMeet: Story = {
  play: async ({ canvasElement }) => {
    const canvas = within(canvasElement)
    await userEvent.selectOptions(canvas.getByLabelText('How old is the reader?'), '5')
    await userEvent.click(await canvas.findByLabelText('On their own'))
    await expect(await canvas.findByRole('heading', { level: 3, name: "Treasure's Gift" })).toBeVisible()
  },
}

/** With a gap between books (here 2–5, then 8–18), an age in the gap gets the nearest book, and says so. */
export const AgeInAGap: Story = {
  args: { books: [karma, cara] },
  play: async ({ canvasElement }) => {
    const canvas = within(canvasElement)
    await userEvent.selectOptions(canvas.getByLabelText('How old is the reader?'), '6')
    await expect(await canvas.findByText("None of Laurie's books is written for age 6 yet. This is the closest.")).toBeVisible()
    await expect(canvas.getByRole('heading', { level: 3, name: 'Good Girl, Karma' })).toBeVisible()
  },
}
