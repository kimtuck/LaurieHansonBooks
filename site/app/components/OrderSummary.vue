<script setup lang="ts">
import { formatCents } from '#shared/catalog'

/** Book total, shipping, tax and grand total (CHK-05). Tax shows as "worked out at checkout" until a state is known. */
defineProps<{
  booksCents: number
  shippingCents: number
  /** Null until the shipping state is known */
  taxCents: number | null
  totalCents: number
  copies: number
}>()
</script>

<template>
  <dl class="summary">
    <div><dt>Books ({{ copies }} {{ copies === 1 ? 'copy' : 'copies' }})</dt><dd>{{ formatCents(booksCents) }}</dd></div>
    <div><dt>Shipping</dt><dd>{{ formatCents(shippingCents) }}</dd></div>
    <div><dt>Sales tax</dt><dd>{{ taxCents === null ? 'At checkout' : formatCents(taxCents) }}</dd></div>
    <div class="total"><dt>{{ taxCents === null ? 'Total before tax' : 'Total' }}</dt><dd>{{ formatCents(totalCents) }}</dd></div>
  </dl>
</template>

<style scoped>
.summary { margin: 0; font-size: 17px; }
.summary div { display: flex; justify-content: space-between; gap: 12px; padding: 7px 0; }
dt { color: var(--soft); font-weight: 600; }
dd { margin: 0; font-weight: 700; }
.total { border-top: 2px solid var(--paper2); margin-top: 6px; padding-top: 12px !important; font-size: 21px; }
.total dt { color: var(--ink); font-weight: 800; }
.total dd { font-weight: 800; }
</style>
