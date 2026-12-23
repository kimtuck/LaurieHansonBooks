<script setup lang="ts">
import { priceWarnings, type PriceSheetEdition } from '#shared/admin'
import { formatCents } from '#shared/catalog'

/**
 * Change one edition's price, pre-order price, list price and availability (BO-31). Unusual changes are flagged as
 * they are typed, and saving them needs "Save anyway"; the server asks again (`warnings` from its 409) in case the
 * screen is out of date.
 */
const props = withDefaults(defineProps<{ edition: PriceSheetEdition; busy?: boolean; error?: string; warnings?: string[]; saved?: string }>(), {
  busy: false,
  error: '',
  warnings: () => [],
  saved: '',
})
const emit = defineEmits<{
  save: [value: { id: string; priceCents: number | null; preorderPriceCents: number | null; listPriceCents: number | null; availability: PriceSheetEdition['availability']; confirm: boolean }]
}>()

const dollars = (c: number | null) => (c === null ? '' : (c / 100).toFixed(2))
const form = reactive({
  price: dollars(props.edition.priceCents),
  preorder: dollars(props.edition.preorderPriceCents),
  list: dollars(props.edition.listPriceCents),
  availability: props.edition.availability,
})
watch(() => props.edition, (e) => Object.assign(form, { price: dollars(e.priceCents), preorder: dollars(e.preorderPriceCents), list: dollars(e.listPriceCents), availability: e.availability }))

/** Dollars typed → cents; empty is "none", anything unreadable is NaN */
const cents = (s: string): number | null => {
  const t = s.trim().replace(/^\$/, '')
  if (!t) return null
  return /^\d+(\.\d{1,2})?$/.test(t) ? Math.round(Number(t) * 100) : Number.NaN
}
const values = computed(() => ({ priceCents: cents(form.price), preorderPriceCents: cents(form.preorder), listPriceCents: cents(form.list) }))
const unreadable = computed(() => Object.values(values.value).some((c) => Number.isNaN(c)))
const changed = computed(
  () =>
    values.value.priceCents !== props.edition.priceCents ||
    values.value.preorderPriceCents !== props.edition.preorderPriceCents ||
    values.value.listPriceCents !== props.edition.listPriceCents ||
    form.availability !== props.edition.availability,
)
const local = computed(() => (unreadable.value || !changed.value ? [] : priceWarnings(props.edition, values.value)))
const shown = computed(() => [...new Set([...local.value, ...props.warnings])])
const id = (f: string) => `pe-${props.edition.id}-${f}`

const save = (confirm: boolean) => emit('save', { id: props.edition.id, ...values.value, availability: form.availability, confirm } as never)
</script>

<template>
  <form class="price" novalidate @submit.prevent="save(false)">
    <h3>{{ edition.bookTitle }} <span class="muted">· {{ edition.format }}</span></h3>
    <div class="grid">
      <p class="field">
        <label :for="id('price')">Price</label>
        <span class="money">$<input :id="id('price')" v-model="form.price" type="text" inputmode="decimal"></span>
      </p>
      <p class="field">
        <label :for="id('pre')">Pre-order price</label>
        <span class="money">$<input :id="id('pre')" v-model="form.preorder" type="text" inputmode="decimal" placeholder="same"></span>
      </p>
      <p class="field">
        <label :for="id('list')">List price <span class="muted">(shown crossed out)</span></label>
        <span class="money">$<input :id="id('list')" v-model="form.list" type="text" inputmode="decimal" placeholder="none"></span>
      </p>
      <p class="field">
        <label :for="id('avail')">Availability</label>
        <select :id="id('avail')" v-model="form.availability">
          <option value="available">On sale</option>
          <option value="preorder">Pre-order</option>
          <option value="coming_soon">Coming soon (can't order)</option>
          <option value="retired">No longer sold</option>
        </select>
      </p>
    </div>
    <p v-if="edition.availability === 'preorder' && form.availability === 'available'" class="warn small">
      Putting it on sale releases the pre-orders: their copies move to "to sign".
    </p>
    <p v-if="unreadable" class="alert small" role="alert">Please type amounts like 15.95.</p>
    <div v-if="shown.length" class="warn small" role="status">
      <strong>Please check:</strong>
      <ul><li v-for="w in shown" :key="w">{{ w }}</li></ul>
    </div>
    <p v-if="error" class="alert small" role="alert">{{ error }}</p>
    <p v-if="saved && !changed" class="ok small" role="status">{{ saved }}</p>
    <p class="actions">
      <button v-if="!shown.length" class="abtn" type="submit" :disabled="busy || unreadable || !changed">{{ busy ? 'Saving…' : 'Save' }}</button>
      <button v-else class="abtn" type="button" :disabled="busy || unreadable" @click="save(true)">{{ busy ? 'Saving…' : 'Save anyway' }}</button>
      <span v-if="!changed" class="muted small">Now {{ edition.priceCents === null ? 'no price' : formatCents(edition.priceCents) }}</span>
    </p>
  </form>
</template>

<style scoped>
.price { background: #fff; border-radius: 14px; padding: 14px 18px; }
h3 { margin: 0 0 8px; font-size: 20px; }
.grid { display: grid; grid-template-columns: repeat(auto-fill, minmax(170px, 1fr)); gap: 6px 16px; }
.field { display: flex; flex-direction: column; gap: 3px; margin: 0; }
.money { display: flex; align-items: center; gap: 4px; font-weight: 700; }
.money input { width: 100%; }
.small { font-size: 15px; margin: 8px 0 0; }
.small ul { margin: 4px 0 0; padding-left: 20px; }
.actions { display: flex; gap: 14px; align-items: center; margin: 10px 0 0; }
</style>
