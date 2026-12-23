import type { Meta, StoryObj } from '@storybook-vue/nuxt'
import AdminLayout from '~/layouts/admin.vue'

/**
 * The back office's frame: its own header and navigation, nothing from the public site, and none of it when printing.
 * Storybook has no server, so the signed-in name, Sign out button, owner-only Prices link and test-site banner (which
 * come from /api/admin/me) don't appear here.
 */
const meta = {
  title: 'Admin/Layout',
  component: AdminLayout,
  tags: ['autodocs'],
  parameters: { layout: 'fullscreen' },
  render: () => ({
    components: { AdminLayout },
    template: `
      <AdminLayout>
        <h1>Page title</h1>
        <p class="panel">Each back-office page's content goes here.</p>
      </AdminLayout>`,
  }),
} satisfies Meta<typeof AdminLayout>

export default meta
type Story = StoryObj<typeof meta>

export const Desktop: Story = {}

export const Phone: Story = { globals: { viewport: { value: 'phone' } } }
