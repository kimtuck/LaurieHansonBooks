import type { CatalogBook } from '#shared/catalog'

/** Books with real cover art in /public/images. Any other book gets the placeholder cover. */
export const COVER_ART: Record<string, 'inside-art' | 'cover'> = {
  'good-girl-karma': 'inside-art', // the real front cover isn't available yet, so this is art from inside the book
  'treasures-gift': 'cover',
}

/** Where a title should break on the placeholder, when the even split reads badly. */
const TITLE_LINES: Record<string, string[]> = {
  'cara-nose-it-all': ['Cara', 'Nose It All'],
}

/**
 * Split a title into at most three lines that are as even as possible, so it fits the placeholder cover.
 * Tries every break between words and keeps the one whose longest line is shortest.
 */
export function splitTitle(title: string, maxLines = 3): string[] {
  const words = title.trim().split(/\s+/)
  if (words.length <= 1) return words
  let best: string[] = [title]
  let bestWidth = title.length
  const tryLines = (lines: string[]) => {
    const width = Math.max(...lines.map((l) => l.length))
    if (width < bestWidth) {
      best = lines
      bestWidth = width
    }
  }
  for (let i = 1; i < words.length; i++) {
    tryLines([words.slice(0, i).join(' '), words.slice(i).join(' ')])
    if (maxLines >= 3) {
      for (let j = i + 1; j < words.length; j++) {
        tryLines([words.slice(0, i).join(' '), words.slice(i, j).join(' '), words.slice(j).join(' ')])
      }
    }
  }
  return best
}

export interface PlaceholderCover {
  lines: string[]
  /** Font size in the 300×400 cover, smaller for long titles */
  fontSize: number
  topBand: string | null
  bottomBand: string | null
}

export function placeholderCover(book: CatalogBook): PlaceholderCover {
  const lines = TITLE_LINES[book.slug] ?? splitTitle(book.title)
  const longest = Math.max(...lines.map((l) => l.length))
  // About 0.55 em per character at this weight (generous); keep inside 280 of the 300 units of width
  const fontSize = Math.min(lines.length > 2 ? 40 : 46, Math.floor(280 / (longest * 0.55)))
  const availability = book.print?.availability
  return {
    lines,
    fontSize,
    topBand: availability === 'preorder' || availability === 'coming_soon' ? 'COMING SOON' : null,
    bottomBand: availability === 'preorder' ? 'PRE-ORDER NOW' : null,
  }
}

/** The cover's text alternative. */
export function coverLabel(book: CatalogBook): string {
  const availability = book.print?.availability
  if (availability === 'preorder') return `${book.title}. Coming soon, pre-order now`
  if (availability === 'coming_soon') return `${book.title}. Coming soon`
  if (COVER_ART[book.slug] === 'inside-art') return `${book.title}: an illustration from the book`
  if (COVER_ART[book.slug] === 'cover') return `Cover of ${book.title}`
  return `${book.title} (cover to come)`
}
