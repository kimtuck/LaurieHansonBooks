<script setup lang="ts">
import { ORDER_TABS, isOrderTab, type OrderListRow, type OrderTab, type PriceSheet } from '#shared/admin'
import type { OrderFilterValues } from '~/components/admin/OrderFilters.vue'
import { errorMessage } from '~/composables/useAdmin'

definePageMeta({ layout: 'admin' })
useHead({ title: 'Orders · Back office' })

const PAGE = 50
const route = useRoute()
const router = useRouter()
const api = useAdminApi()

const tab = computed<OrderTab>(() => (isOrderTab(route.query.tab) ? route.query.tab : 'to_sign'))
const str = (x: unknown) => (typeof x === 'string' ? x : '')
const filters = computed<OrderFilterValues>(() => ({
  q: str(route.query.q),
  book: str(route.query.book),
  from: str(route.query.from),
  to: str(route.query.to),
  dedication: route.query.dedication === '1',
}))
const offset = computed(() => Math.max(Number(route.query.offset) || 0, 0))

function go(query: Record<string, string | undefined>) {
  const clean = Object.fromEntries(Object.entries({ ...route.query, ...query }).filter(([, v]) => v))
  void router.push({ query: clean })
}
const setFilters = (f: OrderFilterValues) =>
  go({ q: f.q || undefined, book: f.book || undefined, from: f.from || undefined, to: f.to || undefined, dedication: f.dedication ? '1' : undefined, offset: undefined })

const { data: sheet } = await useAsyncData('admin-books', () => api.get<PriceSheet>('/api/admin/prices'))
const books = computed(() => [...new Map((sheet.value?.editions ?? []).map((e) => [e.bookSlug, { slug: e.bookSlug, title: e.bookTitle }])).values()])

const { data: list, error, refresh, status } = await useAsyncData(
  'admin-orders',
  () => api.get<{ total: number; orders: OrderListRow[] }>('/api/admin/orders', { tab: tab.value, ...filters.value, dedication: filters.value.dedication ? '1' : undefined, limit: PAGE, offset: offset.value }),
  { watch: [() => route.query] },
)
const shown = computed(() => list.value?.orders ?? [])
const total = computed(() => list.value?.total ?? 0)
const more = computed(() => offset.value + PAGE < total.value)

// Bulk actions on ticked orders
const selected = ref<string[]>([])
watch(() => route.query, () => (selected.value = []))
const ticked = computed(() => shown.value.filter((r) => selected.value.includes(r.id)))
const shipmentsIn = (statuses: string[]) => ticked.value.flatMap((r) => r.shipments.filter((s) => statuses.includes(s.status)).map((s) => ({ id: s.id, label: r.label })))
const toSign = computed(() => shipmentsIn(['to_sign']))
const toShip = computed(() => shipmentsIn(['to_sign', 'ready', 'on_hold']))
const printable = computed(() => shipmentsIn(['to_sign', 'ready', 'on_hold', 'waiting_for_release']))

const busy = ref(false)
const message = ref('')
const failure = ref('')
const shipping = ref(false)

async function markSigned() {
  busy.value = true
  failure.value = ''
  try {
    const r = await api.post<{ changed: number }>('/api/admin/shipments/status', { ids: toSign.value.map((s) => s.id), status: 'ready' })
    message.value = `${r.changed} ${r.changed === 1 ? 'parcel' : 'parcels'} marked signed and ready to mail.`
    await refresh()
  } catch (e) {
    failure.value = errorMessage(e, "Those couldn't be marked signed. Please try again.")
  } finally {
    busy.value = false
  }
}

async function ship(value: { carrier: string; shipments: { id: string; tracking: string }[] }) {
  busy.value = true
  failure.value = ''
  try {
    const r = await api.post<{ shipped: number; skipped: number; emailed: number }>('/api/admin/shipments/ship', value)
    message.value = `${r.shipped} ${r.shipped === 1 ? 'parcel' : 'parcels'} marked shipped; ${r.emailed} shipping ${r.emailed === 1 ? 'email' : 'emails'} sent.${r.skipped ? ` ${r.skipped} had already shipped or couldn't be.` : ''}`
    shipping.value = false
    await refresh()
  } catch (e) {
    failure.value = errorMessage(e, "Those couldn't be marked shipped. Please try again.")
  } finally {
    busy.value = false
  }
}
const ids = computed(() => printable.value.map((s) => s.id).join(','))
</script>

<template>
  <div>
    <h1>Orders</h1>
    <nav class="tabs" aria-label="Order lists">
      <NuxtLink v-for="t in ORDER_TABS" :key="t.id" :to="{ query: { ...route.query, tab: t.id, offset: undefined } }" :aria-current="tab === t.id ? 'page' : undefined">
        {{ t.label }}
      </NuxtLink>
    </nav>
    <AdminOrderFilters :model-value="filters" :books="books" @update:model-value="setFilters" />

    <p v-if="tab === 'ready' && total > 0" class="printall noprint">
      <NuxtLink class="abtn" to="/admin/packing?ready=1">Print all ready to mail ({{ total }})</NuxtLink>
      <span class="muted">Every parcel here, one page each: the books, the dedications and the address. No ticking needed.</span>
    </p>

    <p v-if="message" class="ok" role="status">{{ message }}</p>
    <p v-if="failure" class="alert" role="alert">{{ failure }}</p>

    <div v-if="ticked.length" class="bulk panel noprint" role="region" aria-label="With the ticked orders">
      <strong>{{ ticked.length }} ticked:</strong>
      <button v-if="toSign.length" class="abtn" type="button" :disabled="busy" @click="markSigned">Mark signed ({{ toSign.length }})</button>
      <button v-if="toShip.length" class="abtn" type="button" :disabled="busy" @click="shipping = true">Mark shipped…</button>
      <NuxtLink v-if="printable.length" class="abtn quiet" :to="`/admin/packing?ids=${ids}`">Packing slips</NuxtLink>
      <a v-if="printable.length" class="abtn quiet" :href="`/api/admin/addresses.csv?ids=${ids}`" download>Addresses (spreadsheet)</a>
    </div>
    <AdminShipForm v-if="shipping && toShip.length" :shipments="toShip" :busy="busy" :error="failure" @ship="ship" @cancel="shipping = false" />

    <p v-if="error" class="alert" role="alert">The orders couldn't load. Please refresh the page.</p>
    <AdminOrderTable v-else v-model:selected="selected" :rows="shown" selectable :aria-busy="status === 'pending'" />

    <p v-if="total > PAGE" class="muted">Showing {{ offset + 1 }}–{{ offset + shown.length }} of {{ total }}.</p>
    <p class="pager">
      <NuxtLink v-if="offset > 0" :to="{ query: { ...route.query, offset: String(Math.max(offset - PAGE, 0)) } }">← Previous page</NuxtLink>
      <NuxtLink v-if="more" :to="{ query: { ...route.query, offset: String(offset + PAGE) } }">Next page →</NuxtLink>
    </p>
  </div>
</template>

<style scoped>
.tabs { display: flex; flex-wrap: wrap; gap: 4px; margin-bottom: 14px; border-bottom: 2px solid var(--paper2); }
.tabs a { padding: 8px 14px; text-decoration: none; font-weight: 600; border-radius: 10px 10px 0 0; color: var(--ink); }
.tabs a[aria-current='page'] { background: #fff; box-shadow: inset 0 -3px 0 var(--amber); }
.printall { display: flex; flex-wrap: wrap; gap: 10px 14px; align-items: center; margin: 0 0 14px; }
.bulk { display: flex; flex-wrap: wrap; gap: 10px; align-items: center; margin-bottom: 14px; }
.pager { display: flex; gap: 24px; }
</style>
