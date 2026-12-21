import type { Meta, StoryObj } from '@storybook-vue/nuxt'
import ErrorPage from '~/error.vue'

/** Shown for an unknown address (404) and for anything that goes wrong on the server. */
const meta = {
  title: 'Site/Error page',
  component: ErrorPage,
  tags: ['autodocs'],
  parameters: { layout: 'fullscreen' },
  args: { error: { statusCode: 404, statusMessage: 'Page not found', message: '', name: 'NuxtError' } as never },
} satisfies Meta<typeof ErrorPage>

export default meta
type Story = StoryObj<typeof meta>

export const NotFound: Story = {}

export const SomethingWentWrong: Story = {
  args: { error: { statusCode: 500, statusMessage: 'Server error', message: '', name: 'NuxtError' } as never },
}
