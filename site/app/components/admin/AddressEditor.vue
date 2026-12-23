<script setup lang="ts">
import type { ShipAddress } from '#shared/admin'
import { US_STATES } from '#shared/pricing'

/** Correct a shipping address (BO-17), until everything in the order has shipped. Tax is not recalculated */
const props = withDefaults(defineProps<{ address: ShipAddress; busy?: boolean; error?: string; fields?: Record<string, string> }>(), {
  busy: false,
  error: '',
  fields: () => ({}),
})
const emit = defineEmits<{ save: [address: ShipAddress]; cancel: [] }>()
const form = reactive<ShipAddress>({ ...props.address, line2: props.address.line2 ?? '' })
const submit = () => emit('save', { ...form, line2: form.line2?.trim() ? form.line2 : null })
</script>

<template>
  <form class="addr" novalidate @submit.prevent="submit">
    <p class="field wide">
      <label for="ae-name">Name</label>
      <input id="ae-name" v-model="form.name" type="text" autocomplete="off" :aria-invalid="!!fields.name" aria-describedby="ae-name-err">
      <span v-if="fields.name" id="ae-name-err" class="err">{{ fields.name }}</span>
    </p>
    <p class="field wide">
      <label for="ae-line1">Street address</label>
      <input id="ae-line1" v-model="form.line1" type="text" autocomplete="off" :aria-invalid="!!fields.line1">
      <span v-if="fields.line1" class="err">{{ fields.line1 }}</span>
    </p>
    <p class="field wide">
      <label for="ae-line2">Apartment, suite <span class="muted">(optional)</span></label>
      <input id="ae-line2" v-model="form.line2" type="text" autocomplete="off">
    </p>
    <p class="field">
      <label for="ae-city">City</label>
      <input id="ae-city" v-model="form.city" type="text" autocomplete="off" :aria-invalid="!!fields.city">
      <span v-if="fields.city" class="err">{{ fields.city }}</span>
    </p>
    <p class="field">
      <label for="ae-state">State</label>
      <select id="ae-state" v-model="form.state" :aria-invalid="!!fields.state">
        <option v-for="[code, name] in US_STATES" :key="code" :value="code">{{ name }}</option>
      </select>
    </p>
    <p class="field">
      <label for="ae-postal">ZIP code</label>
      <input id="ae-postal" v-model="form.postal" type="text" inputmode="numeric" autocomplete="off" :aria-invalid="!!fields.postal">
      <span v-if="fields.postal" class="err">{{ fields.postal }}</span>
    </p>
    <p class="muted small wide">Changing the state doesn't change the tax already paid.</p>
    <p v-if="error" class="alert wide" role="alert">{{ error }}</p>
    <p class="actions wide">
      <button class="abtn" type="submit" :disabled="busy">{{ busy ? 'Saving…' : 'Save address' }}</button>
      <button class="abtn quiet" type="button" @click="emit('cancel')">Cancel</button>
    </p>
  </form>
</template>

<style scoped>
.addr { display: grid; grid-template-columns: repeat(3, minmax(0, 1fr)); gap: 4px 14px; max-width: 620px; }
.field { display: flex; flex-direction: column; gap: 3px; margin: 4px 0; }
.wide { grid-column: 1 / -1; }
.err { color: #82300f; font-size: 14px; font-weight: 600; }
.small { font-size: 14px; margin: 4px 0; }
.actions { display: flex; gap: 12px; }
@media (max-width: 560px) { .addr { grid-template-columns: 1fr; } }
</style>
