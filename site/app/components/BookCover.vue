<script setup lang="ts">
import type { CatalogBook } from '#shared/catalog'
import { COVER_ART, coverLabel, placeholderCover } from '~/utils/cover'

/**
 * Covers are SVG so their lettering scales with the cover at every size. Books without cover art get a placeholder
 * with their own title, and bands that follow their availability (coming soon, pre-order).
 */
/** `decorative`: the title is already written beside the cover, so screen readers skip it */
const props = defineProps<{ book: CatalogBook; decorative?: boolean }>()
const label = computed(() => coverLabel(props.book))
const art = computed(() => COVER_ART[props.book.slug])
const placeholder = computed(() => placeholderCover(props.book))
/** Baselines for the title lines, centred on the same point as the original two-line Cara cover (236 and 288). */
const lineY = (i: number) => {
  const { lines, fontSize } = placeholder.value
  const spacing = fontSize * 1.13
  return Math.round(262 - ((lines.length - 1) * spacing) / 2 + i * spacing)
}
</script>

<template>
  <svg
    class="cover"
    viewBox="0 0 300 400"
    :role="decorative ? undefined : 'img'"
    :aria-label="decorative ? undefined : label"
    :aria-hidden="decorative ? 'true' : undefined"
  >
    <template v-if="art === 'inside-art'">
      <image href="/images/good-girl-karma-art.webp" width="300" height="400" />
      <text x="150" y="46" font-size="33" fill="#7b3f12">Good Girl, Karma</text>
    </template>

    <image v-else-if="art === 'cover'" :href="`/images/${book.slug}-cover.webp`" width="300" height="400" />

    <!-- Placeholder until the real cover art is ready -->
    <template v-else>
      <rect width="300" height="400" fill="#37456a" />
      <template v-if="placeholder.topBand">
        <rect width="300" height="58" fill="#f2d59b" />
        <text class="band" x="150" y="39" fill="#3b2f2a">{{ placeholder.topBand }}</text>
      </template>
      <g fill="#f2c879" transform="translate(108 104) scale(1.4)">
        <ellipse cx="9" cy="24" rx="6" ry="8.5" transform="rotate(-20 9 24)" />
        <ellipse cx="22" cy="11" rx="6.5" ry="9.5" transform="rotate(-6 22 11)" />
        <ellipse cx="38" cy="11" rx="6.5" ry="9.5" transform="rotate(6 38 11)" />
        <ellipse cx="51" cy="24" rx="6" ry="8.5" transform="rotate(20 51 24)" />
        <path d="M30 25c-9 0-17 11-17 19 0 6 5 8 9 7 3-1 5-2 8-2s5 1 8 2c4 1 9-1 9-7 0-8-8-19-17-19Z" />
      </g>
      <g :font-size="placeholder.fontSize" fill="#f3e7cf">
        <text v-for="(line, i) in placeholder.lines" :key="i" x="150" :y="lineY(i)">{{ line }}</text>
      </g>
      <template v-if="placeholder.bottomBand">
        <rect y="342" width="300" height="58" fill="#9a5f12" />
        <text class="band" x="150" y="381" fill="#fff">{{ placeholder.bottomBand }}</text>
      </template>
    </template>
  </svg>
</template>

<style scoped>
.cover { width: 100%; height: auto; aspect-ratio: 3 / 4; background: #fff; border-radius: 3px 8px 8px 3px; box-shadow: -5px 9px 20px rgba(59, 47, 42, 0.26); }
text { font-family: var(--serif); font-weight: 700; text-anchor: middle; }
.band { font-family: var(--sans); font-weight: 800; font-size: 28px; letter-spacing: 0.05em; }
</style>
