<script setup lang="ts">
import { INQUIRY_TYPES, MAX_MESSAGE_LENGTH, parseContact } from '#shared/contact'

/**
 * A message to Laurie (PG-04, LIB-03, EM-05), with no email address published. Works without JavaScript too: the
 * browser then posts the form and comes back with `?sent=1`. A hidden field catches bots.
 */
const props = defineProps<{
  /** Preselected subject, e.g. 'bulk' on the libraries page */
  type?: (typeof INQUIRY_TYPES)[number][0]
}>()

const route = useRoute()
const id = useId()
const form = reactive<{ type: string; name: string; email: string; organization: string; message: string; website: string }>({ type: props.type ?? 'general', name: '', email: '', organization: '', message: '', website: '' })
const errors = ref<Record<string, string>>({})
const state = ref<'idle' | 'sending' | 'done'>('idle')
// The page is cached without its query, so `?type=` and `?sent=1` (after a post without JavaScript) are read here
onMounted(() => {
  const type = route.query.type
  if (!props.type && INQUIRY_TYPES.some(([t]) => t === type)) form.type = type as string
  if (route.query.sent === '1') state.value = 'done'
})
const failure = ref('')
const showOrganization = computed(() => form.type === 'bulk' || form.type === 'visit')

async function submit() {
  failure.value = ''
  const request = { ...form, page: route.path }
  const checked = parseContact(request)
  if (!checked.ok) {
    errors.value = checked.fields
    nextTick(() => document.querySelector<HTMLElement>(`#${id}-form [aria-invalid="true"]`)?.focus())
    return
  }
  errors.value = {}
  state.value = 'sending'
  try {
    await $fetch('/api/contact', { method: 'POST', body: request })
    state.value = 'done'
  } catch (e) {
    state.value = 'idle'
    const data = (e as { data?: { fields?: Record<string, string>; statusMessage?: string } }).data
    if (data?.fields) errors.value = data.fields
    else failure.value = data?.statusMessage ?? "Sorry, we couldn't send your message just now. Please try again in a few minutes."
  }
}
</script>

<template>
  <div class="contact">
    <p v-if="state === 'done'" class="done" role="status">
      <strong>Thank you!</strong> Your message is on its way to Laurie. She'll reply by email, usually within a few days.
    </p>
    <form v-else :id="`${id}-form`" action="/api/contact" method="post" novalidate @submit.prevent="submit">
      <input type="hidden" name="page" :value="route.path">
      <div class="trap" aria-hidden="true">
        <label :for="`${id}-website`">Leave this empty</label>
        <input :id="`${id}-website`" v-model="form.website" type="text" name="website" tabindex="-1" autocomplete="off">
      </div>
      <div class="field">
        <label :for="`${id}-type`">What's it about?</label>
        <select :id="`${id}-type`" v-model="form.type" name="type">
          <option v-for="[value, text] in INQUIRY_TYPES" :key="value" :value="value">{{ text }}</option>
        </select>
      </div>
      <div class="two">
        <div class="field">
          <label :for="`${id}-name`">Your name</label>
          <input :id="`${id}-name`" v-model="form.name" type="text" name="name" autocomplete="name" required :aria-invalid="errors.name ? 'true' : undefined" :aria-describedby="errors.name ? `${id}-name-error` : undefined">
          <p v-if="errors.name" :id="`${id}-name-error`" class="error">{{ errors.name }}</p>
        </div>
        <div class="field">
          <label :for="`${id}-email`">Your email</label>
          <input :id="`${id}-email`" v-model="form.email" type="email" name="email" autocomplete="email" required :aria-invalid="errors.email ? 'true' : undefined" :aria-describedby="errors.email ? `${id}-email-error` : undefined">
          <p v-if="errors.email" :id="`${id}-email-error`" class="error">{{ errors.email }}</p>
        </div>
      </div>
      <div v-if="showOrganization" class="field">
        <label :for="`${id}-org`">School, library or organization <span class="opt">(optional)</span></label>
        <input :id="`${id}-org`" v-model="form.organization" type="text" name="organization" autocomplete="organization">
      </div>
      <div class="field">
        <label :for="`${id}-message`">Message</label>
        <textarea :id="`${id}-message`" v-model="form.message" name="message" rows="6" :maxlength="MAX_MESSAGE_LENGTH" required :aria-invalid="errors.message ? 'true' : undefined" :aria-describedby="errors.message ? `${id}-message-error` : undefined" />
        <p v-if="errors.message" :id="`${id}-message-error`" class="error">{{ errors.message }}</p>
      </div>
      <p v-if="failure" class="error" role="alert">{{ failure }}</p>
      <button type="submit" class="btn" :disabled="state === 'sending'">{{ state === 'sending' ? 'Sending…' : 'Send message' }}</button>
      <p class="fine">We use your details only to reply. See our <NuxtLink to="/privacy" :prefetch="false">privacy policy</NuxtLink>.</p>
    </form>
  </div>
</template>

<style scoped>
.field { margin-bottom: 14px; }
.two { display: grid; grid-template-columns: 1fr 1fr; gap: 12px; }
label { display: block; font-weight: 700; margin-bottom: 4px; }
.opt { font-weight: 600; color: var(--soft); }
input[type='text'], input[type='email'], select, textarea {
  width: 100%; min-height: 48px; padding: 10px 14px; border: 2px solid var(--ink); border-radius: 12px;
  background: #fff; font: 17px/1.4 var(--sans); color: var(--ink);
}
textarea { resize: vertical; }
[aria-invalid='true'] { border-color: #a1261c; }
.error { margin: 4px 0 0; color: #a1261c; font-weight: 700; font-size: 15px; }
.btn { min-height: 50px; border: 0; cursor: pointer; font-family: var(--sans); }
.btn:disabled { opacity: 0.7; cursor: wait; }
.fine { margin: 8px 0 0; font-size: 14px; color: var(--soft); }
.done { margin: 0; padding: 16px 20px; background: #fff; border-radius: 14px; }
.trap { position: absolute; left: -10000px; width: 1px; height: 1px; overflow: hidden; }
@media (max-width: 560px) {
  .two { grid-template-columns: 1fr; }
}
</style>
