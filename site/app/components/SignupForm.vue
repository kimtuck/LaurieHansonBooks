<script setup lang="ts">
import type { Source } from '#shared/analytics/source'
import { parseSignup } from '#shared/signup'

/**
 * Email signup (WEB-05, NEW-02, MKT-01). With JavaScript it sends without leaving the page; without it, the browser
 * posts the form and lands on /signed-up. MailerLite then emails a link to confirm.
 */
const props = defineProps<{
  /** 'newsletter', or the slug of the book to hear about */
  interest: string
  /** Set for a book's "email me when it's out", for analytics */
  book?: string
  buttonLabel?: string
}>()

const route = useRoute()
const track = useTrack()
const nuxtApp = useNuxtApp()
const id = useId()

const email = ref('')
const website = ref('')
const state = ref<'idle' | 'sending' | 'done'>('idle')
const error = ref('')

async function submit() {
  error.value = ''
  const source = (nuxtApp as unknown as { $visitSource?: () => Source | null }).$visitSource?.() ?? null
  const request = {
    email: email.value,
    interest: props.interest,
    page: route.path,
    website: website.value,
    source: source?.source ?? null,
    medium: source?.medium ?? null,
    campaign: source?.campaign ?? null,
  }
  const checked = parseSignup(request)
  if (!checked.ok) {
    error.value = checked.message
    return
  }
  state.value = 'sending'
  try {
    await $fetch('/api/signup', { method: 'POST', body: request })
    state.value = 'done'
    track('signup', { book: props.book })
  } catch (e) {
    state.value = 'idle'
    const data = (e as { data?: { message?: string; statusMessage?: string } }).data
    error.value = data?.message ?? data?.statusMessage ?? "Sorry, we couldn't sign you up just now. Please try again in a few minutes."
  }
}
</script>

<template>
  <div class="signup">
    <p v-if="state === 'done'" class="done" role="status">
      <strong>Thank you!</strong> Please check your inbox for an email to confirm your address.
    </p>
    <form v-else action="/api/signup" method="post" novalidate @submit.prevent="submit">
      <input type="hidden" name="interest" :value="interest">
      <input type="hidden" name="page" :value="route.path">
      <div class="trap" aria-hidden="true">
        <label :for="`${id}-website`">Leave this empty</label>
        <input :id="`${id}-website`" v-model="website" type="text" name="website" tabindex="-1" autocomplete="off">
      </div>
      <label :for="`${id}-email`" class="label">Your email address</label>
      <div class="row">
        <input
          :id="`${id}-email`"
          v-model="email"
          type="email"
          name="email"
          autocomplete="email"
          required
          :aria-invalid="error ? 'true' : undefined"
          :aria-describedby="error ? `${id}-error` : `${id}-fine`"
        >
        <button type="submit" class="btn" :disabled="state === 'sending'">{{ state === 'sending' ? 'Signing up…' : (buttonLabel ?? 'Sign up') }}</button>
      </div>
      <p v-if="error" :id="`${id}-error`" class="error" role="alert">{{ error }}</p>
      <p :id="`${id}-fine`" class="fine">
        We'll email you a link to confirm. Unsubscribe any time. See our <NuxtLink to="/privacy" :prefetch="false">privacy policy</NuxtLink>.
      </p>
    </form>
  </div>
</template>

<style scoped>
.label { display: block; font-weight: 700; margin-bottom: 6px; }
.row { display: flex; flex-wrap: wrap; gap: 10px; }
input[type='email'] {
  flex: 1 1 240px; min-height: 50px; padding: 10px 16px; border: 2px solid var(--ink); border-radius: 999px;
  background: #fff; font: 17px var(--sans); color: var(--ink);
}
input[aria-invalid='true'] { border-color: #a1261c; }
.btn { flex: none; min-height: 50px; border: 0; cursor: pointer; font-family: var(--sans); }
.btn:disabled { opacity: 0.7; cursor: wait; }
.error { margin: 8px 0 0; color: #a1261c; font-weight: 700; font-size: 16px; }
.fine { margin: 8px 0 0; font-size: 14px; color: var(--soft); }
.done { margin: 0; padding: 16px 20px; background: #fff; border-radius: 14px; }
/* Hidden from people, including screen reader users; bots fill it in */
.trap { position: absolute; left: -10000px; width: 1px; height: 1px; overflow: hidden; }
</style>
