<script setup lang="ts">
import { ageRange, type CatalogBook } from '#shared/catalog'
import { bookColor } from '~/data/books'

/**
 * Books spaced evenly along a shelf, each above its own equal-width section of the age guide
 * (so the guide is deliberately not to scale). Adding a book adds a section.
 */
defineProps<{ books: CatalogBook[] }>()

// Decorative spines that fill the shelf on both sides of every book: [height in px, color]
const left: [number, string][] = [[150, '#d7b79a'], [118, '#e0b3a6'], [166, '#b4cfa8']]
const right: [number, string][] = [[132, '#c7b2d8'], [104, '#e6c98e'], [158, '#a9c3d6']]
</script>

<template>
  <div>
    <ul class="shelf">
      <li v-for="book in books" :key="book.slug" class="slot">
        <span class="spines" aria-hidden="true">
          <i v-for="[height, color] in left" :key="color" :style="{ height: `${height}px`, background: color }" />
        </span>
        <a class="book" :href="`#${book.slug}`">
          <BookCover :book="book" />
          <span v-if="book.award" class="badge">{{ book.award }}</span>
          <span class="ages">Ages {{ ageRange(book) }}<small>{{ book.stage }}</small></span>
        </a>
        <span class="spines" aria-hidden="true">
          <i v-for="[height, color] in right" :key="color" :style="{ height: `${height}px`, background: color }" />
        </span>
      </li>
    </ul>
    <!-- Repeats the links above for mouse and touch, so it is hidden from keyboards and screen readers -->
    <div class="guide" aria-hidden="true">
      <div v-for="book in books" :key="book.slug" class="section">
        <a class="span" :href="`#${book.slug}`" tabindex="-1" :style="{ background: bookColor(book.slug) }">Ages {{ ageRange(book) }} · {{ book.stage }}</a>
        <span>{{ book.ageFrom }}</span><span class="to">{{ book.ageTo }}</span>
      </div>
    </div>
  </div>
</template>

<style scoped>
.shelf { position: relative; display: flex; align-items: flex-end; list-style: none; margin: 0; padding: 44px 0 18px; }
.shelf::after {
  content: ''; position: absolute; inset: auto -10px 0; height: 18px; border-radius: 3px;
  background: linear-gradient(var(--wood), var(--wood-dark)); box-shadow: 0 10px 18px rgba(80, 50, 20, 0.22);
}
.slot { flex: 1; display: flex; align-items: flex-end; justify-content: center; gap: 14px; min-width: 0; }
.spines { flex: 1; display: flex; align-items: flex-end; justify-content: space-evenly; gap: 2px; }
.spines i { flex: 1; max-width: 27px; border-radius: 3px 3px 0 0; opacity: 0.55; }
.book { position: relative; flex: none; width: min(176px, 15vw); text-decoration: none; transition: transform 0.2s; }
.book:hover { transform: translateY(-8px); }
.badge {
  position: absolute; left: -26px; bottom: 8px; width: 78px; height: 78px; display: grid; place-items: center; padding: 6px;
  border: 3px solid #fff; border-radius: 50%; background: var(--amber); color: #fff; box-shadow: 0 4px 10px rgba(0, 0, 0, 0.2);
  font-size: 10px; font-weight: 800; line-height: 1.1; text-align: center; text-transform: uppercase; transform: rotate(-8deg);
}
.ages { display: none; }

.guide { display: flex; gap: 4px; margin-top: 28px; font-size: 13px; color: var(--soft); }
.section { flex: 1; display: flex; flex-wrap: wrap; justify-content: space-between; }
.span { width: 100%; border-radius: 999px; color: #fff; font-weight: 800; line-height: 24px; text-align: center; text-decoration: none; margin-bottom: 2px; }
.span:hover { text-decoration: underline; }
/* neighbouring sections share an age, so only the last one shows its upper bound */
.section:not(:last-child) .to { display: none; }

@media (max-width: 900px) {
  /* the age labels hang below the shelf: 26px gap holds the board, 46px holds the label */
  .shelf { gap: 10px; padding: 20px 0 0; }
  .shelf::after { bottom: 54px; }
  .spines, .guide { display: none; }
  .book { width: 100%; }
  .badge { width: 34%; height: auto; aspect-ratio: 1; min-width: 46px; bottom: 78px; left: -6px; padding: 2px; border-width: 2px; font-size: clamp(6px, 1.25vw, 10px); }
  .ages { display: block; height: 46px; margin-top: 26px; font-size: 15px; font-weight: 800; line-height: 1.3; text-align: center; }
  .ages small { display: block; font-size: 12px; font-weight: 600; color: var(--soft); }
}
@media (max-width: 560px) {
  /* too small to read on the cover; the award appears in full in the book list */
  .badge { display: none; }
}
</style>
