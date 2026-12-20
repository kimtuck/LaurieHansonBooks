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
    </section>
  </NuxtLayout>
</template>
