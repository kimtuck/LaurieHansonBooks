<script setup lang="ts">
import { ageLabel, expectedLabel, formatCents } from '#shared/catalog'

/**
 * For librarians, teachers and bulk buyers (LIB-01, LIB-03): each book's catalog details in one place, catalog links
 * where Laurie has supplied them (CH-05), and a form for bulk orders, school visits and readings.
 */
const { books } = await useCatalog()
const title = 'For libraries and schools | Laurie Hanson Books'
const description = "ISBNs, formats, reading levels and list prices for Laurie Hanson's golden retriever books, plus bulk orders and school visits."
useSeoMeta({ title, description, ogTitle: title, ogDescription: description })

const rows = computed(() =>
  books.value.map((b) => {
    const p = b.print
    const details: [string, string][] = [['Ages', ageLabel(b).replace(/^Ages /, '')]]
    details.push(['Format', p?.binding ?? 'To be announced'])
    if (b.pageCount) details.push(['Pages', String(b.pageCount)])
    if (p?.isbn) details.push(['ISBN', p.isbn])
    if (p?.listPriceCents) details.push(['List price', formatCents(p.listPriceCents)])
    if (b.illustrator) details.push(['Illustrator', b.illustrator])
    if (p?.publishedYear) details.push(['Published', String(p.publishedYear)])
    else if (b.expectedRelease) details.push(['Expected', expectedLabel(b.expectedRelease)!])
    if (b.storyType) details.push(['Subject', b.storyType])
    if (b.award) details.push(['Award', b.award])
    return { book: b, details, catalog: b.links.filter((l) => l.seller === 'library') }
  }),
)
</script>

<template>
  <ContentPage title="For libraries and schools" lead="Golden retriever stories for every stage, from read-aloud picture book to a novel for tweens and teens. Here is what you need to order them, and how to ask about bulk orders or a visit from Laurie.">
    <h2>The books</h2>
    <div class="books">
      <section v-for="r in rows" :key="r.book.slug" class="card book" :aria-labelledby="`lib-${r.book.slug}`">
        <BookCover class="cover" :book="r.book" decorative />
        <div>
          <h3 :id="`lib-${r.book.slug}`"><NuxtLink :to="`/books/${r.book.slug}`" :prefetch="false">{{ r.book.title }}</NuxtLink></h3>
          <dl>
            <div v-for="[term, value] in r.details" :key="term"><dt>{{ term }}</dt><dd>{{ value }}</dd></div>
          </dl>
          <p v-for="link in r.catalog" :key="link.url" class="catalog">
            <SellerLink :link="link" :book="r.book.slug" :title="r.book.title" />
          </p>
        </div>
      </section>
    </div>

    <h2 id="ask">Bulk orders, school visits and readings</h2>
    <p>
      Ordering for a classroom, a library system or an event? Orders on this site are limited to 10 copies, so for more,
      or for a purchase order or invoice, send us a note. Laurie also visits schools and libraries to read and talk
      about life with dogs.
    </p>
    <ContactForm type="bulk" />
  </ContentPage>
</template>

<style scoped>
.books { display: grid; gap: 16px; }
.book { display: grid; grid-template-columns: 110px minmax(0, 1fr); gap: 22px; align-items: start; margin: 0 !important; }
.cover { width: 110px; }
h3 { margin: 0 0 8px !important; }
h3 a { color: var(--ink) !important; }
dl { margin: 0; font-size: 16px; }
dl div { display: grid; grid-template-columns: 110px 1fr; gap: 12px; padding: 5px 0; border-top: 1px solid var(--paper2); }
dt { font-weight: 800; color: var(--soft); }
dd { margin: 0; }
.catalog { margin: 8px 0 0; }
@media (max-width: 560px) {
  .book { grid-template-columns: 1fr; }
  .cover { width: 120px; }
}
</style>
