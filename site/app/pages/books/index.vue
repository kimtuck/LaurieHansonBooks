<script setup lang="ts">
/** All the books (CHO-01, CHO-02): a quick "who is this for?" and the books side by side. */
const { books, orderingPaused } = await useCatalog()

const title = "Laurie Hanson's books | Golden retriever stories for ages 2 to 18"
const description =
  "Compare Laurie Hanson's golden retriever books by age, format and price, or answer one quick question to find the right one. Every copy signed by the author."
useSeoMeta({ title, description, ogTitle: title, ogDescription: description, ogType: 'website' })
</script>

<template>
  <div>
    <OrderingPaused v-if="orderingPaused" />
    <div class="wrap head">
      <p class="hand">Golden retriever stories for every age</p>
      <h1>Find the right book</h1>
      <p class="sub">Tell us the reader's age and we'll suggest one, or compare them all below.</p>
    </div>

    <section class="wrap narrow" aria-labelledby="chooser-title">
      <h2 id="chooser-title">Who is this for?</h2>
      <BookChooser :books="books" />
    </section>

    <section class="wrap" aria-labelledby="compare-title">
      <h2 id="compare-title">Compare the books</h2>
      <BookComparison :books="books" />
    </section>
  </div>
</template>

<style scoped>
.head { text-align: center; padding-top: 20px; }
.hand { font: 500 29px/1.3 var(--hand); color: var(--amber); margin: 0; }
h1 { font-size: 48px; margin-bottom: 0.3em; }
.head .sub { margin-bottom: 0; }
section { padding-top: 40px; padding-bottom: 20px; }
section:last-child { padding-bottom: 76px; }
.narrow { max-width: 820px; }
h2 { font-size: 30px; }
@media (max-width: 900px) {
  h1 { font-size: 34px; }
}
</style>
