<script setup lang="ts">
import type { NuxtError } from '#app'

const props = defineProps<{ error: NuxtError }>()
const notFound = computed(() => props.error.statusCode === 404)
useHead({ title: () => (notFound.value ? 'Page not found' : 'Something went wrong') + ' | Laurie Hanson Books' })
</script>

<template>
  <NuxtLayout>
    <section class="wrap center">
      <h1>{{ notFound ? "We can't find that page" : 'Something went wrong' }}</h1>
      <p class="sub">{{ notFound ? 'It may have moved, or it may not be ready yet.' : 'Please try again in a moment.' }}</p>
      <a class="btn" href="/">Back to the books</a>
      <nav v-if="notFound" class="links" aria-label="Helpful links">
        <p>Or try:</p>
        <ul>
          <li><a href="/books">All the books</a></li>
          <li><a href="/signed-copies">Signed copies</a></li>
          <li><a href="/about">About Laurie</a></li>
          <li><a href="/contact">Contact</a></li>
        </ul>
      </nav>
    </section>
  </NuxtLayout>
</template>

<style scoped>
.links { margin-top: 28px; }
.links p { margin: 0 0 6px; color: var(--soft); }
.links ul { display: flex; flex-wrap: wrap; justify-content: center; gap: 6px 22px; list-style: none; margin: 0; padding: 0; }
.links a { display: inline-block; padding: 6px 0; font-weight: 700; color: var(--amber); }
</style>
