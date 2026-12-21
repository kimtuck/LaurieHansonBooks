<script setup lang="ts">
import type { GalleryPage } from '~/data/books'

/**
 * A look inside the book (BK-04, BK-08), moved only by the reader: never on its own. The pages sit in a strip that
 * scrolls sideways, so swiping, the keyboard and pages without JavaScript all work. The buttons and the page count
 * are added on top. The last card sends the reader to the buying panel. The page-turning viewer (BK-07) comes later
 * and falls back to this.
 */
const props = defineProps<{
  title: string
  pages: GalleryPage[]
  /** Where the last card leads, e.g. '#buy' */
  ctaHref: string
  ctaLabel: string
}>()

const id = useId()
const track = ref<HTMLElement>()
const current = ref(0)
const ready = ref(false)
/** The pages, plus the closing card */
const count = computed(() => props.pages.length + 1)

/** Where a button sent the strip; scroll events on the way there don't change the page count */
let heading: { index: number; until: number } | null = null

const onScroll = () => {
  const el = track.value
  if (!el) return
  if (heading) {
    const arrived = Math.abs(el.scrollLeft - heading.index * el.clientWidth) < 2
    if (!arrived && Date.now() < heading.until) return
    heading = null
  }
  current.value = Math.min(count.value - 1, Math.round(el.scrollLeft / el.clientWidth))
}

const go = (index: number) => {
  const el = track.value
  if (!el) return
  const target = Math.max(0, Math.min(count.value - 1, index))
  const smooth = !window.matchMedia('(prefers-reduced-motion: reduce)').matches
  heading = { index: target, until: Date.now() + 1000 }
  el.scrollTo({ left: target * el.clientWidth, behavior: smooth ? 'smooth' : 'auto' })
  current.value = target
}

onMounted(() => {
  ready.value = true
  onScroll()
})

const status = computed(() => (current.value < props.pages.length ? `Page ${current.value + 1} of ${props.pages.length}` : 'End of the preview'))
</script>

<template>
  <div class="gallery">
    <div
      :id="id"
      ref="track"
      class="track"
      tabindex="0"
      role="region"
      :aria-label="`Pages from ${title}. Scroll sideways, or use the buttons, to see more.`"
      @scroll.passive="onScroll"
    >
      <figure v-for="(page, i) in pages" :key="page.src" class="slide">
        <img
          :src="page.src"
          :srcset="page.srcset"
          sizes="(max-width: 900px) 90vw, 560px"
          :width="page.width"
          :height="page.height"
          :alt="page.alt"
          :loading="i === 0 ? 'eager' : 'lazy'"
          decoding="async"
        >
      </figure>
      <div class="slide end">
        <p class="hand">Want to read the rest?</p>
        <p>Get your own copy, signed by Laurie.</p>
        <a class="btn" :href="ctaHref">{{ ctaLabel }}</a>
      </div>
    </div>

    <div v-if="ready" class="controls">
      <button type="button" class="arrow" :disabled="current === 0" :aria-controls="id" @click="go(current - 1)">
        <span aria-hidden="true">←</span> Previous
      </button>
      <span class="count" aria-live="polite">{{ status }}</span>
      <button type="button" class="arrow" :disabled="current === count - 1" :aria-controls="id" @click="go(current + 1)">
        Next <span aria-hidden="true">→</span>
      </button>
    </div>
  </div>
</template>

<style scoped>
.track {
  display: flex; overflow-x: auto; scroll-snap-type: x mandatory; overscroll-behavior-x: contain;
  background: #fff; border-radius: 18px; scrollbar-width: thin;
}
.slide { flex: 0 0 100%; scroll-snap-align: start; margin: 0; display: grid; place-items: center; padding: 20px; aspect-ratio: 4 / 3; }
.slide img { width: auto; height: auto; max-width: 100%; max-height: 100%; object-fit: contain; }
.end { text-align: center; align-content: center; gap: 4px; }
.end p { margin: 0; }
.end .btn { margin-top: 14px; }
.hand { font: 500 30px/1.2 var(--hand); color: var(--amber); }
.controls { display: flex; align-items: center; justify-content: space-between; gap: 12px; margin-top: 12px; }
.arrow {
  min-height: 44px; padding: 8px 18px; border: 2px solid var(--ink); border-radius: 999px; background: transparent;
  color: var(--ink); font: 700 16px var(--sans); cursor: pointer;
}
.arrow:hover:not(:disabled) { background: var(--ink); color: var(--paper); }
.arrow:disabled { opacity: 0.35; cursor: default; }
.count { font-size: 15px; font-weight: 700; color: var(--soft); text-align: center; }
@media (max-width: 480px) {
  .slide { padding: 10px; }
  .arrow { padding-inline: 12px; }
}
</style>
