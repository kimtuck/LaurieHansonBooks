<script setup lang="ts">
import { formatCents } from '#shared/catalog'
import { addDays, isDay, minnesotaDay, type Report } from '#shared/reports'

definePageMeta({ layout: 'admin' })
useHead({ title: 'Reports · Back office' })

const route = useRoute()
const router = useRouter()
const api = useAdminApi()
const today = minnesotaDay(new Date())
const from = ref(isDay(route.query.from) ? route.query.from : addDays(today, -29))
const to = ref(isDay(route.query.to) ? route.query.to : today)

const { data, error } = await useAsyncData(
  'admin-report',
  () => api.get<{ from: string; to: string; report: Report; includesTest: boolean }>('/api/admin/reports', { from: route.query.from, to: route.query.to }),
  { watch: [() => route.query] },
)
const apply = () => router.push({ query: { from: from.value, to: to.value } })
function preset(days: number) {
  from.value = addDays(today, -(days - 1))
  to.value = today
  void apply()
}

const r = computed(() => data.value?.report)
const pages = computed(() => (r.value?.topPages ?? []).map((p) => [p.page, p.views, p.visits]))
const outbound = computed(() => (r.value?.outbound ?? []).map((o) => [o.destination, o.clicks, o.visits]))
const failures = computed(() => (r.value?.failures ?? []).map((f) => [f.reason, f.count]))
</script>

<template>
  <div>
    <h1>Reports</h1>
    <form class="dates" @submit.prevent="apply">
      <p><label for="rp-from">From</label><input id="rp-from" v-model="from" type="date" :max="to"></p>
      <p><label for="rp-to">To</label><input id="rp-to" v-model="to" type="date" :max="today"></p>
      <button class="abtn" type="submit">Show</button>
      <button class="abtn quiet" type="button" @click="preset(7)">Last 7 days</button>
      <button class="abtn quiet" type="button" @click="preset(30)">Last 30 days</button>
      <button class="abtn quiet" type="button" @click="preset(365)">Last year</button>
    </form>
    <p class="muted small">
      Days are Minnesota days. Visits are estimates: people who turn off visit counting, or block it, aren't seen. Orders and money are exact.
      <template v-if="data?.includesTest"> This is the test site, so practice visits and orders are included.</template>
      <template v-else> Test orders, and visits from devices marked as yours, are left out.</template>
    </p>
    <p v-if="error" class="alert" role="alert">The report couldn't load. Please refresh the page.</p>
    <template v-else-if="r">
      <section class="panel">
        <h2>Sales</h2>
        <ul class="sales">
          <li><strong>{{ r.sales.orders }}</strong> paid orders</li>
          <li><strong>{{ r.sales.items }}</strong> books</li>
          <li><strong>{{ formatCents(r.sales.revenueCents) }}</strong> revenue <span class="muted">(books, after {{ formatCents(r.sales.refundedCents) }} refunded; without shipping or tax)</span></li>
          <li><strong>{{ r.visits }}</strong> visits, <strong>{{ r.pageViews }}</strong> pages viewed</li>
        </ul>
      </section>
      <h2>From visit to order</h2>
      <section class="panel"><AdminFunnelTable :report="r" /></section>
      <div class="cols">
        <section class="panel"><AdminTopList caption="Most-viewed pages" :columns="['Page', 'Views', 'Visits']" :rows="pages" /></section>
        <section class="panel">
          <AdminTopList caption="Clicks to Amazon and libraries" :columns="['Went to', 'Clicks', 'Visits']" :rows="outbound" />
        </section>
        <section class="panel"><AdminTopList caption="Payments that didn't go through" :columns="['Reason', 'Times']" :rows="failures" empty="none in these dates." /></section>
      </div>
    </template>
  </div>
</template>

<style scoped>
.dates { display: flex; flex-wrap: wrap; gap: 10px 14px; align-items: flex-end; }
.dates p { margin: 0; display: flex; flex-direction: column; gap: 3px; }
.small { font-size: 15px; }
.sales { list-style: none; padding: 0; margin: 0; display: flex; flex-wrap: wrap; gap: 8px 28px; }
.sales strong { font: 700 24px var(--serif); }
.panel h2 { margin-top: 0; }
.cols { display: grid; grid-template-columns: repeat(auto-fit, minmax(320px, 1fr)); gap: 16px; margin-top: 16px; }
</style>
