<script setup lang="ts">
import { formatCents } from '#shared/catalog'
import { rate, type Report } from '#shared/reports'

/** The last 30 days against the 30 before (ANALYTICS §7.1). Orders and revenue are exact; visits are estimates */
const props = defineProps<{ current: Report; previous: Report }>()

const conversion = (r: Report) => rate(r.funnel[5] ?? 0, r.visits)
const rows = computed(() => [
  { label: 'Visits', now: props.current.visits, before: props.previous.visits, show: String(props.current.visits), note: 'estimate' },
  { label: 'Paid orders', now: props.current.sales.orders, before: props.previous.sales.orders, show: String(props.current.sales.orders) },
  { label: 'Revenue', now: props.current.sales.revenueCents, before: props.previous.sales.revenueCents, show: formatCents(props.current.sales.revenueCents), note: 'books, after refunds' },
  {
    label: 'Conversion',
    now: conversion(props.current) ?? 0,
    before: conversion(props.previous) ?? 0,
    show: conversion(props.current) === null ? '–' : `${conversion(props.current)}%`,
    note: props.current.visits < 100 ? 'too few visits to judge' : 'visits that bought',
  },
])
const change = (now: number, before: number) => (now === before ? 'same as before' : now > before ? 'up from before' : 'down from before')
</script>

<template>
  <ul class="summary">
    <li v-for="row in rows" :key="row.label">
      <span class="label">{{ row.label }}</span>
      <strong>{{ row.show }}</strong>
      <span class="change" :class="row.now > row.before ? 'up' : row.now < row.before ? 'down' : ''">
        {{ change(row.now, row.before) }}<template v-if="row.label === 'Revenue'"> ({{ formatCents(row.before) }})</template><template v-else-if="row.label !== 'Conversion'"> ({{ row.before }})</template>
      </span>
      <span v-if="row.note" class="note">{{ row.note }}</span>
    </li>
  </ul>
</template>

<style scoped>
.summary { list-style: none; padding: 0; margin: 0; display: grid; grid-template-columns: repeat(auto-fill, minmax(200px, 1fr)); gap: 14px; }
li { background: #fff; border-radius: 14px; padding: 16px 18px; display: flex; flex-direction: column; gap: 2px; }
.label { font-weight: 700; font-size: 15px; }
strong { font: 700 32px/1.1 var(--serif); }
.change { font-size: 14px; color: var(--soft); }
.up { color: #2f5222; }
.down { color: #82300f; }
.note { font-size: 13px; color: var(--soft); font-style: italic; }
</style>
