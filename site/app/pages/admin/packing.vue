<script setup lang="ts">
import type { PackingSlip } from '#shared/admin'

definePageMeta({ layout: 'admin' })
useHead({ title: 'Packing slips · Back office' })

const route = useRoute()
const api = useAdminApi()
const everyReady = computed(() => route.query.ready === '1')
const ids = computed(() => (typeof route.query.ids === 'string' ? route.query.ids : ''))
// What the spreadsheet link asks for: the same parcels as the slips
const sheetQuery = computed(() => (everyReady.value ? 'ready=1' : `ids=${ids.value}`))
const { data: slips, error } = await useAsyncData(`admin-packing-${everyReady.value ? 'ready' : ids.value}`, () =>
  api.get<PackingSlip[]>('/api/admin/packing', everyReady.value ? { ready: '1' } : { ids: ids.value }),
)
const print = () => window.print()
</script>

<template>
  <div>
    <div class="noprint">
      <h1>{{ everyReady ? 'Ready to mail' : 'Packing slips' }}</h1>
      <p class="muted">
        {{ everyReady ? `${slips?.length ?? 0} ${slips?.length === 1 ? 'parcel' : 'parcels'}, oldest order first. ` : '' }}One page each. Slips never show prices, so gifts arrive without them.
      </p>
      <p v-if="everyReady && !error && slips && !slips.length" class="ok" role="status">Nothing is ready to mail right now.</p>
      <p v-else class="actions">
        <button class="abtn" type="button" @click="print">Print {{ slips?.length === 1 ? 'slip' : 'slips' }}</button>
        <a class="abtn quiet" :href="`/api/admin/addresses.csv?${sheetQuery}`" download>Addresses (spreadsheet)</a>
        <NuxtLink v-if="everyReady" class="abtn quiet" to="/admin/orders?tab=ready">Back to the orders</NuxtLink>
      </p>
    </div>
    <p v-if="error" class="alert" role="alert">{{ error.statusCode === 400 ? 'Choose parcels on the orders page first.' : "The slips couldn't load. Please refresh the page." }}</p>
    <AdminPackingSlip v-for="slip in slips ?? []" :key="slip.shipmentId" :slip="slip" />
  </div>
</template>

<style scoped>
.actions { display: flex; gap: 12px; flex-wrap: wrap; margin-bottom: 18px; }
</style>
