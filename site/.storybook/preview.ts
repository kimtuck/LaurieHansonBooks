import type { Preview } from '@storybook-vue/nuxt'

const preview: Preview = {
  parameters: {
    layout: 'padded',
    backgrounds: {
      options: {
        paper: { name: 'Page', value: '#fbf6ec' },
        tinted: { name: 'Tinted band', value: '#f3ead8' },
        white: { name: 'Card', value: '#ffffff' },
      },
    },
    viewport: {
      options: {
        phone: { name: 'Phone (390)', styles: { width: '390px', height: '844px' } },
        small: { name: 'Small phone (320)', styles: { width: '320px', height: '640px' } },
        tablet: { name: 'Tablet (768)', styles: { width: '768px', height: '1024px' } },
        laptop: { name: 'Laptop (1440)', styles: { width: '1440px', height: '900px' } },
      },
    },
    // Fail the accessibility panel's checks loudly rather than only listing them (NFR-10)
    a11y: { test: 'error' },
  },
  initialGlobals: {
    backgrounds: { value: 'paper' },
  },
}

export default preview
