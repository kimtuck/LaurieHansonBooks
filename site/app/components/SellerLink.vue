<script setup lang="ts">
import type { RetailLink } from '#shared/catalog'

/**
 * A link to another seller or a library catalog (CH-02 to CH-04): opens in a new tab, says so, and records an
 * `outbound_click`, the only signal we get for sales made elsewhere (docs/ANALYTICS.md §3).
 */
const props = defineProps<{ link: RetailLink; book: string; title: string }>()
const track = useTrack()
const onClick = () => track('outbound_click', { book: props.book, edition: props.link.editionId, destination: props.link.seller })
</script>

<template>
  <a :href="link.url" target="_blank" rel="noopener" @click="onClick">
    <slot>{{ link.label }}</slot><span class="sr"> ({{ title }}, opens in a new tab)</span>
  </a>
</template>

<style scoped>
.sr { position: absolute; width: 1px; height: 1px; overflow: hidden; clip-path: inset(50%); white-space: nowrap; }
</style>
