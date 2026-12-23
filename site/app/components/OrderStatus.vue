<script setup lang="ts">
import { expectedLabel, formatCents } from '#shared/catalog'
import { paymentLabel, shipmentLabel, trackingUrl, type OrderView } from '#shared/order'

/**
 * An order as its buyer sees it (POST-01, POST-02): payment, each shipment, the books with their dedications, the
 * address and the totals. Dedications are shown as text, never HTML (SEC-06).
 */
const props = defineProps<{ order: OrderView }>()
const address = computed(() => {
  const s = props.order.ship
  return [s.name, s.line1, s.line2, `${s.city}, ${s.state} ${s.postal}`].filter(Boolean)
})
const placed = computed(() => new Date(props.order.createdAt).toLocaleDateString('en-US', { year: 'numeric', month: 'long', day: 'numeric', timeZone: 'America/Chicago' }))
const totals = computed(() => {
  const o = props.order
  const rows: [string, number][] = [['Books', o.booksCents], ['Shipping', o.shippingCents]]
  if (o.taxCents) rows.push(['Sales tax', o.taxCents])
  return rows
})
</script>

<template>
  <div class="status">
    <div class="top">
      <div>
        <h2>Order {{ order.label }}</h2>
        <p class="muted">Placed {{ placed }}</p>
      </div>
      <p class="badge" :class="order.paymentStatus">{{ paymentLabel(order.paymentStatus) }}</p>
    </div>

    <section v-if="order.shipments.length" aria-labelledby="ship-title">
      <h3 id="ship-title">Shipping</h3>
      <ul class="shipments">
        <li v-for="(s, i) in order.shipments" :key="i">
          <strong>{{ shipmentLabel(s.status) }}</strong><template v-if="s.status === 'waiting_for_release' && order.expectedRelease">, expected {{ expectedLabel(order.expectedRelease) }}</template>
          <span class="muted"> · {{ [...new Set(s.titles)].join(', ') }}</span>
          <template v-if="s.tracking">
            <br>Tracking: {{ s.carrier ? `${s.carrier} ` : '' }}<a v-if="trackingUrl(s.carrier, s.tracking)" :href="trackingUrl(s.carrier, s.tracking)!" target="_blank" rel="noopener">{{ s.tracking }}</a><template v-else>{{ s.tracking }}</template>
          </template>
        </li>
      </ul>
    </section>
    <p v-else-if="order.paymentStatus === 'pending'" class="note">PayPal is still confirming your payment. This page updates once it has; we'll email you too.</p>

    <section aria-labelledby="books-title">
      <h3 id="books-title">Your books</h3>
      <ul class="items">
        <li v-for="(item, i) in order.items" :key="i">
          <div class="row">
            <strong>{{ item.title }}<template v-if="item.preorder"> <small>(pre-order)</small></template></strong>
            <span>{{ formatCents(item.priceCents) }}</span>
          </div>
          <p v-if="item.dedication" class="ded">“{{ item.dedication }}”</p>
          <p v-else class="muted small">Laurie's signature only</p>
        </li>
      </ul>
      <dl class="totals">
        <div v-for="[k, v] in totals" :key="k"><dt>{{ k }}</dt><dd>{{ formatCents(v) }}</dd></div>
        <div class="total"><dt>Total</dt><dd>{{ formatCents(order.totalCents) }}</dd></div>
      </dl>
    </section>

    <section aria-labelledby="addr-title">
      <h3 id="addr-title">Sending to</h3>
      <p class="addr"><template v-for="(line, i) in address" :key="i">{{ line }}<br></template></p>
    </section>
  </div>
</template>

<style scoped>
.status { background: #fff; border-radius: 18px; padding: 24px 26px; }
.top { display: flex; justify-content: space-between; align-items: flex-start; gap: 12px; flex-wrap: wrap; }
h2 { font-size: 26px; margin: 0; }
h3 { font-size: 19px; margin: 22px 0 8px; }
.muted { color: var(--soft); margin: 0; }
.small { font-size: 14px; }
.badge { margin: 0; padding: 6px 14px; border-radius: 999px; font-weight: 800; font-size: 15px; background: #fff3d6; }
.badge.paid { background: #e1f0d8; color: #2f5222; }
.badge.failed, .badge.refunded { background: #fbe3e0; color: #7d1d14; }
.shipments, .items { list-style: none; margin: 0; padding: 0; }
.shipments li { padding: 8px 0; border-top: 1px solid var(--paper2); }
.items li { padding: 10px 0; border-top: 1px solid var(--paper2); }
.row { display: flex; justify-content: space-between; gap: 12px; }
.ded { margin: 4px 0 0; font: 500 22px/1.25 var(--hand); white-space: pre-line; overflow-wrap: anywhere; }
.totals { margin: 8px 0 0; }
.totals div { display: flex; justify-content: space-between; padding: 4px 0; }
.totals dt { color: var(--soft); }
.totals dd { margin: 0; font-weight: 700; }
.totals .total { font-size: 19px; border-top: 2px solid var(--paper2); padding-top: 8px; margin-top: 4px; }
.totals .total dt { color: var(--ink); font-weight: 800; }
.note { margin: 16px 0 0; padding: 10px 14px; border-radius: 10px; background: #fff3d6; }
.addr { margin: 0; }
</style>
