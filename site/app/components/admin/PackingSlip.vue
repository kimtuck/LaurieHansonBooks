<script setup lang="ts">
import { formatWhen, type PackingSlip } from '#shared/admin'

/**
 * One packing slip (BO-13), one page when printed: who it's for and what's in it, never what it cost, so a gift
 * arrives without its price.
 */
defineProps<{ slip: PackingSlip }>()
</script>

<template>
  <article class="slip">
    <header>
      <p class="brand">Laurie Hanson Books</p>
      <p class="order">Order {{ slip.label }}<span v-if="slip.paidAt"> · {{ formatWhen(slip.paidAt, false) }}</span></p>
    </header>
    <section class="to">
      <h3>Ship to</h3>
      <address>
        {{ slip.ship.name }}<br>
        {{ slip.ship.line1 }}<br>
        <template v-if="slip.ship.line2">{{ slip.ship.line2 }}<br></template>
        {{ slip.ship.city }}, {{ slip.ship.state }} {{ slip.ship.postal }}
      </address>
    </section>
    <section>
      <h3>In this parcel</h3>
      <ol class="items">
        <li v-for="(item, i) in slip.items" :key="i">
          <strong>{{ item.title }}</strong>, signed
          <span v-if="item.dedication" class="ded">“{{ item.dedication }}”</span>
        </li>
      </ol>
    </section>
    <footer>
      <p>Thank you for your order{{ slip.name && slip.name !== slip.ship.name ? `, from ${slip.name}` : '' }}. Happy reading!</p>
      <p class="muted">Questions? laurie-hanson-books.com/contact</p>
    </footer>
  </article>
</template>

<style scoped>
.slip { background: #fff; padding: 28px 32px; border-radius: 12px; max-width: 720px; margin: 0 auto 20px; break-after: page; }
.slip:last-child { break-after: auto; }
header { display: flex; justify-content: space-between; align-items: baseline; border-bottom: 2px solid var(--ink); padding-bottom: 8px; margin-bottom: 16px; }
.brand { font: 700 22px var(--serif); margin: 0; }
.order { margin: 0; font-weight: 600; }
h3 { font-size: 15px; text-transform: uppercase; letter-spacing: 0.06em; color: var(--soft); margin: 14px 0 6px; }
address { font-style: normal; font-size: 20px; line-height: 1.4; }
.items { padding-left: 22px; font-size: 17px; }
.items li { margin-bottom: 6px; }
.ded { display: block; font: 400 20px var(--hand); }
footer { margin-top: 24px; border-top: 1px solid var(--paper2); padding-top: 10px; font-size: 15px; }
@media print { .slip { border-radius: 0; padding: 0; max-width: none; margin: 0; } }
</style>
