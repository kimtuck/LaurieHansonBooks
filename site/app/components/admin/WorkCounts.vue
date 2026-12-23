<script setup lang="ts">
import type { AdminCounts } from '#shared/admin'

/** The dashboard's "what needs doing" cards (BO-04), each opening the matching list */
const props = defineProps<{ counts: AdminCounts }>()
const NuxtLink = resolveComponent('NuxtLink')

const cards = computed(() => [
  { n: props.counts.toSign, label: props.counts.toSign === 1 ? 'copy to sign' : 'copies to sign', to: '/admin/signing', urgent: props.counts.toSign > 0 },
  { n: props.counts.ready, label: props.counts.ready === 1 ? 'parcel ready to mail' : 'parcels ready to mail', to: '/admin/orders?tab=ready', urgent: props.counts.ready > 0 },
  { n: props.counts.attention, label: props.counts.attention === 1 ? 'order needs attention' : 'orders need attention', to: '/admin/orders?tab=attention', urgent: props.counts.attention > 0 },
  { n: props.counts.waiting, label: props.counts.waiting === 1 ? 'pre-ordered copy waiting' : 'pre-ordered copies waiting', to: '/admin/orders?tab=waiting', urgent: false },
  { n: props.counts.unpaidToday, label: 'unpaid checkouts today', to: '/admin/orders?tab=unpaid', urgent: false },
  { n: props.counts.messagesWeek, label: props.counts.messagesWeek === 1 ? 'message this week (in your email)' : 'messages this week (in your email)', to: null, urgent: false },
])
</script>

<template>
  <ul class="cards">
    <li v-for="card in cards" :key="card.label" :class="{ urgent: card.urgent }">
      <component :is="card.to ? NuxtLink : 'div'" :to="card.to ?? undefined" class="card">
        <strong>{{ card.n }}</strong>
        <span>{{ card.label }}</span>
      </component>
    </li>
  </ul>
</template>

<style scoped>
.cards { list-style: none; padding: 0; margin: 0; display: grid; grid-template-columns: repeat(auto-fill, minmax(190px, 1fr)); gap: 14px; }
.card { display: flex; flex-direction: column; height: 100%; background: #fff; border-radius: 14px; padding: 16px 18px; text-decoration: none; border: 2px solid transparent; }
a.card:hover { border-color: var(--wood); }
.urgent .card { border-color: var(--amber); }
strong { font: 700 38px/1 var(--serif); }
span { margin-top: 6px; color: var(--soft); font-size: 15px; }
</style>
