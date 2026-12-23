<script setup lang="ts">
/**
 * The cart link in the header, with the number of copies. Pages are cached and the same for everyone, so the number
 * is added in the browser once the stored cart is read.
 */
const { count, ready } = useCart()
const label = computed(() => (ready.value ? `Cart (${count.value})` : 'Cart'))
</script>

<template>
  <NuxtLink class="cart" to="/cart" :prefetch="false" :aria-label="ready ? `Cart, ${count} ${count === 1 ? 'book' : 'books'}` : 'Cart'">{{ label }}</NuxtLink>
</template>

<style scoped>
.cart { border: 2px solid var(--ink); border-radius: 999px; padding: 6px 16px; text-decoration: none; white-space: nowrap; }
@media (max-width: 480px) {
  .cart { padding: 5px 11px; }
}
</style>
