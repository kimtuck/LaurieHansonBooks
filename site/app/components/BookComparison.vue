<script setup lang="ts">
import { ageRange, currentPriceCents, expectedLabel, formatCents, isPreorder, type CatalogBook } from '#shared/catalog'

/**
 * Every book side by side (CHO-01). Built from the catalog, so a new book adds a column. On a phone the table keeps
 * its shape and scrolls sideways, with the row names fixed on the left.
 */
defineProps<{ books: CatalogBook[] }>()

const TBA = 'To be announced'
const priceText = (book: CatalogBook) => {
  const cents = currentPriceCents(book)
  return cents === null ? TBA : formatCents(cents)
}
</script>

<template>
  <div class="scroller" role="region" aria-labelledby="compare-caption" tabindex="0">
    <table>
      <caption id="compare-caption">The books side by side</caption>
      <thead>
        <tr>
          <td />
          <th v-for="book in books" :key="book.slug" scope="col">
            <NuxtLink :to="`/books/${book.slug}`" :prefetch="false" class="head">
              <BookCover class="cover" :book="book" decorative />
              <span>{{ book.title }}</span>
            </NuxtLink>
          </th>
        </tr>
      </thead>
      <tbody>
        <tr>
          <th scope="row">Ages</th>
          <td v-for="book in books" :key="book.slug"><strong>{{ ageRange(book) }}</strong>, {{ book.stage }}</td>
        </tr>
        <tr>
          <th scope="row">Story</th>
          <td v-for="book in books" :key="book.slug">{{ book.storyType ?? TBA }}</td>
        </tr>
        <tr>
          <th scope="row">Format</th>
          <td v-for="book in books" :key="book.slug">{{ book.print?.binding ?? TBA }}</td>
        </tr>
        <tr>
          <th scope="row">Length</th>
          <td v-for="book in books" :key="book.slug">{{ book.pageCount ? `${book.pageCount} pages` : TBA }}</td>
        </tr>
        <tr>
          <th scope="row">Signed copy</th>
          <td v-for="book in books" :key="book.slug">
            <strong>{{ priceText(book) }}</strong>
            <template v-if="isPreorder(book)"> pre-order price<template v-if="book.expectedRelease">, ships {{ expectedLabel(book.expectedRelease) }}</template></template>
            <small v-if="book.print?.listPriceCents">List price {{ formatCents(book.print.listPriceCents) }}</small>
          </td>
        </tr>
        <tr>
          <th scope="row">Awards</th>
          <td v-for="book in books" :key="book.slug">{{ book.award ?? 'None yet' }}</td>
        </tr>
        <tr>
          <th scope="row">Ways to buy</th>
          <td v-for="book in books" :key="book.slug">
            <ul class="ways">
              <li v-if="currentPriceCents(book) !== null">Signed, from this site</li>
              <li v-for="link in book.links" :key="link.seller + link.editionId">
                <SellerLink :link="link" :book="book.slug" :title="book.title" />
              </li>
            </ul>
          </td>
        </tr>
        <tr>
          <td />
          <td v-for="book in books" :key="book.slug">
            <NuxtLink class="btn ghost" :to="`/books/${book.slug}`" :prefetch="false">
              About this book<span class="sr">: {{ book.title }}</span>
            </NuxtLink>
          </td>
        </tr>
      </tbody>
    </table>
  </div>
</template>

<style scoped>
.scroller { overflow-x: auto; background: #fff; border-radius: 18px; }
table { width: 100%; min-width: 640px; border-collapse: collapse; font-size: 16px; }
caption { position: absolute; width: 1px; height: 1px; overflow: hidden; clip-path: inset(50%); }
th, td { padding: 14px 16px; text-align: left; vertical-align: top; border-bottom: 1px solid var(--paper2); }
tbody tr:last-child td { border-bottom: 0; }
tbody th { width: 130px; font-size: 14px; font-weight: 800; letter-spacing: 0.05em; text-transform: uppercase; color: var(--soft); }
/* Row names stay in view while the books scroll past on a phone */
tbody th, thead tr > :first-child { position: sticky; left: 0; background: #fff; z-index: 1; }
.head { display: grid; gap: 10px; justify-items: start; text-decoration: none; font: 700 20px/1.2 var(--serif); }
.head:hover span { text-decoration: underline; }
.head .cover { width: 96px; }
small { display: block; color: var(--soft); font-size: 14px; }
.ways { list-style: none; margin: 0; padding: 0; }
.ways a { font-weight: 700; }
.btn { padding: 9px 18px; font-size: 15px; }
.sr { position: absolute; width: 1px; height: 1px; overflow: hidden; clip-path: inset(50%); white-space: nowrap; }
@media (max-width: 480px) {
  tbody th { width: 96px; font-size: 12px; padding-inline: 10px; }
}
</style>
