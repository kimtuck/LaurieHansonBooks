/** Book details for the storefront. The back office will own this data later (PRD BO-30, BO-31). */
export interface Book {
  slug: string
  title: string
  ages: { from: number; to: number }
  stage: string
  award?: string
  illustrator?: string
  blurb: string
  status: 'available' | 'preorder'
  /** What the buyer pays now; for a pre-order book, the pre-order price */
  price?: number
  listPrice?: number
  /** When a pre-order book is expected, e.g. 'March 2027' */
  expected?: string
  /** CSS custom property for the book's bar on the age guide */
  color: string
}

export const books: Book[] = [
  {
    slug: 'good-girl-karma',
    title: 'Good Girl, Karma',
    ages: { from: 2, to: 5 },
    stage: 'read aloud',
    award: 'AKC Family Book Award',
    blurb:
      'All the good things Karma does, told with one short phrase and one soft watercolor picture at a time. Softcover, 15 illustrated pages.',
    status: 'available',
    price: 5,
    listPrice: 13.95,
    color: 'var(--green)',
  },
  {
    slug: 'treasures-gift',
    title: "Treasure's Gift",
    ages: { from: 5, to: 8 },
    stage: 'new readers',
    award: 'Purple Dragonfly Award',
    illustrator: 'Darcy Bell-Myers',
    blurb:
      'Annie moves to a new town just before her birthday. Can Treasure help her make a friend? Hardcover, 36 pages in seven chapters.',
    status: 'available',
    price: 5,
    listPrice: 16.95,
    color: 'var(--sky)',
  },
  {
    slug: 'cara-nose-it-all',
    title: 'Cara Nose It All',
    ages: { from: 8, to: 18 },
    stage: 'tweens & teens',
    blurb:
      "Laurie's first book for tweens and teens. Pre-order now and Laurie will sign your copy, with your message inside, when it's released.",
    status: 'preorder',
    // price: the pre-order price goes here once it is set (below the list price)
    listPrice: 17.95,
    expected: 'March 2027',
    color: 'var(--navy)',
  },
]

export const ageRange = (book: Book) => `${book.ages.from}–${book.ages.to}`
export const formatPrice = (amount: number) => `$${amount.toFixed(2)}`
