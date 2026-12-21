import { describe, expect, it } from 'vitest'
import { DIRECT, attributeSource, deviceType, withoutTrackingParams } from '#shared/analytics/source'

const SITE = 'lauriehansonbooks.com'
const at = (query = '') => new URL(`https://${SITE}/books/treasures-gift${query}`)

describe('attributeSource', () => {
  it('uses our tags first, in lowercase', () => {
    expect(attributeSource(at('?utm_source=Newsletter&utm_medium=Email&utm_campaign=Cara-Preorder'), 'https://www.google.com/', SITE)).toEqual({
      source: 'newsletter',
      medium: 'email',
      campaign: 'cara-preorder',
    })
  })

  it('marks a tag without a medium as unknown', () => {
    expect(attributeSource(at('?utm_source=facebook'), '', SITE)).toEqual({ source: 'facebook', medium: 'unknown', campaign: null })
  })

  it('recognizes ad clicks without tags', () => {
    expect(attributeSource(at('?gclid=abc'), '', SITE)).toEqual({ source: 'google', medium: 'cpc', campaign: null })
    expect(attributeSource(at('?fbclid=abc'), '', SITE)).toEqual({ source: 'facebook', medium: 'social', campaign: null })
  })

  it.each([
    ['https://www.google.com/', 'google'],
    ['https://www.google.co.uk/', 'google'],
    ['https://www.bing.com/search?q=golden+retriever+book', 'bing'],
    ['https://duckduckgo.com/', 'duckduckgo'],
  ])('treats %s as a search engine', (referrer, source) => {
    expect(attributeSource(at(), referrer, SITE)).toEqual({ source, medium: 'search', campaign: null })
  })

  it('keeps only the website name of another referring site', () => {
    expect(attributeSource(at(), 'https://www.goldenretrieverclub.org/links/books?id=9', SITE)).toEqual({
      source: 'goldenretrieverclub.org',
      medium: 'referral',
      campaign: null,
    })
  })

  it('is direct with no referrer, an unreadable one, or our own site', () => {
    expect(attributeSource(at(), '', SITE)).toEqual(DIRECT)
    expect(attributeSource(at(), 'not a url', SITE)).toEqual(DIRECT)
    expect(attributeSource(at(), `https://www.${SITE}/about`, SITE)).toEqual(DIRECT)
  })

  it('limits labels to 100 characters', () => {
    const long = 'x'.repeat(300)
    expect(attributeSource(at(`?utm_source=${long}`), '', SITE).source).toHaveLength(100)
  })
})

describe('withoutTrackingParams', () => {
  it('removes tags and click IDs but keeps other parameters and the hash', () => {
    expect(withoutTrackingParams(at('?utm_source=a&utm_medium=b&gclid=c&keep=1#notify'))).toBe('/books/treasures-gift?keep=1#notify')
  })

  it('removes extra named parameters', () => {
    expect(withoutTrackingParams(at('?lhb-device=ours'), ['lhb-device'])).toBe('/books/treasures-gift')
  })

  it('returns null when there is nothing to remove', () => {
    expect(withoutTrackingParams(at('?keep=1'))).toBeNull()
  })
})

describe('deviceType', () => {
  it.each([
    [390, 'phone'],
    [639, 'phone'],
    [640, 'tablet'],
    [1023, 'tablet'],
    [1024, 'desktop'],
  ])('%i px is a %s', (width, device) => {
    expect(deviceType(width)).toBe(device)
  })
})
