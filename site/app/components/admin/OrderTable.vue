<script setup lang="ts">
import { formatWhen, type OrderListRow } from '#shared/admin'
import { formatCents } from '#shared/catalog'

/**
 * The order list (BO-10), oldest first in the work tabs so nothing waits too long. Rows can be ticked for the bulk
 * actions above it (packing slips, mark signed, mark shipped); `selected` holds the ticked orders' ids.
 */
const props = withDefaults(defineProps<{ rows: OrderListRow[]; selectable?: boolean }>(), { selectable: false })
const selected = defineModel<string[]>('selected', { default: () => [] })

const allTicked = computed(() => props.rows.length > 0 && props.rows.every((r) => selected.value.includes(r.id)))
const toggleAll = () => (selected.value = allTicked.value ? [] : props.rows.map((r) => r.id))
const titles = (r: OrderListRow) => [...new Set(r.titles)].join(', ')
</script>

<template>
  <div class="wrap">
    <table v-if="rows.length">
      <caption class="sr">Orders</caption>
      <thead>
        <tr>
          <th v-if="selectable" scope="col"><input type="checkbox" :checked="allTicked" aria-label="Tick every order" @change="toggleAll"></th>
          <th scope="col">Order</th>
          <th scope="col">Ordered</th>
          <th scope="col">Buyer · ships to</th>
          <th scope="col">Books</th>
          <th scope="col">Status</th>
          <th scope="col" class="n">Total</th>
        </tr>
      </thead>
      <tbody>
        <tr v-for="row in rows" :key="row.id" :class="{ ticked: selected.includes(row.id) }">
          <td v-if="selectable"><input v-model="selected" type="checkbox" :value="row.id" :aria-label="`Tick order ${row.label}`"></td>
          <td><NuxtLink :to="`/admin/orders/${row.id}`" class="label">{{ row.label }}</NuxtLink></td>
          <td class="when">{{ formatWhen(row.paidAt ?? row.createdAt) }}</td>
          <td>
            {{ row.name }}
            <span v-if="row.shipName && row.shipName !== row.name" class="muted"> → {{ row.shipName }}</span>
            <span class="muted">, {{ row.shipState }}</span>
          </td>
          <td>
            {{ row.copies }} {{ row.copies === 1 ? 'copy' : 'copies' }}<span class="muted">: {{ titles(row) }}</span>
            <span v-if="row.dedications" class="ded"> · {{ row.dedications }} {{ row.dedications === 1 ? 'dedication' : 'dedications' }}</span>
          </td>
          <td class="badges">
            <AdminStatusBadge v-if="row.paymentStatus !== 'paid'" kind="payment" :status="row.paymentStatus" />
            <AdminStatusBadge v-for="s in row.shipments" :key="s.id" kind="shipment" :status="s.status" />
            <AdminStatusBadge v-if="row.test" kind="test" />
          </td>
          <td class="n">{{ formatCents(row.totalCents) }}</td>
        </tr>
      </tbody>
    </table>
    <p v-else class="panel muted">No orders here.</p>
  </div>
</template>

<style scoped>
.wrap { overflow-x: auto; background: #fff; border-radius: 14px; }
.label { font-weight: 700; white-space: nowrap; }
.when { white-space: nowrap; font-size: 15px; }
.badges { display: flex; flex-wrap: wrap; gap: 4px; }
.ded { font-weight: 600; color: var(--amber); }
.n { text-align: right; font-variant-numeric: tabular-nums; }
.ticked { background: #fdf6e6; }
.sr { position: absolute; width: 1px; height: 1px; overflow: hidden; clip-path: inset(50%); }
</style>
