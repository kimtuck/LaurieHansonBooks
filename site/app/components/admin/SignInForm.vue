<script setup lang="ts">
import type { StaffInfo } from '#shared/admin'
import { errorMessage } from '~/composables/useAdmin'

/**
 * Staff sign-in (BO-01) in two steps: email and password, then the 6-digit code from an authenticator app. Someone
 * signing in for the first time sets the app up between the two, by scanning a QR code or typing the secret. While
 * the code step is turned off on the server (NUXT_STAFF_MFA), the password alone signs in.
 */
type Step = 'password' | 'verify' | 'enroll'
const props = withDefaults(defineProps<{ step?: Step; enrollment?: { factorId: string; qrCode: string; secret: string } | null }>(), {
  step: 'password',
  enrollment: null,
})
const emit = defineEmits<{ 'signed-in': [staff: StaffInfo] }>()

const step = ref<Step>(props.step)
const setup = ref(props.enrollment)
const email = ref('')
const password = ref('')
const code = ref('')
const busy = ref(false)
const error = ref('')
const codeInput = ref<HTMLInputElement | null>(null)

async function run(work: () => Promise<void>) {
  busy.value = true
  error.value = ''
  try {
    await work()
  } catch (e) {
    error.value = errorMessage(e, 'Something went wrong. Please try again.')
  } finally {
    busy.value = false
  }
}

const signIn = () =>
  run(async () => {
    const r = await $fetch<{ step: 'verify' | 'enroll' } | { step: 'done'; staff: StaffInfo }>('/api/admin/auth/sign-in', {
      method: 'POST',
      body: { email: email.value, password: password.value },
    })
    password.value = ''
    // While the code step is turned off, the password is enough
    if (r.step === 'done') return emit('signed-in', r.staff)
    if (r.step === 'enroll') setup.value = await $fetch('/api/admin/auth/enroll', { method: 'POST' })
    step.value = r.step
    await nextTick()
    codeInput.value?.focus()
  })

const verify = () =>
  run(async () => {
    const staff = await $fetch<StaffInfo>('/api/admin/auth/verify', {
      method: 'POST',
      body: { code: code.value, factorId: step.value === 'enroll' ? setup.value?.factorId : undefined },
    })
    emit('signed-in', staff)
  })

function startAgain() {
  step.value = 'password'
  code.value = ''
  error.value = ''
  setup.value = null
}
</script>

<template>
  <div class="panel signin">
    <form v-if="step === 'password'" novalidate @submit.prevent="signIn">
      <h1>Sign in</h1>
      <p class="field">
        <label for="si-email">Email</label>
        <input id="si-email" v-model="email" type="email" autocomplete="username" required>
      </p>
      <p class="field">
        <label for="si-password">Password</label>
        <input id="si-password" v-model="password" type="password" autocomplete="current-password" required>
      </p>
      <p v-if="error" class="alert" role="alert">{{ error }}</p>
      <button class="abtn" type="submit" :disabled="busy">{{ busy ? 'Checking…' : 'Sign in' }}</button>
    </form>

    <form v-else novalidate @submit.prevent="verify">
      <template v-if="step === 'enroll'">
        <h1>Set up your authenticator</h1>
        <p>This is needed once. Open an authenticator app on your phone (such as Google Authenticator or Microsoft Authenticator), add an account, and scan this code.</p>
        <img v-if="setup" :src="setup.qrCode" alt="QR code for your authenticator app" class="qr" width="200" height="200">
        <details v-if="setup">
          <summary>Can't scan it? Type this key instead</summary>
          <code class="secret">{{ setup.secret }}</code>
        </details>
        <p>Then type the 6-digit code the app shows.</p>
      </template>
      <template v-else>
        <h1>Enter your code</h1>
        <p>Type the 6-digit code from your authenticator app.</p>
      </template>
      <p class="field">
        <label for="si-code">6-digit code</label>
        <input
          id="si-code" ref="codeInput" v-model="code" type="text" inputmode="numeric" autocomplete="one-time-code"
          pattern="[0-9]{6}" maxlength="6" class="code" required
        >
      </p>
      <p v-if="error" class="alert" role="alert">{{ error }}</p>
      <p class="actions">
        <button class="abtn" type="submit" :disabled="busy">{{ busy ? 'Checking…' : 'Sign in' }}</button>
        <button class="adm-link" type="button" @click="startAgain">Start again</button>
      </p>
    </form>
  </div>
</template>

<style scoped>
.signin { max-width: 440px; margin: 40px auto; }
.field { display: flex; flex-direction: column; gap: 4px; }
.code { font-size: 26px !important; letter-spacing: 0.3em; width: 9ch; font-variant-numeric: tabular-nums; }
.qr { display: block; margin: 8px 0; border: 1px solid var(--paper2); image-rendering: pixelated; }
.secret { display: block; margin-top: 6px; padding: 8px; background: var(--paper2); border-radius: 6px; word-break: break-all; font-size: 16px; }
.actions { display: flex; gap: 18px; align-items: center; }
</style>
