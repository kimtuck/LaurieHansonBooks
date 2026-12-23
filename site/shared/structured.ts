import { currentPriceCents, type CatalogBook } from './catalog'

/** Schema.org data for the pages (SEO-07). Plain objects; the page adds them with useJsonLd. */

export const AUTHOR = { '@type': 'Person', name: 'Laurie Hanson', address: { '@type': 'PostalAddress', addressLocality: 'Ramsey', addressRegion: 'MN', addressCountry: 'US' } }

export const organization = (siteUrl: string) => ({
  '@context': 'https://schema.org',
  '@type': 'Organization',
  name: 'Laurie Hanson Books',
  url: siteUrl || undefined,
  founder: AUTHOR,
})

export const person = (siteUrl: string) => ({
  '@context': 'https://schema.org',
  ...AUTHOR,
  url: siteUrl ? `${siteUrl}/about` : undefined,
  jobTitle: "Children's author",
})

const AVAILABILITY = { available: 'https://schema.org/InStock', preorder: 'https://schema.org/PreOrder', coming_soon: 'https://schema.org/PreOrder', retired: 'https://schema.org/Discontinued' } as const

export function bookData(book: CatalogBook, siteUrl: string) {
  const url = siteUrl ? `${siteUrl}/books/${book.slug}` : undefined
  const price = currentPriceCents(book)
  const print = book.print
  return [
    {
      '@context': 'https://schema.org',
      '@type': ['Book', 'Product'],
      name: book.title,
      url,
      author: AUTHOR,
      ...(book.illustrator ? { illustrator: { '@type': 'Person', name: book.illustrator } } : {}),
      description: book.seoDescription ?? book.blurb,
      ...(print?.isbn ? { isbn: print.isbn, gtin13: print.isbn } : {}),
      ...(book.pageCount ? { numberOfPages: book.pageCount } : {}),
      ...(print?.binding ? { bookFormat: print.binding === 'Hardcover' ? 'https://schema.org/Hardcover' : 'https://schema.org/Paperback' } : {}),
      ...(book.award ? { award: book.award } : {}),
      typicalAgeRange: `${book.ageFrom}-${book.ageTo}`,
      ...(price !== null && print
        ? {
            offers: {
              '@type': 'Offer',
              url,
              price: (price / 100).toFixed(2),
              priceCurrency: 'USD',
              availability: AVAILABILITY[print.availability],
              seller: { '@type': 'Organization', name: 'Laurie Hanson Books' },
            },
          }
        : {}),
    },
    {
      '@context': 'https://schema.org',
      '@type': 'BreadcrumbList',
      itemListElement: [
        { '@type': 'ListItem', position: 1, name: 'Home', item: siteUrl ? `${siteUrl}/` : undefined },
        { '@type': 'ListItem', position: 2, name: 'Books', item: siteUrl ? `${siteUrl}/books` : undefined },
        { '@type': 'ListItem', position: 3, name: book.title },
      ],
    },
  ]
}
