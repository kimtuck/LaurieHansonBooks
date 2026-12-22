<script setup lang="ts">
/**
 * The switch on the privacy page that stops this site's own visit counting in this browser (ANALYTICS §5,
 * TECHNICAL_DESIGN §7). Kept in local storage; nothing is sent about the choice.
 */
const visit = useVisit()
const on = ref(true)
const ready = ref(false)
onMounted(() => {
  on.value = visit.enabled()
  ready.value = true
})
function toggle() {
  on.value = !on.value
  visit.setEnabled(on.value)
}
</script>

<template>
  <div class="optout">
    <p class="state" role="status">
      <template v-if="!ready">Checking this browser's setting…</template>
      <template v-else-if="on">Visit counting is <strong>on</strong> in this browser.</template>
      <template v-else>Visit counting is <strong>off</strong> in this browser. Nothing about your visits is sent.</template>
    </p>
    <button type="button" class="btn ghost" :disabled="!ready" :aria-pressed="!on" @click="toggle">
      {{ on ? 'Turn off visit counting' : 'Turn visit counting back on' }}
    </button>
  </div>
</template>

<style scoped>
.optout { background: #fff; border-radius: 14px; padding: 16px 20px; }
.state { margin: 0 0 10px; }
.btn { min-height: 44px; cursor: pointer; font-family: var(--sans); }
</style>
