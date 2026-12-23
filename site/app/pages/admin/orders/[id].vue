<script setup lang="ts">
import { SHIPMENT_MOVES, formatWhen, staffShipmentLabel, templateName, trackingUrl, type AdminOrder, type ShipAddress } from '#shared/admin'
import type { FulfilmentStatus } from '#shared/order'
import { formatCents } from '#shared/catalog'
import { errorMessage, fieldMessages } from '~/composables/useAdmin'

definePageMeta({ layout: 'admin' })

const route = useRoute()
const api = useAdminApi()
const id = computed(() => String(route.params.id))
const { data: order, error, refresh } = await useAsyncData(`admin-order-${id.value}`, () => api.get<AdminOrder>(`/api/admin/orders/${id.value}`))
useHead(() => ({ title: `${order.value?.label ?? 'Order'} · Back office` }))

const busy = ref(false)
const message = ref('')
const failure = ref('')
const fields = ref<Record<string, string>>({})
const editing = ref<'address' | `ded-${string}` | `ship-${string}` | null>(null)
const noteForm = ref<{ clear: () => void } | null>(null)

async function act(work: () => Promise<unknown>, done: string, fallback: string) {
  busy.value = true
  failure.value = ''
  fields.value = {}
  try {
    await work()
    message.value = done
    editing.value = null
    await refresh()
    return true
  } catch (e) {
    failure.value = errorMessage(e, fallback)
    fields.value = fieldMessages(e)
    return false
  } finally {
    busy.value = false
  }
}

const move = (shipmentId: string, to: FulfilmentStatus) =>
  act(() => api.post('/api/admin/shipments/status', { ids: [shipmentId], status: to }), `Moved to "${staffShipmentLabel(to)}".`, "That couldn't be changed.")
const ship = (value: { carrier: string; shipments: { id: string; tracking: string }[] }) =>
  act(() => api.post('/api/admin/shipments/ship', value), 'Marked shipped, and the buyer has been emailed.', "That couldn't be marked shipped.")
const saveAddress = (ship: ShipAddress) => act(() => api.post(`/api/admin/orders/${id.value}/address`, ship), 'Address saved.', "The address couldn't be saved.")
const saveDedication = (value: { itemId: string; dedication: string }) =>
  act(() => api.post(`/api/admin/orders/${id.value}/dedication`, value), 'Dedication saved.', "The dedication couldn't be saved.")
async function addNote(text: string) {
  if (await act(() => api.post(`/api/admin/orders/${id.value}/note`, { text }), 'Note added.', "The note couldn't be saved.")) noteForm.value?.clear()
}
const setTest = (test: boolean) =>
  act(() => api.post(`/api/admin/orders/${id.value}/test`, { test }), test ? 'Marked as a test order: reports leave it out.' : 'Marked as a real order.', "That couldn't be changed.")

const itemsIn = (shipmentId: string) => order.value?.items.filter((i) => i.shipmentId === shipmentId) ?? []
const editable = (status: FulfilmentStatus) => status !== 'shipped' && status !== 'cancelled'
const allShipped = computed(() => order.value?.shipments.every((s) => s.status === 'shipped' || s.status === 'cancelled') ?? true)
const refundedCents = computed(() => order.value?.refunds.reduce((sum, r) => sum + r.amountCents, 0) ?? 0)
const paypalUrl = (captureId: string) => `https://www.${order.value?.test ? 'sandbox.' : ''}paypal.com/activity/payment/${encodeURIComponent(captureId)}`
</script>

<template>
  <div v-if="error" class="alert" role="alert">
    {{ error.statusCode === 404 ? 'No such order.' : "This order couldn't load. Please refresh the page." }}
    <NuxtLink to="/admin/orders">Back to orders</NuxtLink>
  </div>
  <div v-else-if="order" class="order">
    <p class="noprint"><NuxtLink to="/admin/orders">← Orders</NuxtLink></p>
    <h1>
      Order {{ order.label }}
      <AdminStatusBadge kind="payment" :status="order.paymentStatus" />
      <AdminStatusBadge v-if="order.test" kind="test" />
    </h1>
    <p class="muted">Ordered {{ formatWhen(order.createdAt) }}<template v-if="order.paidAt"> · paid {{ formatWhen(order.paidAt) }}</template></p>

    <p v-if="message" class="ok" role="status">{{ message }}</p>
    <p v-if="failure && !editing" class="alert" role="alert">{{ failure }}</p>
    <p v-if="order.failureReason" class="warn">{{ order.failureReason }}</p>

    <div class="cols">
      <section class="panel">
        <h2>Buyer</h2>
        <p>
          <strong>{{ order.name }}</strong><br>
          <a :href="`mailto:${order.email}`">{{ order.email }}</a>
          <template v-if="order.phone"><br>{{ order.phone }}</template>
        </p>
        <p class="muted small">{{ order.marketingOptIn ? 'Wants news by email.' : 'No news emails.' }}</p>
        <p v-if="order.source" class="muted small">Came from {{ order.source }}<template v-if="order.medium"> ({{ order.medium }})</template><template v-if="order.campaign">, {{ order.campaign }}</template></p>
      </section>
      <section class="panel">
        <h2>Ship to</h2>
        <AdminAddressEditor
          v-if="editing === 'address'" :address="order.ship" :busy="busy" :error="failure" :fields="fields"
          @save="saveAddress" @cancel="editing = null"
        />
        <template v-else>
          <address>
            {{ order.ship.name }}<br>{{ order.ship.line1 }}<br>
            <template v-if="order.ship.line2">{{ order.ship.line2 }}<br></template>
            {{ order.ship.city }}, {{ order.ship.state }} {{ order.ship.postal }}
          </address>
          <button v-if="!allShipped" class="adm-link" type="button" @click="editing = 'address'">Change address</button>
        </template>
      </section>
    </div>

    <h2>Parcels</h2>
    <section v-for="(s, n) in order.shipments" :key="s.id" class="panel parcel">
      <header>
        <h3>Parcel {{ n + 1 }} <AdminStatusBadge kind="shipment" :status="s.status" /></h3>
        <div v-if="SHIPMENT_MOVES[s.status].length || editable(s.status)" class="moves noprint">
          <button
            v-if="s.status === 'ready' || s.status === 'to_sign' || s.status === 'on_hold'" class="abtn" type="button"
            :disabled="busy" @click="editing = `ship-${s.id}`"
          >
            Mark shipped…
          </button>
          <button v-for="m in SHIPMENT_MOVES[s.status]" :key="m.to" class="abtn quiet" type="button" :disabled="busy" @click="move(s.id, m.to)">{{ m.label }}</button>
          <NuxtLink v-if="editable(s.status)" class="adm-link" :to="`/admin/packing?ids=${s.id}`">Packing slip</NuxtLink>
        </div>
      </header>
      <p v-if="s.status === 'shipped'" class="small">
        Shipped {{ formatWhen(s.shippedAt) }}<template v-if="s.carrier"> by {{ s.carrier }}</template><template v-if="s.tracking">,
          <a v-if="trackingUrl(s.carrier, s.tracking)" :href="trackingUrl(s.carrier, s.tracking)!" target="_blank" rel="noopener">{{ s.tracking }}</a>
          <span v-else>{{ s.tracking }}</span></template>
      </p>
      <AdminShipForm
        v-if="editing === `ship-${s.id}`" :shipments="[{ id: s.id, label: `parcel ${n + 1}` }]" :busy="busy" :error="failure"
        @ship="ship" @cancel="editing = null"
      />
      <ol class="items">
        <li v-for="item in itemsIn(s.id)" :key="item.id">
          <p class="item-head">
            <strong>{{ item.title }}</strong> <span class="muted">· {{ item.format }}<template v-if="item.preorder">, pre-ordered</template> · {{ formatCents(item.priceCents) }}</span>
          </p>
          <AdminDedicationEditor
            v-if="editing === `ded-${item.id}`" :item-id="item.id" :dedication="item.dedication" :busy="busy" :error="failure"
            @save="saveDedication" @cancel="editing = null"
          />
          <template v-else>
            <p v-if="item.dedication" class="dedication">{{ item.dedication }}</p>
            <p v-else class="muted small">Signature only</p>
            <button v-if="editable(s.status)" class="adm-link small noprint" type="button" @click="editing = `ded-${item.id}`">Change dedication</button>
          </template>
        </li>
      </ol>
    </section>

    <div class="cols">
      <section class="panel">
        <h2>Payment</h2>
        <table class="money">
          <tbody>
            <tr><th scope="row">Books</th><td>{{ formatCents(order.booksCents) }}</td></tr>
            <tr><th scope="row">Shipping</th><td>{{ formatCents(order.shippingCents) }}</td></tr>
            <tr><th scope="row">Sales tax</th><td>{{ formatCents(order.taxCents) }}</td></tr>
            <tr class="total"><th scope="row">Total</th><td>{{ formatCents(order.totalCents) }}</td></tr>
            <tr v-if="refundedCents"><th scope="row">Refunded</th><td>−{{ formatCents(refundedCents) }}</td></tr>
          </tbody>
        </table>
        <ul class="plain small">
          <li v-for="p in order.payments" :key="p.captureId">
            PayPal payment <a :href="paypalUrl(p.captureId)" target="_blank" rel="noopener">{{ p.captureId }}</a>: {{ p.status.toLowerCase() }}
            <template v-if="p.feeCents !== null">, PayPal's fee {{ formatCents(p.feeCents) }}</template>
          </li>
        </ul>
        <p class="muted small">Refunds are made in PayPal; they show here a minute or so later and the buyer is emailed.</p>
      </section>
      <section class="panel">
        <h2>Emails</h2>
        <ul v-if="order.emails.length" class="plain small">
          <li v-for="(e, i) in order.emails" :key="i">
            {{ templateName(e.template) }} to {{ e.recipient }}:
            <strong>{{ e.status === 'sent' ? `sent ${formatWhen(e.sentAt)}` : e.status === 'failed' ? 'failed' : 'waiting to send' }}</strong>
            <span v-if="e.lastError && e.status !== 'sent'" class="muted"> ({{ e.lastError }})</span>
          </li>
        </ul>
        <p v-else class="muted">None yet.</p>
        <h2>Reports</h2>
        <p class="small">
          <template v-if="order.test">This is marked as a test order, so reports leave it out.</template>
          <template v-else>This order counts in the reports.</template>
          <button class="adm-link" type="button" :disabled="busy" @click="setTest(!order.test)">{{ order.test ? 'Mark as a real order' : 'Mark as a test order' }}</button>
        </p>
      </section>
    </div>

    <h2>History</h2>
    <section class="panel">
      <AdminOrderTimeline :entries="order.log" />
      <AdminNoteForm ref="noteForm" :busy="busy" @add="addNote" />
    </section>
  </div>
  <p v-else class="muted">Loading…</p>
</template>

<style scoped>
h1 { display: flex; flex-wrap: wrap; gap: 10px; align-items: center; }
.cols { display: grid; grid-template-columns: repeat(auto-fit, minmax(320px, 1fr)); gap: 16px; margin-top: 16px; }
.cols h2 { margin-top: 0; }
.parcel { margin-bottom: 14px; }
.parcel header { display: flex; flex-wrap: wrap; justify-content: space-between; gap: 10px; align-items: center; }
.parcel h3 { margin: 0; display: flex; gap: 10px; align-items: center; }
.moves { display: flex; flex-wrap: wrap; gap: 8px; align-items: center; }
.items { list-style: none; padding: 0; margin: 10px 0 0; }
.items li { border-top: 1px solid var(--paper2); padding: 10px 0; }
.item-head { margin: 0; }
.dedication { margin: 4px 0; font: 400 26px/1.25 var(--hand); white-space: pre-wrap; overflow-wrap: anywhere; }
address { font-style: normal; }
.small { font-size: 15px; }
.money th { text-align: left; font-weight: 400; text-transform: none; letter-spacing: 0; font-size: 16px; color: var(--ink); }
.money td { text-align: right; font-variant-numeric: tabular-nums; }
.money .total th, .money .total td { font-weight: 700; }
.plain { list-style: none; padding: 0; }
.plain li { margin-bottom: 6px; overflow-wrap: anywhere; }
.adm-link { color: var(--ink); margin-left: 6px; }
</style>
