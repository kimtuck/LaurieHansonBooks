<script setup lang="ts">
import type { PaymentSetup } from '#shared/checkout'

/**
 * PayPal's buttons: PayPal, Venmo and cards, with the card details typed into PayPal's own form, never this site's
 * (CHK-06). In fake mode (the browser tests and a developer's machine) a plain button stands in and no money moves.
 *
 * The page supplies the steps: `validate` before anything opens, `createOrder` returns PayPal's order ID, `approve`
 * captures and says whether to let the buyer try again ('restart', after a declined card).
 */
const props = defineProps<{
  payment: PaymentSetup
  validate: () => boolean
  createOrder: () => Promise<string>
  approve: (paypalOrderId: string) => Promise<'done' | 'restart'>
  cancel: () => void
  fail: (error: unknown) => void
}>()

const el = ref<HTMLElement | null>(null)
const busy = ref(false)
const loadError = ref(false)

type Actions = { resolve: () => Promise<void>; reject: () => Promise<void>; restart?: () => Promise<void> }
type PayPalSdk = { Buttons: (options: Record<string, unknown>) => { render: (el: HTMLElement) => Promise<void>; isEligible: () => boolean } }

function loadSdk(clientId: string): Promise<PayPalSdk> {
  const w = window as unknown as { paypal?: PayPalSdk }
  if (w.paypal) return Promise.resolve(w.paypal)
  return new Promise((resolve, reject) => {
    const script = document.createElement('script')
    const params = new URLSearchParams({ 'client-id': clientId, currency: 'USD', intent: 'capture', components: 'buttons', 'enable-funding': 'venmo' })
    script.src = `https://www.paypal.com/sdk/js?${params}`
    script.async = true
    script.onload = () => (w.paypal ? resolve(w.paypal) : reject(new Error('PayPal did not load')))
    script.onerror = () => reject(new Error('PayPal did not load'))
    document.head.appendChild(script)
  })
}

onMounted(async () => {
  if (props.payment.mode === 'fake' || !props.payment.clientId || !el.value) return
  try {
    const paypal = await loadSdk(props.payment.clientId)
    await paypal
      .Buttons({
        style: { layout: 'vertical', shape: 'pill', label: 'pay', height: 48 },
        onClick: (_data: unknown, actions: Actions) => (props.validate() ? actions.resolve() : actions.reject()),
        createOrder: () => props.createOrder(),
        onApprove: async (data: { orderID: string }, actions: Actions) => {
          if ((await props.approve(data.orderID)) === 'restart') return actions.restart?.()
        },
        onCancel: () => props.cancel(),
        onError: (error: unknown) => props.fail(error),
      })
      .render(el.value)
  } catch {
    loadError.value = true
  }
})

/** The stand-in: the same steps, without PayPal */
async function payFake() {
  if (busy.value || !props.validate()) return
  busy.value = true
  try {
    const id = await props.createOrder()
    await props.approve(id)
  } catch (error) {
    props.fail(error)
  } finally {
    busy.value = false
  }
}
</script>

<template>
  <div class="pay">
    <template v-if="payment.mode === 'fake'">
      <button type="button" class="btn fake" :disabled="busy" @click="payFake">{{ busy ? 'Paying…' : 'Pay with test PayPal' }}</button>
      <p class="note">Test mode: no money is taken and PayPal isn't contacted.</p>
    </template>
    <template v-else>
      <div ref="el" class="buttons" />
      <p v-if="loadError" class="error" role="alert">PayPal didn't load. Please check your connection and reload the page. Your cart is saved.</p>
    </template>
  </div>
</template>

<style scoped>
.buttons { min-height: 110px; }
.fake { width: 100%; min-height: 50px; border: 0; cursor: pointer; font-family: var(--sans); background: #ffc439; color: #111; }
.fake:hover { background: #f2b600; }
.fake:disabled { opacity: 0.7; cursor: wait; }
.note { font-size: 14px; color: var(--soft); margin: 8px 0 0; text-align: center; }
.error { color: #a1261c; font-weight: 700; }
</style>
