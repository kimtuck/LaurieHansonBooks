<script setup lang="ts">
/** Where the signup form lands when the browser posts it itself, without JavaScript (server/api/signup.post.ts). */
useSeoMeta({ title: 'Thanks for signing up | Laurie Hanson Books', robots: 'noindex' })
</script>

<template>
  <section class="wrap center">
    <p class="hand">Thank you!</p>
    <h1>Please check your inbox</h1>
    <p class="sub">We've sent you an email with a link to confirm your address. If it hasn't arrived in a few minutes, look in your spam or promotions folder.</p>
    <NuxtLink class="btn" to="/">Back to the books</NuxtLink>
  </section>
</template>

<style scoped>
.hand { font: 500 29px/1.3 var(--hand); color: var(--amber); margin: 0; }
</style>
