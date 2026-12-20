/** Customer quotes, used with permission (confirmed by the owner 2026-12-20). Keep the wording as written. */
export interface Testimonial {
  by: string
  text: string
  /** Slug from books.ts, e.g. 'treasures-gift'. Once set, the book's title appears under the name. */
  book?: string
}

export const testimonials: Testimonial[] = [
  { by: 'Stephanie', text: "What a wonderful book! We gave to a lovely, and lively, little girl on Christmas Eve. She sat still on her grandma's lap and insisted that Grandma read it over and over. She simply loved it!" },
  { by: 'Mark', text: "I've purchased two of these books and given them to young children as gifts. They were in love with the book. I was sent videos of the kids with the books and they are just so sweet. Wonderfully written and illustrated." },
  { by: 'Susan', text: 'I gave this book to the children of 3 of my friends and they all said it was the “best gift ever!” Parents loved it too! and said the children keep reading it over and over!' },
]
