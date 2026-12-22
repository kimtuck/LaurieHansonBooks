<script setup lang="ts">
import { formatCents, expectedLabel, type CatalogBook } from '#shared/catalog'
import type { QuoteLine } from '#shared/pricing'

/**
 * One book in the cart: its price, how many copies, and a dedication for each copy (CHK-01, CHK-03). Says so when
 * the price has changed since it was shown (CHK-16) or the book can no longer be bought.
 */
const props = defineProps<{ line: QuoteLine; maxDedicationLength: number; maxCopies: number; /** For the cover, when known */ book?: CatalogBook | null }>()
const emit = defineEmits<{
  quantity: [count: number]
  dedication: [copy: number, text: string]
  remove: []
}>()
const id = useId()
const unavailable = computed(() => props.line.problem === 'unavailable')
</script>

<template>
  <article class="line" :aria-labelledby="`${id}-title`">
    <div class="head">
      <BookCover v-if="book" class="cover" :book="book" decorative />
      <div v-else class="cover blank" />
      <div class="what">
        <h3 :id="`${id}-title`">{{ line.bookTitle }}</h3>
        <p class="kind">
          Signed {{ line.format === 'ebook' ? 'e-book' : line.format }}<template v-if="line.preorder"> · Pre-order<template v-if="line.expectedRelease">, ships {{ expectedLabel(line.expectedRelease) }}</template></template>
        </p>
        <p v-if="unavailable" class="problem" role="alert">This book can't be ordered right now. Please remove it to continue.</p>
        <p v-else-if="line.priceChangedFromCents !== null" class="changed" role="status">
          The price has changed from {{ formatCents(line.priceChangedFromCents) }} to {{ formatCents(line.unitPriceCents) }}.
        </p>
      </div>
      <p v-if="!unavailable" class="price">
        {{ formatCents(line.lineCents) }}
        <small v-if="line.quantity > 1">{{ line.quantity }} × {{ formatCents(line.unitPriceCents) }}</small>
      </p>
    </div>
    <div class="controls">
      <div v-if="!unavailable" class="qty" role="group" :aria-label="`Copies of ${line.bookTitle}`">
        <button type="button" :aria-label="`One fewer copy of ${line.bookTitle}`" @click="emit('quantity', line.quantity - 1)">−</button>
        <output :aria-label="`${line.quantity} ${line.quantity === 1 ? 'copy' : 'copies'}`">{{ line.quantity }}</output>
        <button type="button" :aria-label="`One more copy of ${line.bookTitle}`" :disabled="line.quantity >= maxCopies" @click="emit('quantity', line.quantity + 1)">+</button>
      </div>
      <button type="button" class="remove" @click="emit('remove')">Remove</button>
    </div>
    <div v-if="!unavailable" class="dedications">
      <DedicationField
        v-for="(text, i) in line.dedications"
        :key="i"
        :model-value="text"
        :label="line.quantity > 1 ? `Copy ${i + 1}` : 'Dedication'"
        :max-length="maxDedicationLength"
        @update:model-value="emit('dedication', i, $event)"
      />
    </div>
  </article>
</template>

<style scoped>
.line { background: #fff; border-radius: 18px; padding: 20px 22px; }
.head { display: grid; grid-template-columns: 64px minmax(0, 1fr) auto; gap: 16px; align-items: start; }
.cover { width: 64px; }
.blank { aspect-ratio: 3 / 4; background: var(--paper2); border-radius: 4px; }
h3 { font-size: 21px; margin: 0 0 2px; }
.kind { margin: 0; font-size: 15px; color: var(--soft); }
.price { margin: 0; font-size: 20px; font-weight: 800; text-align: right; }
.price small { display: block; font-size: 14px; font-weight: 600; color: var(--soft); }
.problem, .changed { margin: 8px 0 0; padding: 8px 12px; border-radius: 10px; font-size: 15px; font-weight: 700; }
.problem { background: #fbe3e0; color: #7d1d14; }
.changed { background: #fff3d6; }
.controls { display: flex; align-items: center; gap: 18px; margin: 14px 0 0 80px; }
.qty { display: inline-flex; align-items: center; border: 2px solid var(--ink); border-radius: 999px; }
.qty button { width: 44px; height: 40px; border: 0; background: none; font: 700 20px var(--sans); color: var(--ink); cursor: pointer; }
.qty button:disabled { opacity: 0.3; cursor: not-allowed; }
.qty output { min-width: 28px; text-align: center; font-weight: 800; }
.remove { background: none; border: 0; padding: 10px 0; font: 700 15px var(--sans); color: var(--soft); text-decoration: underline; cursor: pointer; }
.dedications { display: grid; gap: 18px; margin: 18px 0 0 80px; }
@media (max-width: 560px) {
  .head { grid-template-columns: 48px minmax(0, 1fr); }
  .cover { width: 48px; }
  .price { grid-column: 2; text-align: left; }
  .controls, .dedications { margin-left: 0; }
}
</style>
