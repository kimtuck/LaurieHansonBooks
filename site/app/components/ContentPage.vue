<script setup lang="ts">
/** The frame for a page of reading: a title, an optional line in Laurie's hand above it, a lead, then the text. */
defineProps<{ title: string; kicker?: string; lead?: string }>()
</script>

<template>
  <article class="wrap content">
    <p v-if="kicker" class="hand">{{ kicker }}</p>
    <h1>{{ title }}</h1>
    <p v-if="lead" class="lead">{{ lead }}</p>
    <div class="body"><slot /></div>
  </article>
</template>

<style scoped>
.content { max-width: 820px; padding-top: 10px; padding-bottom: 60px; }
.hand { font: 500 29px/1.3 var(--hand); color: var(--amber); margin: 0; }
h1 { font-size: 44px; margin-bottom: 12px; }
.lead { font-size: 21px; margin: 0 0 28px; }
.body :deep(h2) { font-size: 28px; margin: 36px 0 10px; }
.body :deep(h3) { font-size: 21px; margin: 24px 0 6px; }
.body :deep(p), .body :deep(li) { max-width: 40em; }
.body :deep(a) { color: var(--amber); font-weight: 700; }
.body :deep(.card) { background: #fff; border-radius: 18px; padding: 22px 24px; margin: 18px 0; }
.body :deep(.draft) { padding: 10px 14px; border-radius: 10px; background: #fff3d6; font-size: 15px; }
@media (max-width: 640px) {
  h1 { font-size: 34px; }
}
</style>
