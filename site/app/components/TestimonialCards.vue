<script setup lang="ts">
import type { CatalogBook } from '#shared/catalog'
import type { Testimonial } from '~/data/testimonials'

/** Customer quotes as cards, with the book's title under the name once a quote is matched to a book (CMP-06). */
const props = defineProps<{ quotes: Testimonial[]; books: CatalogBook[] }>()
const bookTitle = (slug?: string) => props.books.find((book) => book.slug === slug)?.title
</script>

<template>
  <div class="three">
    <blockquote v-for="quote in quotes" :key="quote.by" class="card">
      <p>{{ quote.text }}</p>
      <cite>{{ quote.by }}</cite>
      <small v-if="bookTitle(quote.book)">on <i>{{ bookTitle(quote.book) }}</i></small>
    </blockquote>
  </div>
</template>

<style scoped>
.three { display: grid; grid-template-columns: repeat(3, 1fr); gap: 26px; }
.card { margin: 0; padding: 28px; background: #fff; border-radius: 18px; font-size: 17px; }
.card p { margin: 0; }
blockquote::before { content: '“'; display: block; height: 34px; font: 700 70px/1 var(--serif); color: var(--amber-light); }
cite { display: block; margin-top: 12px; font: 500 25px var(--hand); color: var(--amber); }
small { color: var(--soft); }
@media (max-width: 900px) {
  .three { grid-template-columns: 1fr; }
}
</style>
