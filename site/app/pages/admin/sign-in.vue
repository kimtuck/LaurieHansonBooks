<script setup lang="ts">
import type { StaffInfo } from '#shared/admin'

definePageMeta({ layout: 'admin' })
useHead({ title: 'Sign in · Back office', meta: [{ name: 'robots', content: 'noindex' }] })

const route = useRoute()
const { me } = useAdminMe()
const { $markOurDevice } = useNuxtApp()

/** Only back to a back-office page, never elsewhere */
const next = computed(() => {
  const n = typeof route.query.next === 'string' ? route.query.next : ''
  return /^\/admin(\/|\?|$)/.test(n) && !n.startsWith('//') ? n : '/admin'
})

async function signedIn(staff: StaffInfo) {
  me.value = null
  // Laurie's own visits shouldn't count in her reports (BO-45)
  ;($markOurDevice as (() => void) | undefined)?.()
  void staff
  await navigateTo(next.value)
}
</script>

<template>
  <AdminSignInForm @signed-in="signedIn" />
</template>
