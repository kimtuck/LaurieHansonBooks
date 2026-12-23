<script setup lang="ts">
import { staffPaymentLabel, staffShipmentLabel } from '#shared/admin'
import type { FulfilmentStatus, PaymentStatus } from '#shared/order'

/** A payment or shipment status as a coloured label; the words carry the meaning, the colour only helps */
const props = defineProps<
  { kind: 'payment'; status: PaymentStatus } | { kind: 'shipment'; status: FulfilmentStatus } | { kind: 'test'; status?: never }
>()

const label = computed(() =>
  props.kind === 'test' ? 'Test order' : props.kind === 'payment' ? staffPaymentLabel(props.status) : staffShipmentLabel(props.status),
)
const tone = computed(() => {
  if (props.kind === 'test') return 'grey'
  const s = props.status
  if (['paid', 'shipped'].includes(s)) return 'green'
  if (['to_sign', 'ready'].includes(s)) return 'amber'
  if (['needs_review', 'on_hold', 'failed'].includes(s)) return 'red'
  if (['waiting_for_release', 'pending'].includes(s)) return 'blue'
  return 'grey'
})
</script>

<template>
  <span class="badge" :class="tone">{{ label }}</span>
</template>

<style scoped>
.badge { display: inline-block; padding: 2px 10px; border-radius: 999px; font-size: 13px; font-weight: 700; white-space: nowrap; border: 1.5px solid; }
.green { background: #e3f0dc; border-color: #4a7a38; color: #2f5222; }
.amber { background: #fdf0d4; border-color: #9a5f12; color: #6f430a; }
.red { background: #fbe3dc; border-color: #b4441f; color: #82300f; }
.blue { background: #e1ecf5; border-color: #3b729e; color: #24506f; }
.grey { background: #eee9e2; border-color: #8a7e75; color: #4f4640; }
</style>
