import { CACHE_VARY, NO_STORE } from './shared/cache'

/** Pages produced by the server and kept in Netlify's cache for up to a day; a purge refreshes them sooner (TECHNICAL_DESIGN §3). */
const cached = { isr: 86400, headers: { 'Netlify-Vary': CACHE_VARY } } as const
const neverCached = { headers: { 'cache-control': NO_STORE, 'netlify-cdn-cache-control': NO_STORE } } as const

export default defineNuxtConfig({
  compatibilityDate: '2026-12-01',
  telemetry: false,
  css: [
    '@fontsource-variable/fraunces/opsz.css',
    '@fontsource-variable/nunito-sans',
    '@fontsource-variable/caveat',
    '~/assets/css/main.css',
  ],
  app: {
    head: {
      htmlAttrs: { lang: 'en' },
      link: [{ rel: 'icon', href: '/favicon.ico' }],
    },
  },
  /**
   * Set with NUXT_* environment variables (see .env.example). Only `public` reaches the browser:
   * the site's address and, from stage 3, the PayPal client ID.
   *
   * Netlify gives the variables in netlify.toml to the build only, not to the running site. So the two set there
   * (siteEnv, siteIndexable) are read here and built in. Never do that with a key: keys are read when the site runs.
   */
  runtimeConfig: {
    /** 'supabase' or 'memory'. Empty: Supabase when configured, otherwise memory on a developer's machine. */
    dataStore: '',
    supabaseUrl: '',
    supabaseSecretKey: '',
    /** MailerLite API key, and the group IDs for each signup interest as JSON (server/utils/mailerlite.ts) */
    mailerliteApiKey: '',
    mailerliteGroups: '',
    /** 'local', 'test' or 'live'. Events from anything but live are marked as test. */
    siteEnv: process.env.NUXT_SITE_ENV || 'local',
    public: {
      siteUrl: '',
      /** Becomes true at launch (LCH). Until then search engines are told to stay out. */
      siteIndexable: process.env.NUXT_PUBLIC_SITE_INDEXABLE === 'true',
    },
  },
  routeRules: {
    '/': cached,
    '/books': cached,
    '/books/**': cached,
    '/about': cached,
    '/signed-copies': cached,
    '/libraries-and-schools': cached,
    '/shipping-returns': cached,
    '/privacy': cached,
    '/contact': cached,
    '/signed-up': cached,
    '/cart': cached,
    '/checkout': { ssr: false, ...neverCached },
    '/order/**': { ssr: false, ...neverCached },
    '/admin/**': { ssr: false, headers: { ...neverCached.headers, 'x-robots-tag': 'noindex' } },
    '/api/**': neverCached,
  },
  typescript: {
    tsConfig: { compilerOptions: { resolveJsonModule: true } },
  },
  hooks: {
    // Storybook loads this configuration too; leave analytics out there, since it has no /api/events to send to
    'app:resolve'(app) {
      if (process.env.STORYBOOK === 'true') app.plugins = app.plugins.filter((p) => !p.src.includes('analytics.client'))
    },
  },
})
