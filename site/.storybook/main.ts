import type { StorybookConfig } from '@storybook-vue/nuxt'

/**
 * Storybook for the site's components (`npm run storybook`). The Nuxt framework loads the app's configuration, so
 * auto-imports, NuxtLink and the global CSS and fonts from nuxt.config.ts work as they do on the site.
 */
const config: StorybookConfig = {
  stories: ['../app/**/*.stories.ts'],
  addons: ['@storybook/addon-docs', '@storybook/addon-a11y'],
  framework: { name: '@storybook-vue/nuxt', options: {} },
  core: { disableTelemetry: true },
}

export default config
