/** Book details for the storefront. The back office will own this data later (PRD BO-30, BO-31). */
export interface Book {
  slug: string
  title: string
  ages: { from: number; to: number }
  stage: string
  award?: string
  blurb: string
  status: 'available' | 'preorder'
  price?: number
  listPrice?: number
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
      'Short, sunny scenes of all the good things Karma does, with a soft watercolor picture on every page. Softcover, 15 illustrated pages.',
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
    color: 'var(--navy)',
  },
]

export const ageRange = (book: Book) => `${book.ages.from}–${book.ages.to}`
export const formatPrice = (amount: number) => `$${amount.toFixed(2)}`
