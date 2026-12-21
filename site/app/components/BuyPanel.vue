<script setup lang="ts">
import { currentPriceCents, expectedLabel, formatCents, isPreorder, type CatalogBook } from '#shared/catalog'
import { buyNotesFor } from '~/data/books'

/**
 * Every way to buy one book (BK-02), with the signed copy first. The cart arrives in stage 3; until then the button
 * is shown switched off, so the page can be reviewed as it will look.
 */
const props = defineProps<{ book: CatalogBook }>()

const preorder = computed(() => isPreorder(props.book))
const price = computed(() => currentPriceCents(props.book))
const expected = computed(() => expectedLabel(props.book.expectedRelease))
/** Can a signed copy be bought (or pre-ordered) here at all? */
const sellable = computed(() => price.value !== null)
const notes = computed(() => buyNotesFor(props.book.slug))
</script>

<template>
  <div id="buy" class="panel">
    <h2 class="label">{{ preorder ? 'Pre-order a signed copy' : 'Signed copy from Laurie' }}</h2>
    <template v-if="sellable">
      <p class="price">
        {{ formatCents(price!) }}
        <small>plus shipping<template v-if="book.print?.listPriceCents"> · List price {{ formatCents(book.print.listPriceCents) }}</template></small>
      </p>
      <p v-if="preorder" class="note">
        You pay when you order. Laurie signs your copy and ships it when the book is released<template v-if="expected">, expected {{ expected }}</template>.
      </p>
      <p v-else class="note">Signed by hand, with your own message inside if you'd like. Ships from Minnesota within 1 week.</p>
      <button type="button" class="btn" disabled aria-describedby="ordering-soon">{{ preorder ? 'Pre-order' : 'Add to cart' }}</button>
      <p id="ordering-soon" class="soon">Online ordering opens soon.</p>
    </template>
    <p v-else class="note">Coming soon<template v-if="expected">, expected {{ expected }}</template>. Signed copies will be available here.</p>
    <ul v-if="notes.length" class="notes">
      <li v-for="note in notes" :key="note">{{ note }}</li>
    </ul>
    <NuxtLink class="how" to="/signed-copies" :prefetch="false">How signed copies work</NuxtLink>

    <div v-if="book.links.length" class="elsewhere">
      <h3>Also available from</h3>
      <ul>
        <li v-for="link in book.links" :key="link.seller + link.editionId">
          <SellerLink :link="link" :book="book.slug" :title="book.title" />
        </li>
      </ul>
      <p class="fine">Copies bought elsewhere aren't signed.</p>
    </div>
  </div>
</template>

<style scoped>
.panel { background: #fff; border-radius: 18px; padding: 24px 26px; scroll-margin-top: 20px; }
.label { font: 800 14px/1.3 var(--sans); letter-spacing: 0.08em; text-transform: uppercase; color: var(--soft); margin: 0 0 6px; }
.price { font-size: 32px; font-weight: 800; line-height: 1.2; margin: 0 0 10px; }
.price small { display: block; font-size: 15px; font-weight: 600; color: var(--soft); }
.note { font-size: 16px; margin: 0 0 14px; }
.btn { width: 100%; min-height: 48px; border: 0; cursor: pointer; font-family: var(--sans); }
.btn:disabled { cursor: not-allowed; opacity: 0.55; box-shadow: none; }
.btn:disabled:hover { background: var(--amber); }
.soon { font-size: 14px; font-weight: 700; color: var(--soft); text-align: center; margin: 6px 0 0; }
.notes { margin: 14px 0 0; padding: 12px 14px 12px 30px; background: var(--paper); border-radius: 12px; font-size: 15px; }
.notes li + li { margin-top: 6px; }
.how { display: inline-block; margin-top: 12px; font-size: 15px; font-weight: 700; color: var(--amber); }
.elsewhere { margin-top: 18px; padding-top: 16px; border-top: 1px solid var(--paper2); }
.elsewhere h3 { font: 800 14px/1.3 var(--sans); letter-spacing: 0.08em; text-transform: uppercase; color: var(--soft); margin: 0 0 6px; }
.elsewhere ul { list-style: none; margin: 0; padding: 0; display: flex; flex-wrap: wrap; gap: 8px 16px; }
.elsewhere a { display: inline-block; padding: 8px 0; font-weight: 700; }
.fine { font-size: 14px; color: var(--soft); margin: 4px 0 0; }
</style>
