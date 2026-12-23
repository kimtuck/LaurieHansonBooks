<script setup lang="ts">
import { shippingWarnings } from '#shared/admin'
import { formatCents } from '#shared/catalog'

/** The shipping charge (BO-33): a base for each parcel plus an amount for each book, with the same "are you sure?" as prices */
const props = withDefaults(
  defineProps<{ shipping: { baseCents: number; perBookCents: number }; busy?: boolean; error?: string; warnings?: string[]; saved?: string }>(),
  { busy: false, error: '', warnings: () => [], saved: '' },
)
const emit = defineEmits<{ save: [value: { baseCents: number; perBookCents: number; confirm: boolean }] }>()

const form = reactive({ base: (props.shipping.baseCents / 100).toFixed(2), per: (props.shipping.perBookCents / 100).toFixed(2) })
watch(() => props.shipping, (s) => Object.assign(form, { base: (s.baseCents / 100).toFixed(2), per: (s.perBookCents / 100).toFixed(2) }))
const cents = (s: string) => (/^\$?\d+(\.\d{1,2})?$/.test(s.trim()) ? Math.round(Number(s.trim().replace('$', '')) * 100) : Number.NaN)
const after = computed(() => ({ baseCents: cents(form.base), perBookCents: cents(form.per) }))
const unreadable = computed(() => Number.isNaN(after.value.baseCents) || Number.isNaN(after.value.perBookCents))
const changed = computed(() => after.value.baseCents !== props.shipping.baseCents || after.value.perBookCents !== props.shipping.perBookCents)
const shown = computed(() => [...new Set([...(unreadable.value || !changed.value ? [] : shippingWarnings(props.shipping, after.value)), ...props.warnings])])
const example = (books: number) => (unreadable.value ? '–' : formatCents(after.value.baseCents + after.value.perBookCents * books))
const save = (confirm: boolean) => emit('save', { ...after.value, confirm })
</script>

<template>
  <form class="shipping" novalidate @submit.prevent="save(false)">
    <div class="grid">
      <p class="field">
        <label for="sh-base">For each parcel</label>
        <span class="money">$<input id="sh-base" v-model="form.base" type="text" inputmode="decimal"></span>
      </p>
      <p class="field">
        <label for="sh-per">Plus for each book</label>
        <span class="money">$<input id="sh-per" v-model="form.per" type="text" inputmode="decimal"></span>
      </p>
    </div>
    <p class="muted small">So shipping is {{ example(1) }} for one book, {{ example(2) }} for two, {{ example(3) }} for three.</p>
    <p v-if="unreadable" class="alert small" role="alert">Please type amounts like 3.00.</p>
    <div v-if="shown.length" class="warn small" role="status">
      <strong>Please check:</strong>
      <ul><li v-for="w in shown" :key="w">{{ w }}</li></ul>
    </div>
    <p v-if="error" class="alert small" role="alert">{{ error }}</p>
    <p v-if="saved && !changed" class="ok small" role="status">{{ saved }}</p>
    <p class="actions">
      <button v-if="!shown.length" class="abtn" type="submit" :disabled="busy || unreadable || !changed">{{ busy ? 'Saving…' : 'Save shipping' }}</button>
      <button v-else class="abtn" type="button" :disabled="busy || unreadable" @click="save(true)">{{ busy ? 'Saving…' : 'Save anyway' }}</button>
    </p>
  </form>
</template>

<style scoped>
.shipping { background: #fff; border-radius: 14px; padding: 14px 18px; max-width: 560px; }
.grid { display: grid; grid-template-columns: 1fr 1fr; gap: 6px 16px; }
.field { display: flex; flex-direction: column; gap: 3px; margin: 0; }
.money { display: flex; align-items: center; gap: 4px; font-weight: 700; }
.money input { width: 100%; }
.small { font-size: 15px; margin: 8px 0 0; }
.small ul { margin: 4px 0 0; padding-left: 20px; }
.actions { margin: 10px 0 0; }
</style>
