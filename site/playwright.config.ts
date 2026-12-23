import { defineConfig, devices } from '@playwright/test'

/**
 * Journeys through the built site (`nuxt build`, Node server preset), never `nuxt dev` (TECHNICAL_DESIGN §9).
 * Two servers: one with the in-memory store, and one whose database can't be reached, to see the fallback.
 * Run `npm run build:test` first; `npm run test:e2e` does both.
 */
const PORT = 4320
const DOWN_PORT = 4321
// Headless Chrome names itself "HeadlessChrome", which the server rightly drops as a bot
const DESKTOP_UA = 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/143.0.0.0 Safari/537.36'
const server = (port: number, env: Record<string, string>) => ({
  command: 'node .output/server/index.mjs',
  url: `http://127.0.0.1:${port}/robots.txt`,
  env: { PORT: String(port), HOST: '127.0.0.1', NUXT_SITE_ENV: 'local', ...env },
  reuseExistingServer: false,
  timeout: 60_000,
})

export default defineConfig({
  testDir: 'tests/e2e',
  fullyParallel: true,
  forbidOnly: !!process.env.CI,
  retries: process.env.CI ? 1 : 0,
  reporter: process.env.CI ? [['github'], ['html', { open: 'never' }]] : 'list',
  use: {
    baseURL: `http://127.0.0.1:${PORT}`,
    // Locally, the installed Chrome; in CI, the Chromium that `npx playwright install` adds
    channel: process.env.CI ? undefined : 'chrome',
    trace: 'retain-on-failure',
  },
  projects: [
    { name: 'desktop', use: { ...devices['Desktop Chrome'], userAgent: DESKTOP_UA, channel: process.env.CI ? undefined : 'chrome' }, testIgnore: /admin-serial\.spec\.ts/ },
    { name: 'phone', use: { ...devices['Pixel 7'], channel: process.env.CI ? undefined : 'chrome' }, testMatch: /(home|books|checkout)\.spec\.ts/ },
    // Prices and reports change or count the whole shop: these run alone, once everything else has finished
    {
      name: 'back-office-serial',
      use: { ...devices['Desktop Chrome'], userAgent: DESKTOP_UA, channel: process.env.CI ? undefined : 'chrome' },
      testMatch: /admin-serial\.spec\.ts/,
      dependencies: ['desktop', 'phone'],
    },
  ],
  webServer: [
    server(PORT, { NUXT_DATA_STORE: 'memory', NUXT_PAYPAL_MODE: 'fake', NUXT_OWNER_EMAIL: 'owner@example.com' }),
    // A database address where nothing answers: every page must fall back to the snapshot
    server(DOWN_PORT, { NUXT_DATA_STORE: 'supabase', NUXT_SUPABASE_URL: 'http://127.0.0.1:9', NUXT_SUPABASE_SECRET_KEY: 'unused' }),
  ],
})

export const DOWN_URL = `http://127.0.0.1:${DOWN_PORT}`
