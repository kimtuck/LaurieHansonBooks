import type { Meta, StoryObj } from '@storybook-vue/nuxt'
import ContentPage from '~/components/ContentPage.vue'

/** The frame for a page of reading: About, Signed copies, Shipping and returns, Privacy. */
const meta = {
  title: 'Site/ContentPage',
  component: ContentPage,
  tags: ['autodocs'],
  args: { title: 'Signed copies', kicker: "Your message, in Laurie's hand", lead: 'Every book bought on this site is signed by Laurie herself.' },
  render: (args) => ({
    components: { ContentPage },
    setup: () => ({ args }),
    template: `<ContentPage v-bind="args">
      <h2>How it works</h2>
      <p>Add books to your cart, write your message, and Laurie signs each copy by hand.</p>
      <div class="card"><p><strong>A card</strong> for a call to action.</p></div>
    </ContentPage>`,
  }),
} satisfies Meta<typeof ContentPage>

export default meta
type Story = StoryObj<typeof meta>

export const WithKicker: Story = {}

export const TitleOnly: Story = { args: { kicker: undefined, lead: undefined, title: 'Privacy' } }

export const Phone: Story = { globals: { viewport: { value: 'phone' } } }
