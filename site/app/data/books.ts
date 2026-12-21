/**
 * Display details that stay in code, keyed by the book's slug, because the book editor is postponed
 * (TECHNICAL_DESIGN §4). Titles, prices and availability come from the database through useCatalog().
 */

/** CSS custom property for each book's bar on the age guide */
const colors: Record<string, string> = {
  'good-girl-karma': 'var(--green)',
  'treasures-gift': 'var(--sky)',
  'cara-nose-it-all': 'var(--navy)',
}

export const bookColor = (slug: string) => colors[slug] ?? 'var(--amber)'
