import type { Meta, StoryObj } from '@storybook-vue/nuxt'
import DefaultLayout from '~/layouts/default.vue'

/**
 * The header and footer around every page. Below 900px the menu moves to its own row; below 480px the menu spreads
 * across the width and "& schools" is hidden (still read out to screen readers).
 */
const meta = {
  title: 'Site/Layout',
  component: DefaultLayout,
  tags: ['autodocs'],
  parameters: { layout: 'fullscreen' },
  render: () => ({
    components: { DefaultLayout },
    template: `
      <DefaultLayout>
        <section class="wrap center">
          <h2>Page content goes here</h2>
          <p class="sub">The header and footer are the same on every page.</p>
        </section>
      </DefaultLayout>`,
  }),
} satisfies Meta<typeof DefaultLayout>

export default meta
type Story = StoryObj<typeof meta>

export const Desktop: Story = {}

export const Tablet: Story = { globals: { viewport: { value: 'tablet' } } }

export const Phone: Story = { globals: { viewport: { value: 'phone' } } }

export const SmallPhone: Story = { globals: { viewport: { value: 'small' } } }
