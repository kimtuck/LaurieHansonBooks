<script setup lang="ts">
import type { Book } from '~/data/books'

/** Covers are SVG so their lettering scales with the cover at every size. */
const props = defineProps<{ book: Book }>()
const label = computed(() => {
  if (props.book.status === 'preorder') return `${props.book.title}. Coming soon, pre-order now`
  // We don't have this book's real front cover yet, so this is inside art with our own lettering
  if (props.book.slug === 'good-girl-karma') return `${props.book.title}: an illustration from the book`
  return `Cover of ${props.book.title}`
})
</script>

<template>
  <svg class="cover" viewBox="0 0 300 400" role="img" :aria-label="label">
    <template v-if="book.slug === 'good-girl-karma'">
      <image href="/images/good-girl-karma-art.webp" width="300" height="400" />
      <text x="150" y="46" font-size="33" fill="#7b3f12">Good Girl, Karma</text>
    </template>

    <image v-else-if="book.slug === 'treasures-gift'" href="/images/treasures-gift-cover.webp" width="300" height="400" />

    <!-- Placeholder until the real cover art is ready -->
    <template v-else>
      <rect width="300" height="400" fill="#37456a" />
      <rect width="300" height="58" fill="#f2d59b" />
      <text class="band" x="150" y="39" fill="#3b2f2a">COMING SOON</text>
      <g fill="#f2c879" transform="translate(108 104) scale(1.4)">
        <ellipse cx="9" cy="24" rx="6" ry="8.5" transform="rotate(-20 9 24)" />
        <ellipse cx="22" cy="11" rx="6.5" ry="9.5" transform="rotate(-6 22 11)" />
        <ellipse cx="38" cy="11" rx="6.5" ry="9.5" transform="rotate(6 38 11)" />
        <ellipse cx="51" cy="24" rx="6" ry="8.5" transform="rotate(20 51 24)" />
        <path d="M30 25c-9 0-17 11-17 19 0 6 5 8 9 7 3-1 5-2 8-2s5 1 8 2c4 1 9-1 9-7 0-8-8-19-17-19Z" />
      </g>
      <g font-size="46" fill="#f3e7cf">
        <text x="150" y="236">Cara</text>
        <text x="150" y="288">Nose It All</text>
      </g>
      <rect y="342" width="300" height="58" fill="#9a5f12" />
      <text class="band" x="150" y="381" fill="#fff">PRE-ORDER NOW</text>
    </template>
  </svg>
</template>

<style scoped>
.cover { width: 100%; height: auto; aspect-ratio: 3 / 4; background: #fff; border-radius: 3px 8px 8px 3px; box-shadow: -5px 9px 20px rgba(59, 47, 42, 0.26); }
text { font-family: var(--serif); font-weight: 700; text-anchor: middle; }
.band { font-family: var(--sans); font-weight: 800; font-size: 28px; letter-spacing: 0.05em; }
</style>
