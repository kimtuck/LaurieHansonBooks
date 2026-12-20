<script setup lang="ts">
const links = [
  { to: '/books', label: 'Books' },
  { to: '/signed-copies', label: 'Signed copies' },
  { to: '/about', label: 'About Laurie' },
  { to: '/libraries-and-schools', label: 'Libraries', more: ' & schools' },
]
const year = new Date().getFullYear()
</script>

<template>
  <div>
    <header class="wrap bar">
      <NuxtLink class="logo" to="/">Laurie Hanson <span>Books</span></NuxtLink>
      <nav aria-label="Main">
        <NuxtLink v-for="link in links" :key="link.to" :to="link.to" :prefetch="false">{{ link.label }}<span v-if="link.more" class="more">{{ link.more }}</span></NuxtLink>
      </nav>
      <NuxtLink class="cart" to="/cart" :prefetch="false">Cart (0)</NuxtLink>
    </header>
    <main><slot /></main>
    <footer>
      <div class="wrap">
        <span>© {{ year }} Laurie Hanson Books · Ramsey, Minnesota</span>
        <nav aria-label="Footer">
          <NuxtLink to="/shipping-returns" :prefetch="false">Shipping &amp; returns</NuxtLink>
          <NuxtLink to="/privacy" :prefetch="false">Privacy</NuxtLink>
          <NuxtLink to="/contact" :prefetch="false">Contact</NuxtLink>
        </nav>
      </div>
    </footer>
  </div>
</template>

<style scoped>
.bar { display: flex; align-items: center; gap: 10px 28px; padding-block: 18px; font-size: 16px; font-weight: 600; }
.logo { font: 700 24px var(--serif); text-decoration: none; margin-right: auto; }
.logo span { font-family: var(--hand); color: var(--amber); font-size: 28px; }
nav { display: flex; flex-wrap: wrap; gap: 6px 28px; }
nav a { text-decoration: none; padding: 4px 0; }
nav a:hover { text-decoration: underline; }
.cart { border: 2px solid var(--ink); border-radius: 999px; padding: 6px 16px; text-decoration: none; white-space: nowrap; }
footer { padding: 40px 0; color: var(--soft); font-size: 15px; }
footer .wrap { display: flex; justify-content: space-between; flex-wrap: wrap; gap: 12px 20px; }
@media (max-width: 900px) {
  .bar { flex-wrap: wrap; }
  .bar nav { order: 3; width: 100%; gap: 4px 20px; }
}
@media (max-width: 480px) {
  .bar { font-size: 15px; gap: 4px 10px; padding-block: 12px; }
  .bar nav { gap: 0 14px; justify-content: space-between; }
  .bar nav a { padding: 10px 0; }
  .logo { font-size: clamp(19px, 6vw, 24px); }
  .logo span { font-size: 1.15em; }
  .cart { padding: 5px 11px; }
  .more { position: absolute; width: 1px; height: 1px; overflow: hidden; clip-path: inset(50%); }
}
</style>
