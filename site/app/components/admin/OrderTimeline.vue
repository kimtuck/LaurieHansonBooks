<script setup lang="ts">
import { describeLog, formatWhen, type AuditEntry } from '#shared/admin'

/** What happened to an order, and who did it (BO-11), newest first */
const props = defineProps<{ entries: AuditEntry[] }>()
const newestFirst = computed(() => [...props.entries].reverse())
</script>

<template>
  <ol v-if="entries.length" class="timeline">
    <li v-for="(e, i) in newestFirst" :key="i" :class="{ note: e.action === 'note' }">
      <span class="when">{{ formatWhen(e.at) }}</span>
      <span class="what">
        <strong>{{ e.actor }}</strong>{{ e.action === 'note' ? ' wrote: ' : ': ' }}{{ describeLog(e) }}
        <span v-if="e.subject" class="muted"> ({{ e.subject }})</span>
      </span>
    </li>
  </ol>
  <p v-else class="muted">Nothing has been changed yet.</p>
</template>

<style scoped>
.timeline { list-style: none; padding: 0; margin: 0; }
li { display: grid; grid-template-columns: 170px 1fr; gap: 12px; padding: 8px 0; border-bottom: 1px solid var(--paper2); font-size: 16px; }
.when { color: var(--soft); font-size: 14px; }
.note .what { background: #fdf6e6; padding: 4px 8px; border-radius: 6px; white-space: pre-wrap; }
@media (max-width: 560px) { li { grid-template-columns: 1fr; gap: 2px; } }
</style>
