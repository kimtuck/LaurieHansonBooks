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

export interface GalleryPage {
  /** Largest file, in /public */
  src: string
  /** Smaller copies for phones, as an `srcset`, when there are any */
  srcset?: string
  width: number
  height: number
  alt: string
}

/**
 * Pages to preview on each book page (BK-04, BK-08), in book order. A sample, not the whole book: about a third,
 * ending at a prompt to get the signed copy (PRD Q20's default, until Laurie chooses the pages).
 * These are the pages the old site already showed.
 */
const ggk = (n: number, alt: string): GalleryPage => ({
  src: `/images/books/good-girl-karma/page-${n}-960.webp`,
  srcset: `/images/books/good-girl-karma/page-${n}-480.webp 480w, /images/books/good-girl-karma/page-${n}-960.webp 960w`,
  width: 960,
  height: 960,
  alt,
})

const galleries: Record<string, GalleryPage[]> = {
  'good-girl-karma': [
    ggk(1, 'Karma, a golden retriever, trots across a garden with a toy in her mouth, as butterflies flutter around her.'),
    ggk(7, 'Karma pokes her head between the cushions of a pink sofa, while a tennis ball waits on the floor.'),
    ggk(12, 'Karma sits on a rug and gives her paw to someone sitting in a chair.'),
    ggk(14, 'Karma lies stretched out on a bed in a quiet bedroom, with slippers on the rug.'),
  ],
  'treasures-gift': [
    { src: '/images/books/treasures-gift/page-1.webp', width: 534, height: 509, alt: 'Annie, asleep in bed, hugs Treasure, her golden retriever.' },
    {
      src: '/images/books/treasures-gift/page-2.webp',
      width: 512,
      height: 455,
      alt: 'A page from the book. The text reads: "The girls laugh. They walk over and ask Annie if they can pet me. They say I am the most beautiful dog they have ever seen. Annie smiles as she tells them my name is Treasure. She says I know many tricks. Annie tells the girls we have just moved into their neighborhood. The girls tell her they are happy we live here." Below, Annie meets two girls.',
    },
    {
      src: '/images/books/treasures-gift/page-3.webp',
      width: 960,
      height: 619,
      alt: 'An open spread. On the left, "Annie still looks very sad. I try to make her smile by doing some tricks," with Treasure rolling over. On the right, "After a while, Annie tells me to jump into the car. All her friends wave good bye as we drive away from our old home."',
    },
    { src: '/images/books/treasures-gift/page-4.webp', width: 429, height: 396, alt: 'Treasure smiling, with a tennis ball in her mouth.' },
  ],
}

export const galleryFor = (slug: string): GalleryPage[] => galleries[slug] ?? []

/** Extra lines in a book's buying panel, e.g. about its e-book (NEW-06) */
const buyNotes: Record<string, string[]> = {
  'cara-nose-it-all': [
    'The e-book (EPUB and PDF) goes on sale when the book is released. Every signed copy bought here, including pre-orders, comes with the e-book at no extra cost.',
    "The e-book is a download. It isn't signed or dedicated.",
  ],
}

export const buyNotesFor = (slug: string): string[] => buyNotes[slug] ?? []
