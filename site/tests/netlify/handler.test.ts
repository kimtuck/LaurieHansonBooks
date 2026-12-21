import { execFileSync, execSync } from 'node:child_process'
import { readFileSync, readdirSync } from 'node:fs'
import { fileURLToPath, pathToFileURL } from 'node:url'
import { beforeAll, describe, expect, it } from 'vitest'

/**
 * Builds with Nitro's Netlify preset and calls the function Netlify itself would run, to check the cache headers that
 * keep the site fast and up (TECHNICAL_DESIGN §3). The preset adds its own headers to ours, so this is the only place
 * the combination can be seen before a deploy. Nitro reads its settings once, so each setup runs in its own process.
 */
const root = fileURLToPath(new URL('../../', import.meta.url))
const entry = pathToFileURL(`${root}.netlify/functions-internal/server/main.mjs`).href

interface Reply {
  status: number
  headers: Record<string, string>
  body: string
}

const CALLER = `
const handler = (await import(process.env.LHB_ENTRY)).default
const out = {}
for (const path of JSON.parse(process.env.LHB_PATHS)) {
  const res = await handler(new Request('https://lhb.example' + path))
  out[path] = { status: res.status, headers: Object.fromEntries(res.headers), body: (await res.text()).slice(0, 200000) }
}
process.stdout.write('@@' + JSON.stringify(out))
process.exit(0)
`

function callAll(env: Record<string, string>, paths: string[]): Record<string, Reply> {
  const output = execFileSync(process.execPath, ['--input-type=module', '-e', CALLER], {
    cwd: root,
    env: { ...process.env, ...env, LHB_ENTRY: entry, LHB_PATHS: JSON.stringify(paths) },
    encoding: 'utf8',
    stdio: ['ignore', 'pipe', 'pipe'],
    maxBuffer: 50 * 1024 * 1024,
  })
  return JSON.parse(output.slice(output.lastIndexOf('@@') + 2))
}

function build(settings: Record<string, string>) {
  execSync('npx nuxt build', { cwd: root, stdio: 'pipe', env: { ...process.env, ...settings, NITRO_PRESET: 'netlify' } })
}

/** The server code the build produced, to check a setting no reply shows. */
function builtServerCode(): string {
  const folder = `${root}.netlify/functions-internal/server`
  return readdirSync(folder, { recursive: true, encoding: 'utf8' })
    .filter((file) => file.endsWith('.mjs') && !file.includes('node_modules'))
    .map((file) => readFileSync(`${folder}/${file}`, 'utf8'))
    .join('\n')
}

beforeAll(() => build({ NUXT_SITE_ENV: 'test', NUXT_PUBLIC_SITE_INDEXABLE: 'false' }))

describe('with the database answering', () => {
  let r: Record<string, Reply>
  beforeAll(() => {
    r = callAll({ NUXT_DATA_STORE: 'memory' }, ['/', '/_payload.json', '/?utm_source=newsletter&fbclid=abc', '/books/no-such-book', '/api/catalog', '/robots.txt'])
  })

  it('caches the front page for a day, tagged for purging', () => {
    const res = r['/']!
    expect(res.status).toBe(200)
    expect(res.headers['netlify-cdn-cache-control']).toBe('public, max-age=86400, stale-while-revalidate=31536000, durable')
    expect(res.headers['cache-control']).toBe('public, max-age=0, must-revalidate')
    expect(res.headers['netlify-cache-tag']?.split(',')).toEqual(['books', 'book-good-girl-karma', 'book-treasures-gift', 'book-cara-nose-it-all'])
    expect(res.headers['netlify-vary']).toBe('query=_lhb')
    expect(res.headers['set-cookie']).toBeUndefined()
    expect(res.body).toContain('$15.95')
    expect(res.body).not.toContain('briefly unavailable')
  })

  it('tags the page data used when moving between pages the same way', () => {
    const res = r['/_payload.json']!
    expect(res.status).toBe(200)
    expect(res.headers['netlify-cache-tag']).toBe(r['/']!.headers['netlify-cache-tag'])
    expect(res.headers['netlify-cdn-cache-control']).toBe(r['/']!.headers['netlify-cdn-cache-control'])
  })

  it('shares one cached page between tagged and untagged links', () => {
    const tagged = r['/?utm_source=newsletter&fbclid=abc']!
    expect(tagged.headers['netlify-vary']).toBe('query=_lhb')
    // The shared copy must not carry one visitor's tags to the next
    expect(tagged.body.includes('fbclid')).toBe(false)
  })

  it('never caches errors', () => {
    const res = r['/books/no-such-book']!
    expect(res.status).toBe(404)
    expect(res.headers['netlify-cdn-cache-control']).toBe('no-store')
  })

  it('never caches the API', () => {
    const res = r['/api/catalog']!
    expect(res.headers['netlify-cdn-cache-control']).toBe('no-store')
    expect(res.headers['cache-control']).toBe('no-store')
  })

  it('keeps search engines out until launch', () => {
    expect(r['/']!.headers['x-robots-tag']).toBe('noindex, nofollow')
    expect(r['/robots.txt']!.body).toBe('User-agent: *\nDisallow: /\n')
  })
})

describe('with the database unreachable', () => {
  it('still serves the page from the snapshot, cached for a minute only', () => {
    const r = callAll({ NUXT_DATA_STORE: 'supabase', NUXT_SUPABASE_URL: '', NUXT_SUPABASE_SECRET_KEY: '' }, ['/', '/_payload.json'])
    for (const path of ['/', '/_payload.json']) {
      expect(r[path]!.status).toBe(200)
      expect(r[path]!.headers['netlify-cdn-cache-control']).toBe('public, max-age=60')
    }
    expect(r['/']!.body).toContain('Ordering is briefly unavailable')
    expect(r['/']!.body).toContain('$15.95')
  })
})

// netlify.toml's variables reach the build but not the running site, so these are given to the build only.
describe('once launched', () => {
  beforeAll(() => build({ NUXT_SITE_ENV: 'live', NUXT_PUBLIC_SITE_INDEXABLE: 'true' }))

  it('counts visits as live', () => {
    expect(builtServerCode()).toMatch(/["']?siteEnv["']?:\s*["']live["']/)
  })

  it('lets search engines in', () => {
    const r = callAll({ NUXT_DATA_STORE: 'memory' }, ['/', '/robots.txt'])
    expect(r['/']!.headers['x-robots-tag']).toBeUndefined()
    expect(r['/robots.txt']!.body).toContain('Disallow: /api/')
  })
})
