<script setup lang="ts">
import { formatWhen, type SigningCopy } from '#shared/admin'

/**
 * The signing sheet (BO-12): every copy waiting to be signed, grouped by book, each with its dedication written out
 * large and exactly as the buyer typed it. Prints cleanly; ticking copies lets the page mark them signed.
 */
const props = withDefaults(defineProps<{ copies: SigningCopy[]; selectable?: boolean }>(), { selectable: false })
const selected = defineModel<string[]>('selected', { default: () => [] })

const books = computed(() => {
  const groups = new Map<string, { title: string; copies: SigningCopy[] }>()
  for (const c of props.copies) {
    const g = groups.get(c.bookSlug) ?? { title: c.title, copies: [] }
    g.copies.push(c)
    groups.set(c.bookSlug, g)
  }
  return [...groups.values()]
})
</script>

<template>
  <div class="sheet">
    <p v-if="!copies.length" class="panel muted">Nothing to sign right now.</p>
    <section v-for="book in books" :key="book.title" class="book">
      <h2>{{ book.title }} <span class="count">· {{ book.copies.length }} {{ book.copies.length === 1 ? 'copy' : 'copies' }}</span></h2>
      <ol class="copies">
        <li v-for="c in book.copies" :key="c.itemId" class="copy">
          <label v-if="selectable" class="tick noprint">
            <input v-model="selected" type="checkbox" :value="c.shipmentId" :aria-label="`Tick ${c.label} copy ${c.position}`">
          </label>
          <span class="box print-only" aria-hidden="true" />
          <div class="body">
            <p class="meta">
              <strong>{{ c.label }}</strong>, copy {{ c.position }} · for {{ c.shipName }}
              <span class="muted"> · paid {{ formatWhen(c.paidAt, false) }}</span>
            </p>
            <p v-if="c.dedication" class="dedication">{{ c.dedication }}</p>
            <p v-else class="sig">Signature only</p>
          </div>
        </li>
      </ol>
    </section>
  </div>
</template>

<style scoped>
.book { margin-bottom: 24px; }
.count { font: 400 18px var(--sans); color: var(--soft); }
.copies { list-style: none; padding: 0; margin: 0; display: flex; flex-direction: column; gap: 10px; }
.copy { display: flex; gap: 12px; align-items: flex-start; background: #fff; border-radius: 12px; padding: 12px 16px; break-inside: avoid; }
.tick input { width: 22px; height: 22px; margin-top: 4px; }
.body { flex: 1; }
.meta { margin: 0 0 4px; font-size: 15px; }
.dedication { margin: 0; font: 400 30px/1.25 var(--hand); color: var(--ink); white-space: pre-wrap; overflow-wrap: anywhere; }
.sig { margin: 0; font-style: italic; color: var(--soft); }
.box, .print-only { display: none; }
@media print {
  .copy { border: 1px solid #999; border-radius: 0; padding: 8px 10px; }
  .box { display: block; width: 18px; height: 18px; border: 2px solid #000; margin-top: 4px; }
  .dedication { font-size: 24px; }
}
</style>
