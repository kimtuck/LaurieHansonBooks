<script setup lang="ts">
import { ageLabel, isPreorder, type CatalogBook } from '#shared/catalog'
import { ageChoices, recommend, type Reading } from '#shared/choose'

/**
 * "Who is this for?" (CHO-02): one or two questions, no email, an answer in seconds. The answer appears as soon as
 * it can be given, and is announced to screen readers. The comparison table below covers visitors without JavaScript.
 */
const props = defineProps<{ books: CatalogBook[] }>()

const age = ref<number | ''>('')
const reading = ref<Reading | undefined>()
const ages = computed(() => ageChoices(props.books))
const result = computed(() => (age.value === '' ? null : recommend(props.books, age.value, reading.value)))
/** Asked whenever the age alone fits two books, and kept on screen once answered */
const ask = computed(() => (age.value !== '' && recommend(props.books, age.value).kind === 'ask'))
// A new age asks the second question afresh
watch(age, () => (reading.value = undefined))

const chosen = computed(() => (result.value?.kind === 'book' ? result.value : null))
const why = computed(() => {
  const c = chosen.value
  if (!c || age.value === '') return ''
  if (c.closest) return `None of Laurie's books is written for age ${age.value} yet. This is the closest.`
  if (reading.value === 'together') return 'A good one to read aloud together.'
  if (reading.value === 'alone') return `A good fit for a ${age.value}-year-old reading on their own.`
  return `Written for readers aged ${c.book.ageFrom} to ${c.book.ageTo}.`
})
</script>

<template>
  <form class="chooser" @submit.prevent>
    <div class="q">
      <label for="chooser-age">How old is the reader?</label>
      <select id="chooser-age" v-model="age">
        <option value="">Choose an age</option>
        <option v-for="a in ages" :key="a" :value="a">{{ a }} years old</option>
      </select>
    </div>

    <fieldset v-if="ask" class="q">
      <legend>Will they read it with you, or on their own?</legend>
      <label class="choice"><input v-model="reading" type="radio" name="chooser-reading" value="together"> Read together</label>
      <label class="choice"><input v-model="reading" type="radio" name="chooser-reading" value="alone"> On their own</label>
    </fieldset>

    <div class="answer" aria-live="polite">
      <div v-if="chosen" class="pick">
        <BookCover class="cover" :book="chosen.book" decorative />
        <div>
          <p class="hand">We'd suggest</p>
          <h3>{{ chosen.book.title }}</h3>
          <p class="label">{{ ageLabel(chosen.book) }}</p>
          <p>{{ why }}</p>
          <NuxtLink class="btn" :to="`/books/${chosen.book.slug}`" :prefetch="false">
            {{ isPreorder(chosen.book) ? 'See the book and pre-order' : 'See the book' }}
          </NuxtLink>
        </div>
      </div>
    </div>
  </form>
</template>

<style scoped>
.chooser { background: #fff; border-radius: 18px; padding: 26px 28px; display: grid; gap: 18px; }
.q { display: flex; flex-wrap: wrap; align-items: center; gap: 10px 16px; border: 0; margin: 0; padding: 0; }
label, legend { font-weight: 700; }
legend { float: left; width: 100%; margin-bottom: 8px; padding: 0; }
select { min-height: 48px; min-width: 200px; padding: 8px 14px; border: 2px solid var(--ink); border-radius: 12px; background: var(--paper); font: 600 17px var(--sans); color: var(--ink); }
.choice {
  display: inline-flex; align-items: center; gap: 10px; min-height: 48px; padding: 8px 18px; border: 2px solid var(--ink);
  border-radius: 999px; cursor: pointer; font-weight: 700;
}
.choice:has(input:checked) { background: var(--ink); color: var(--paper); }
.choice:has(input:focus-visible) { outline: 3px solid var(--navy); outline-offset: 3px; }
.choice input { width: 18px; height: 18px; accent-color: var(--amber); }
.pick { display: grid; grid-template-columns: 120px 1fr; gap: 22px; align-items: center; padding-top: 18px; border-top: 1px solid var(--paper2); }
.pick h3 { font-size: 26px; margin: 0; }
.pick p { margin: 0 0 8px; font-size: 16px; }
.pick .btn { margin-top: 6px; }
.pick .cover { width: 100%; }
.hand { font: 500 26px/1.2 var(--hand) !important; color: var(--amber); margin: 0 !important; }
.label { font-weight: 700; color: var(--soft); }
@media (max-width: 480px) {
  .chooser { padding: 20px 18px; }
  .pick { grid-template-columns: 84px 1fr; gap: 16px; }
  select { width: 100%; }
}
</style>
