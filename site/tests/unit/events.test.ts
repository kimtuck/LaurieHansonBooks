import { describe, expect, it } from 'vitest'
import { isBotRequest, isFromOurSite, parseEventBatch, toEventRows } from '../../server/utils/events'
import { MAX_EVENTS_BODY_BYTES, MAX_EVENTS_PER_REQUEST, type BrowserEvent } from '#shared/analytics/events'

const CHROME = 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/143.0.0.0 Safari/537.36'

const event = (overrides: Partial<BrowserEvent> = {}): BrowserEvent => ({
  id: 'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa',
  name: 'page_view',
  visitId: 'bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb',
  page: '/',
  device: 'desktop',
  source: 'direct',
  medium: 'none',
  campaign: null,
  firstSource: 'direct',
  firstMedium: 'none',
  firstCampaign: null,
  test: false,
  ...overrides,
})
const body = (...events: unknown[]) => JSON.stringify({ events })

describe('parseEventBatch', () => {
  it('accepts a valid page view', () => {
    const result = parseEventBatch(body(event()))
    expect(result).toMatchObject({ ok: true, events: [{ name: 'page_view', page: '/' }] })
  })

  it('accepts the stage 2 events with their details', () => {
    const result = parseEventBatch(
      body(
        event({ name: 'book_view', book: 'cara-nose-it-all' }),
        event({ id: 'cccccccc-cccc-4ccc-8ccc-cccccccccccc', name: 'outbound_click', book: 'treasures-gift', destination: 'amazon' }),
      ),
    )
    expect(result.ok).toBe(true)
  })

  it.each([
    ['an empty body', ''],
    ['something that is not JSON', '{nope'],
    ['no events', body()],
    ['an unknown event name', body(event({ name: 'paid' as never }))],
    ['a server-only event', body(event({ name: 'begin_checkout' as never }))],
    ['a bad visit ID', body(event({ visitId: '123' }))],
    ['a page that is a full address', body(event({ page: 'https://evil.example/' }))],
    ['a bad book slug', body(event({ book: 'Not A Slug!' }))],
    ['an unknown device', body(event({ device: 'fridge' as never }))],
    ['a negative value', body(event({ valueCents: -1 }))],
    ['too many props', body(event({ props: Object.fromEntries(Array.from({ length: 11 }, (_, i) => [`k${i}`, i])) }))],
  ])('refuses %s', (_label, input) => {
    expect(parseEventBatch(input)).toMatchObject({ ok: false, status: 400 })
  })

  it(`refuses more than ${MAX_EVENTS_PER_REQUEST} events at once`, () => {
    const many = Array.from({ length: MAX_EVENTS_PER_REQUEST + 1 }, (_, i) => event({ id: `aaaaaaaa-aaaa-4aaa-8aaa-${String(i).padStart(12, '0')}` }))
    expect(parseEventBatch(JSON.stringify({ events: many })).ok).toBe(false)
  })

  it(`refuses bodies over ${MAX_EVENTS_BODY_BYTES} bytes`, () => {
    expect(parseEventBatch(body(event({ destination: 'x'.repeat(MAX_EVENTS_BODY_BYTES) })))).toMatchObject({ ok: false, status: 413 })
  })
})

describe('toEventRows', () => {
  const now = new Date('2026-12-20T15:00:00Z')

  it('uses the server time and lowercases labels', () => {
    const parsed = parseEventBatch(body(event({ source: 'Google', medium: 'Search' })))
    if (!parsed.ok) throw new Error('should parse')
    const [row] = toEventRows(parsed.events, now, false)
    expect(row).toMatchObject({ occurred_at: '2026-12-20T15:00:00.000Z', source: 'google', medium: 'search', schema_version: 1, test: false, book: null, props: {} })
  })

  it('marks every event as test away from the live site', () => {
    const parsed = parseEventBatch(body(event()))
    if (!parsed.ok) throw new Error('should parse')
    expect(toEventRows(parsed.events, now, true)[0]!.test).toBe(true)
  })

  it('keeps the test mark from our own devices on the live site', () => {
    const parsed = parseEventBatch(body(event({ test: true })))
    if (!parsed.ok) throw new Error('should parse')
    expect(toEventRows(parsed.events, now, false)[0]!.test).toBe(true)
  })
})

describe('isFromOurSite', () => {
  it('accepts same-origin requests', () => {
    expect(isFromOurSite({ secFetchSite: 'same-origin', host: 'lauriehansonbooks.com' })).toBe(true)
  })

  it.each(['cross-site', 'same-site', 'none'])('refuses Sec-Fetch-Site: %s', (secFetchSite) => {
    expect(isFromOurSite({ secFetchSite, origin: 'https://lauriehansonbooks.com', host: 'lauriehansonbooks.com' })).toBe(false)
  })

  it('falls back to comparing Origin with Host', () => {
    expect(isFromOurSite({ origin: 'https://lauriehansonbooks.com', host: 'lauriehansonbooks.com' })).toBe(true)
    expect(isFromOurSite({ origin: 'https://evil.example', host: 'lauriehansonbooks.com' })).toBe(false)
  })

  it('refuses requests with neither header', () => {
    expect(isFromOurSite({ host: 'lauriehansonbooks.com' })).toBe(false)
  })
})

describe('isBotRequest', () => {
  it('lets a normal browser through', () => expect(isBotRequest(CHROME)).toBe(false))
  it.each([
    'Mozilla/5.0 (compatible; Googlebot/2.1; +http://www.google.com/bot.html)',
    'curl/8.5.0',
    'python-requests/2.32',
    '',
  ])('drops %j', (ua) => expect(isBotRequest(ua)).toBe(true))
  it('drops a missing user agent', () => expect(isBotRequest(null)).toBe(true))
})
