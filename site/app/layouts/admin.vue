<script setup lang="ts">
/**
 * The back office's frame (TECHNICAL_DESIGN §12): its own header and navigation, nothing from the public site, and
 * none of it when printing (signing sheets and packing slips).
 */
const route = useRoute()
const { me, load } = useAdminMe()
const signingIn = computed(() => route.path === '/admin/sign-in')
const links = computed(() => [
  { to: '/admin', label: 'Dashboard', exact: true },
  { to: '/admin/orders', label: 'Orders' },
  { to: '/admin/signing', label: 'Signing sheet' },
  ...(me.value?.role === 'owner' ? [{ to: '/admin/prices', label: 'Prices' }] : []),
  { to: '/admin/reports', label: 'Reports' },
])
const active = (link: { to: string; exact?: boolean }) => (link.exact ? route.path === link.to : route.path.startsWith(link.to))

// Load who is signed in on the first back-office page, including straight after signing in (the layout stays mounted)
onMounted(() => {
  watch(signingIn, (now) => {
    if (!now) load().catch(() => {})
  }, { immediate: true })
})

async function signOut() {
  await $fetch('/api/admin/auth/sign-out', { method: 'POST' }).catch(() => {})
  me.value = null
  await navigateTo('/admin/sign-in')
}
</script>

<template>
  <div class="adm">
    <header class="adm-bar noprint">
      <NuxtLink to="/admin" class="adm-logo">Laurie Hanson Books <span>back office</span></NuxtLink>
      <nav v-if="!signingIn" aria-label="Back office">
        <NuxtLink v-for="link in links" :key="link.to" :to="link.to" :aria-current="active(link) ? 'page' : undefined">{{ link.label }}</NuxtLink>
      </nav>
      <div v-if="!signingIn && me" class="adm-who">
        <span>{{ me.name }}</span>
        <button type="button" class="adm-link" @click="signOut">Sign out</button>
      </div>
    </header>
    <p v-if="me?.testSite && !signingIn" class="adm-test noprint" role="note">
      Test site: orders and visits here are practice ones, and the reports include them.
    </p>
    <main class="adm-main"><slot /></main>
  </div>
</template>

<style>
.adm { min-height: 100vh; font-size: 17px; }
.adm-bar { display: flex; flex-wrap: wrap; align-items: center; gap: 8px 24px; padding: 14px 28px; background: var(--navy); color: #fff; }
.adm-bar a { color: #fff; text-decoration: none; }
.adm-logo { font: 700 20px var(--serif); margin-right: auto; }
.adm-logo span { font: 400 22px var(--hand); color: var(--amber-light); }
.adm-bar nav { display: flex; flex-wrap: wrap; gap: 4px 18px; font-weight: 600; }
.adm-bar nav a { padding: 6px 2px; border-bottom: 3px solid transparent; }
.adm-bar nav a[aria-current='page'] { border-bottom-color: var(--amber-light); }
.adm-who { display: flex; gap: 12px; align-items: center; font-size: 15px; }
.adm-link { background: none; border: 0; padding: 0; color: inherit; font: inherit; text-decoration: underline; cursor: pointer; }
.adm-test { margin: 0; padding: 8px 28px; background: var(--amber-light); font-size: 15px; }
.adm-main { max-width: 1180px; margin: 0 auto; padding: 24px 28px 60px; }
.adm h1 { font-size: 32px; margin-bottom: 16px; }
.adm h2 { font-size: 22px; margin: 28px 0 10px; }
.adm .panel { background: #fff; border-radius: 14px; padding: 18px 20px; box-shadow: 0 1px 0 var(--paper2); }
.adm .muted { color: var(--soft); }
.adm .alert { background: #fbe3dc; border-left: 5px solid #b4441f; padding: 10px 14px; border-radius: 8px; }
.adm .ok { background: #e3f0dc; border-left: 5px solid var(--green); padding: 10px 14px; border-radius: 8px; }
.adm .warn { background: #fdf0d4; border-left: 5px solid var(--amber); padding: 10px 14px; border-radius: 8px; }
.adm .abtn {
  display: inline-block; border: 0; border-radius: 999px; padding: 9px 18px; font: 700 15px var(--sans); cursor: pointer;
  background: var(--amber); color: #fff; text-decoration: none;
}
.adm .abtn:hover { background: var(--amber-dark); }
.adm .abtn.quiet { background: transparent; color: var(--ink); border: 2px solid var(--ink); padding: 7px 16px; }
.adm .abtn.quiet:hover { background: var(--ink); color: #fff; }
.adm .abtn:disabled { opacity: 0.55; cursor: not-allowed; }
.adm label { font-weight: 600; font-size: 15px; }
.adm input[type='text'], .adm input[type='email'], .adm input[type='password'], .adm input[type='search'], .adm input[type='date'],
.adm input[type='number'], .adm select, .adm textarea {
  font: inherit; font-size: 16px; padding: 8px 10px; border: 1.5px solid var(--wood); border-radius: 8px; background: #fff; color: var(--ink);
}
.adm table { border-collapse: collapse; width: 100%; }
.adm th { text-align: left; font-size: 14px; color: var(--soft); font-weight: 700; padding: 8px 10px; border-bottom: 2px solid var(--paper2); }
.adm td { padding: 10px; border-bottom: 1px solid var(--paper2); vertical-align: top; }
@media (max-width: 700px) {
  .adm-bar { padding: 12px 16px; }
  .adm-main { padding: 18px 16px 48px; }
  .adm-test { padding: 8px 16px; }
}
@media print {
  .noprint { display: none !important; }
  .adm { background: #fff; }
  .adm-main { padding: 0; max-width: none; }
}
</style>
