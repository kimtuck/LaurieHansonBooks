<script setup lang="ts">
/** A short ranked table: top pages, clicks to other sellers, payment failures */
defineProps<{ caption: string; columns: string[]; rows: (string | number)[][]; empty?: string }>()
</script>

<template>
  <div>
    <table v-if="rows.length">
      <caption class="cap">{{ caption }}</caption>
      <thead>
        <tr><th v-for="c in columns" :key="c" scope="col">{{ c }}</th></tr>
      </thead>
      <tbody>
        <tr v-for="(row, i) in rows" :key="i">
          <td v-for="(cell, j) in row" :key="j" :class="{ n: typeof cell === 'number' }">{{ cell }}</td>
        </tr>
      </tbody>
    </table>
    <p v-else class="muted"><strong>{{ caption }}:</strong> {{ empty ?? 'none in these dates.' }}</p>
  </div>
</template>

<style scoped>
.cap { text-align: left; font: 700 18px var(--serif); padding-bottom: 6px; }
.n { font-variant-numeric: tabular-nums; text-align: right; }
td { word-break: break-word; }
</style>
