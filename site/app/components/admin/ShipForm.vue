<script setup lang="ts">
import { CARRIERS } from '#shared/admin'

/**
 * Mark parcels shipped (BO-15): one carrier for all of them, and a tracking number for each (optional; hand
 * delivery has none). Saving emails each buyer (EM-02).
 */
const props = withDefaults(defineProps<{ shipments: { id: string; label: string }[]; busy?: boolean; error?: string }>(), { busy: false, error: '' })
const emit = defineEmits<{ ship: [value: { carrier: string; shipments: { id: string; tracking: string }[] }]; cancel: [] }>()

const carrier = ref<string>('USPS')
const tracking = reactive<Record<string, string>>({})
watch(() => props.shipments, (list) => list.forEach((s) => (tracking[s.id] ??= '')), { immediate: true })
const submit = () => emit('ship', { carrier: carrier.value, shipments: props.shipments.map((s) => ({ id: s.id, tracking: (tracking[s.id] ?? '').trim() })) })
</script>

<template>
  <form class="panel ship" @submit.prevent="submit">
    <h2>Mark {{ shipments.length === 1 ? 'this parcel' : `${shipments.length} parcels` }} shipped</h2>
    <fieldset>
      <legend>Sent by</legend>
      <label v-for="c in CARRIERS" :key="c" class="radio"><input v-model="carrier" type="radio" name="carrier" :value="c"> {{ c }}</label>
    </fieldset>
    <template v-if="carrier !== 'Hand delivered'">
      <p v-for="s in shipments" :key="s.id" class="field">
        <label :for="`trk-${s.id}`">Tracking number for {{ s.label }} <span class="muted">(optional)</span></label>
        <input :id="`trk-${s.id}`" v-model="tracking[s.id]" type="text" autocomplete="off" spellcheck="false">
      </p>
    </template>
    <p class="muted small">Each buyer gets an email saying their books are on the way{{ carrier !== 'Hand delivered' ? ', with the tracking link' : '' }}.</p>
    <p v-if="error" class="alert" role="alert">{{ error }}</p>
    <p class="actions">
      <button class="abtn" type="submit" :disabled="busy">{{ busy ? 'Saving…' : 'Mark shipped' }}</button>
      <button class="abtn quiet" type="button" @click="emit('cancel')">Cancel</button>
    </p>
  </form>
</template>

<style scoped>
.ship { max-width: 560px; }
.ship h2 { margin-top: 0; }
fieldset { border: 0; padding: 0; margin: 0 0 12px; display: flex; flex-wrap: wrap; gap: 6px 18px; }
legend { font-weight: 700; margin-bottom: 6px; }
.radio { font-weight: 400; display: flex; gap: 6px; align-items: center; }
.field { display: flex; flex-direction: column; gap: 3px; }
.small { font-size: 15px; }
.actions { display: flex; gap: 12px; }
</style>
