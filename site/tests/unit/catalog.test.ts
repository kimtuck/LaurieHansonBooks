import { describe, expect, it } from 'vitest'
import {
  ageLabel,
  currentPriceCents,
  expectedLabel,
  formatCents,
  isPreorder,
  paragraphs,
  pickPrintEdition,
  toCatalogBooks,
  type BookRow,
  type EditionRow,
} from '#shared/catalog'
import { loadCatalog, snapshotBooks } from '../../server/utils/catalog'
import { StoreConfigError, createMemoryStore, selectStore, type Store } from '../../server/utils/store'

const edition = (overrides: Partial<EditionRow>): EditionRow => ({
  id: 'e1',
  format: 'softcover',
  availability: 'available',
  price_cents: 500,
  preorder_price_cents: null,
  list_price_cents: 1395,
  isbn: null,
  binding: null,
  publisher: null,
  published_year: null,
  dimensions: null,
  retail_links: null,
  ...overrides,
})

const row = (overrides: Partial<BookRow>): BookRow => ({
  slug: 'a-book',
  title: 'A Book',
  age_from: 2,
  age_to: 5,
  stage_label: 'read aloud',
  blurb: 'Blurb',
  description: null,
  story_type: null,
  award: null,
  illustrator: null,
  page_count: null,
  sort_order: 0,
  expected_release: null,
  seo_title: null,
  seo_description: null,
  editions: [edition({})],
  ...overrides,
})

describe('formatting', () => {
  it.each([
    [500, '$5.00'],
    [1595, '$15.95'],
    [5, '$0.05'],
    [123456, '$1,234.56'],
  ])('%i cents is %s', (cents, text) => expect(formatCents(cents)).toBe(text))

  it('shows only the month of an expected date', () => {
    expect(expectedLabel('2027-03-01')).toBe('March 2027')
    expect(expectedLabel(null)).toBeNull()
    expect(expectedLabel('soon')).toBeNull()
  })
})

describe('pickPrintEdition', () => {
  it('never picks an e-book or a retired edition', () => {
    expect(pickPrintEdition([edition({ format: 'ebook' }), edition({ format: 'hardcover', availability: 'retired' })])).toBeNull()
  })

  it('prefers an available edition to a pre-order', () => {
    const picked = pickPrintEdition([edition({ id: 'pre', format: 'hardcover', availability: 'preorder' }), edition({ id: 'now' })])
    expect(picked?.id).toBe('now')
  })

  it('returns null without editions', () => expect(pickPrintEdition(null)).toBeNull())
})

describe('prices', () => {
  it('charges the pre-order price while on pre-order', () => {
    const [book] = toCatalogBooks([row({ editions: [edition({ availability: 'preorder', price_cents: 1795, preorder_price_cents: 1595 })] })])
    expect(isPreorder(book!)).toBe(true)
    expect(currentPriceCents(book!)).toBe(1595)
  })

  it('charges the price once available', () => {
    const [book] = toCatalogBooks([row({ editions: [edition({ price_cents: 1795, preorder_price_cents: 1595 })] })])
    expect(currentPriceCents(book!)).toBe(1795)
  })

  it('has no price while only coming soon, or without a print edition', () => {
    expect(currentPriceCents(toCatalogBooks([row({ editions: [edition({ availability: 'coming_soon' })] })])[0]!)).toBeNull()
    expect(currentPriceCents(toCatalogBooks([row({ editions: [] })])[0]!)).toBeNull()
  })
})

describe('toCatalogBooks', () => {
  it('orders books by sort order, then title', () => {
    const books = toCatalogBooks([row({ slug: 'c', title: 'C', sort_order: 2 }), row({ slug: 'b', title: 'B', sort_order: 1 }), row({ slug: 'a', title: 'A', sort_order: 1 })])
    expect(books.map((b) => b.slug)).toEqual(['a', 'b', 'c'])
  })
})

describe('retail links', () => {
  const link = (seller: string, sort_order = 0) => ({ seller, label: seller, url: `https://example.com/${seller}`, sort_order })

  it('gathers links from every edition, in display order, with the edition they belong to', () => {
    const [book] = toCatalogBooks([
      row({
        editions: [
          edition({ id: 'print', retail_links: [link('library', 20), link('amazon', 10)] }),
          edition({ id: 'ebook', format: 'ebook', retail_links: [link('kindle', 15)] }),
        ],
      }),
    ])
    expect(book!.links.map((l) => [l.seller, l.editionId])).toEqual([['amazon', 'print'], ['kindle', 'ebook'], ['library', 'print']])
  })

  it('leaves out the links of a retired edition', () => {
    const [book] = toCatalogBooks([row({ editions: [edition({ availability: 'retired', retail_links: [link('amazon')] })] })])
    expect(book!.links).toEqual([])
  })
})

describe('labels and text', () => {
  it('says the age and the way it is read', () => {
    expect(ageLabel(toCatalogBooks([row({})])[0]!)).toBe('Ages 2–5: read aloud')
  })

  it('splits the description into paragraphs, or falls back to the blurb', () => {
    expect(paragraphs(toCatalogBooks([row({ description: 'One.\n\n  Two.\n \nThree.' })])[0]!)).toEqual(['One.', 'Two.', 'Three.'])
    expect(paragraphs(toCatalogBooks([row({})])[0]!)).toEqual(['Blurb'])
  })
})

describe('snapshot', () => {
  it('holds the three books with their prices', () => {
    const books = snapshotBooks()
    expect(books.map((b) => [b.slug, currentPriceCents(b), b.print?.listPriceCents])).toEqual([
      ['good-girl-karma', 500, 1395],
      ['treasures-gift', 500, 1695],
      ['cara-nose-it-all', 1595, 1795],
    ])
  })
})

describe('loadCatalog', () => {
  const failing = (loadCatalog: Store['loadCatalog']): Store => ({
    kind: 'supabase',
    loadCatalog,
    insertEvents: async () => 0,
    saveSignup: async () => ({ id: 'x', synced: false, attempts: 0 }),
    recordSignupSync: async () => {},
  })

  it('uses the database when it answers', async () => {
    const store = createMemoryStore(toCatalogBooks([row({})]))
    const catalog = await loadCatalog(() => store)
    expect(catalog).toMatchObject({ source: 'database', books: [{ slug: 'a-book' }] })
  })

  it('falls back to the snapshot when the database fails', async () => {
    const errors: unknown[] = []
    const catalog = await loadCatalog(() => failing(async () => Promise.reject(new Error('paused'))), { onFallback: (e) => errors.push(e) })
    expect(catalog.source).toBe('snapshot')
    expect(catalog.books).toHaveLength(3)
    expect(errors).toHaveLength(1)
  })

  it('falls back after the timeout and cancels the request', async () => {
    let signal: AbortSignal | undefined
    const slow = failing((s) => {
      signal = s
      return new Promise(() => {})
    })
    const started = Date.now()
    const catalog = await loadCatalog(() => slow, { timeoutMs: 50 })
    expect(catalog.source).toBe('snapshot')
    expect(Date.now() - started).toBeLessThan(1000)
    expect(signal?.aborted).toBe(true)
  })

  it('falls back when the store is not configured', async () => {
    const catalog = await loadCatalog(() => {
      throw new StoreConfigError('missing')
    })
    expect(catalog.source).toBe('snapshot')
  })
})

describe('selectStore', () => {
  const local = { dev: true, onNetlify: false }
  const netlify = { dev: false, onNetlify: true }

  it('uses memory on a developer machine without a database', () => {
    expect(selectStore({}, local).kind).toBe('memory')
  })

  it('uses Supabase when it is configured', () => {
    expect(selectStore({ supabaseUrl: 'http://127.0.0.1:54321', supabaseSecretKey: 'k' }, local).kind).toBe('supabase')
  })

  it('refuses the memory store on Netlify', () => {
    expect(() => selectStore({ dataStore: 'memory' }, netlify)).toThrow(StoreConfigError)
  })

  it('refuses a built site without database settings', () => {
    expect(() => selectStore({}, { dev: false, onNetlify: false })).toThrow(StoreConfigError)
    expect(() => selectStore({ supabaseUrl: 'x' }, netlify)).toThrow(StoreConfigError)
  })

  it('memory store ignores an event saved twice', async () => {
    const store = createMemoryStore([])
    const rowFor = (id: string) => ({ id }) as never
    expect(await store.insertEvents([rowFor('1'), rowFor('2')])).toBe(2)
    expect(await store.insertEvents([rowFor('2'), rowFor('3'), rowFor('3')])).toBe(1)
    expect(store.events).toHaveLength(3)
  })
})
