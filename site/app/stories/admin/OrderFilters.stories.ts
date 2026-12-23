import type { Meta, StoryObj } from '@storybook-vue/nuxt'
import OrderFilters from '~/components/admin/OrderFilters.vue'

/** Search and filters above the order list */
const meta = {
  title: 'Admin/OrderFilters',
  component: OrderFilters,
  tags: ['autodocs'],
  args: {
    modelValue: { q: '', book: '', from: '', to: '', dedication: false },
    books: [{ slug: 'treasures-gift', title: "Treasure's Gift" }, { slug: 'cara-nose-it-all', title: 'Cara Nose It All' }],
  },
} satisfies Meta<typeof OrderFilters>

export default meta
type Story = StoryObj<typeof meta>

export const Empty: Story = {}
export const Filtered: Story = { args: { modelValue: { q: 'Emma', book: 'treasures-gift', from: '2026-12-01', to: '', dedication: true } } }
