<script setup lang="ts">
import type { PackingSlip } from '#shared/admin'

definePageMeta({ layout: 'admin' })
useHead({ title: 'Packing slips · Back office' })

const route = useRoute()
const api = useAdminApi()
const ids = computed(() => (typeof route.query.ids === 'string' ? route.query.ids : ''))
const { data: slips, error } = await useAsyncData(`admin-packing-${ids.value}`, () => api.get<PackingSlip[]>('/api/admin/packing', { ids: ids.value }))
const print = () => window.print()
</script>

<template>
  <div>
    <div class="noprint">
      <h1>Packing slips</h1>
      <p class="muted">One page each. Slips never show prices, so gifts arrive without them.</p>
      <p class="actions">
        <button class="abtn" type="button" @click="print">Print {{ slips?.length === 1 ? 'slip' : 'slips' }}</button>
        <a class="abtn quiet" :href="`/api/admin/addresses.csv?ids=${ids}`" download>Addresses (spreadsheet)</a>
      </p>
    </div>
    <p v-if="error" class="alert" role="alert">{{ error.statusCode === 400 ? 'Choose parcels on the orders page first.' : "The slips couldn't load. Please refresh the page." }}</p>
    <AdminPackingSlip v-for="slip in slips ?? []" :key="slip.shipmentId" :slip="slip" />
  </div>
</template>

<style scoped>
.actions { display: flex; gap: 12px; flex-wrap: wrap; margin-bottom: 18px; }
</style>
