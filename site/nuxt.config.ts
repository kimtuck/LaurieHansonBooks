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
  nitro: {
    prerender: {
      // The page links to planned pages that don't exist yet, so list finished routes here
      // instead of crawling. Switch crawlLinks on once the rest of the site map is built.
      crawlLinks: false,
      routes: ['/'],
    },
  },
})
