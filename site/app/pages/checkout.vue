<script setup lang="ts">
import * as v from 'valibot'
import { expectedLabel, formatCents } from '#shared/catalog'
import { DetailsSchema, fieldErrors, type CheckoutDetails, type PaymentSetup } from '#shared/checkout'
import type { Quote } from '#shared/pricing'

/**
 * Checkout on one screen (CHK-02, CHK-05, CHK-06, CHK-13, CHK-14, CHK-16; TECHNICAL_DESIGN §5). Drawn in the browser
 * and never cached. The server prices everything; this page only shows what it says.
 */
useSeoMeta({ title: 'Checkout | Laurie Hanson Books', robots: 'noindex' })

const cart = useCart()
const visit = useVisit()
const quote = ref<Quote | null>(null)
const payment = ref<PaymentSetup | null>(null)
const loadError = ref('')
const message = ref<{ kind: 'error' | 'info'; text: string } | null>(null)
const errors = ref<Record<string, string>>({})
const paying = ref(false)

const DETAILS_KEY = 'lhb.checkout-details'
const blank = (): CheckoutDetails => ({ email: '', name: '', phone: '', ship: { name: '', line1: '', line2: '', city: '', state: '', postal: '' }, marketingOptIn: false })
const details = ref<CheckoutDetails>(blank())

/** Prices that changed since the buyer last saw them (CHK-16) */
const changes = computed(() => (quote.value?.lines ?? []).filter((l) => l.priceChangedFromCents !== null))

/** begin_checkout is counted once per visit, even if the page is reloaded (ANALYTICS §2) */
function beginEventId(): string {
  const key = `lhb.begin-checkout:${visit.info()?.visitId ?? 'none'}`
  try {
    const saved = sessionStorage.getItem(key)
    if (saved) return saved
    const id = crypto.randomUUID()
    sessionStorage.setItem(key, id)
    return id
  } catch {
    return crypto.randomUUID()
  }
}

async function begin() {
  try {
    const res = await $fetch<{ quote: Quote; payment: PaymentSetup | null }>('/api/checkout/begin', {
      method: 'POST',
      body: { lines: cart.lines.value, visit: visit.info(), eventId: beginEventId() },
    })
    quote.value = res.quote
    payment.value = res.payment
    if (details.value.ship.state) await reprice()
  } catch (e) {
    loadError.value = (e as { data?: { statusMessage?: string } }).data?.statusMessage ?? "We couldn't load today's prices. Please try again in a moment."
  }
}

/** Tax depends on the state, so the total is asked for again when it changes */
let asked = 0
async function reprice() {
  const mine = ++asked
  try {
    const res = await $fetch<{ quote: Quote }>('/api/cart/quote', { method: 'POST', body: { lines: cart.lines.value, state: details.value.ship.state || null } })
    // Only the answer to the latest question counts: a slow answer for the previous state is dropped
    if (mine === asked) quote.value = res.quote
  } catch {
    // The old total stays; the server checks it again before any payment
  }
}

onMounted(() => {
  try {
    const saved = JSON.parse(sessionStorage.getItem(DETAILS_KEY) ?? 'null') as CheckoutDetails | null
    if (saved?.ship) details.value = { ...blank(), ...saved, ship: { ...blank().ship, ...saved.ship } }
  } catch {}
})
watch(() => cart.ready.value, (ready) => ready && cart.lines.value.length && begin(), { immediate: true })
watch(() => details.value.ship.state, () => quote.value && reprice())
watch(details, (d) => {
  try {
    sessionStorage.setItem(DETAILS_KEY, JSON.stringify(d))
  } catch {}
}, { deep: true })
// The name usually doubles as the recipient's
watch(() => details.value.name, (name, old) => {
  if (!details.value.ship.name || details.value.ship.name === old) details.value.ship.name = name
})

function validate(): boolean {
  message.value = null
  const result = v.safeParse(DetailsSchema, details.value)
  errors.value = result.success ? {} : fieldErrors(result.issues)
  if (!result.success) {
    message.value = { kind: 'error', text: 'Please check the highlighted details.' }
    nextTick(() => document.querySelector<HTMLElement>('[aria-invalid="true"]')?.focus())
    return false
  }
  if (!quote.value?.ok) {
    message.value = { kind: 'error', text: 'Please check your cart before paying.' }
    return false
  }
  if (quote.value.taxCents === null) {
    // The state was just chosen and its tax is still on the way
    message.value = { kind: 'info', text: "One moment: we're adding the tax for your state. Then please press Pay again." }
    void reprice()
    return false
  }
  return true
}

/**
 * One order per set of details and cart: a new ID if either changes, the same one if Pay is pressed again. An attempt
 * older than an hour starts afresh too, as PayPal lets an unpaid order lapse after a few hours
 */
const ATTEMPT_MS = 60 * 60_000
let attempt: { key: string; id: string; at: number } | null = null
let token: string | null = null
const attemptId = () => {
  const key = JSON.stringify([cart.lines.value, details.value, quote.value?.totalCents])
  if (attempt?.key !== key || Date.now() - attempt.at > ATTEMPT_MS) attempt = { key, id: crypto.randomUUID(), at: Date.now() }
  return attempt.id
}

type CreateReply = { status: string; paypalOrderId?: string; token?: string; quote?: Quote }

async function createOrder(): Promise<string> {
  paying.value = true
  message.value = null
  token = null
  const send = () =>
    $fetch<CreateReply>('/api/checkout/order', {
      method: 'POST',
      body: { attemptId: attemptId(), lines: cart.lines.value, details: details.value, expectedTotalCents: quote.value!.totalCents, visit: visit.info() },
    })
  const statusOf = (e: unknown) => (e as { data?: CreateReply }).data?.status
  try {
    let res: CreateReply
    try {
      res = await send()
    } catch (e) {
      // This attempt's order was given up on (a declined card, say): once more, as a new order
      if (statusOf(e) !== 'start_again') throw e
      attempt = null
      res = await send()
    }
    token = res.token!
    return res.paypalOrderId!
  } catch (e) {
    const data = (e as { data?: CreateReply & { statusMessage?: string; data?: { fields?: Record<string, string> } } }).data
    paying.value = false
    if (data?.quote) quote.value = data.quote
    if (data?.status === 'repriced') message.value = { kind: 'info', text: `The total has changed to ${formatCents(data.quote!.totalCents)}. Please check it, then pay again.` }
    else if (data?.status === 'already_paid' && data.token) await navigateTo(`/order/${data.token}`)
    else if (data?.data?.fields) {
      errors.value = data.data.fields
      message.value = { kind: 'error', text: 'Please check the highlighted details.' }
    } else message.value = { kind: 'error', text: data?.statusMessage ?? "We couldn't start the payment. Your cart is saved; please try again." }
    throw e
  }
}

async function approve(paypalOrderId: string): Promise<'done' | 'restart'> {
  try {
    const res = await $fetch<{ status: 'paid' | 'pending' | 'needs_review' }>('/api/checkout/capture', { method: 'POST', body: { token, paypalOrderId } })
    const done = token!
    cart.clear()
    try {
      sessionStorage.removeItem(DETAILS_KEY)
    } catch {}
    // pending: PayPal is still deciding. needs_review: the money arrived and the owner checks it. The order page says which
    await navigateTo(`/order/${done}?new=1${res.status === 'paid' ? '' : '&checking=1'}`)
    return 'done'
  } catch (e) {
    paying.value = false
    const status = (e as { statusCode?: number }).statusCode
    if (status === 402) {
      await reportFailure('declined')
      message.value = { kind: 'error', text: 'Your payment was declined. Please try another card or account; nothing was charged.' }
      return 'restart'
    }
    await reportFailure('error')
    message.value = { kind: 'error', text: "We couldn't confirm your payment. If money was taken, we'll still record your order and email you. Otherwise, please try again." }
    return 'done'
  }
}

async function reportFailure(reason: 'cancelled' | 'declined' | 'error') {
  if (!token) return
  await $fetch('/api/checkout/failed', { method: 'POST', body: { token, reason, visit: visit.info() } }).catch(() => {})
}

function cancel() {
  paying.value = false
  message.value = { kind: 'info', text: "Payment cancelled. Your cart is saved; pay whenever you're ready." }
  void reportFailure('cancelled')
}

function fail(error: unknown) {
  paying.value = false
  console.error(error)
  if (!message.value) message.value = { kind: 'error', text: 'Something went wrong with the payment. Your cart is saved; please try again.' }
  void reportFailure('error')
}
</script>

<template>
  <div class="wrap page">
    <h1>Checkout</h1>
    <div v-if="cart.ready.value && !cart.lines.value.length" class="card">
      <p>Your cart is empty.</p>
      <NuxtLink class="btn" to="/books">Find a book</NuxtLink>
    </div>
    <p v-else-if="loadError" class="alert" role="alert">{{ loadError }} <NuxtLink to="/cart">Back to your cart</NuxtLink></p>
    <p v-else-if="!quote" class="muted">Getting your order ready…</p>
    <div v-else class="layout">
      <div>
        <div v-if="changes.length" class="changed" role="status">
          <strong>Prices have changed since you added these books:</strong>
          <ul>
            <li v-for="c in changes" :key="c.editionId">{{ c.bookTitle }}: now {{ formatCents(c.unitPriceCents) }} (was {{ formatCents(c.priceChangedFromCents!) }})</li>
          </ul>
          The total below uses today's prices.
        </div>
        <div v-if="!quote.ok" class="alert" role="alert">
          Something in your cart needs a look before you can pay. <NuxtLink to="/cart">Go to your cart</NuxtLink>
        </div>
        <CheckoutForm v-model="details" :errors="errors" />
      </div>
      <aside class="side" aria-labelledby="summary-title">
        <h2 id="summary-title">Your order</h2>
        <ul class="items">
          <li v-for="l in quote.lines" :key="l.editionId">
            <span>{{ l.quantity }} × {{ l.bookTitle }}<small v-if="l.preorder"> · pre-order</small></span>
            <span>{{ formatCents(l.lineCents) }}</span>
            <small class="ded">{{ l.dedications.filter((d) => d).length ? `${l.dedications.filter((d) => d).length} with a dedication` : 'Signed by Laurie' }}</small>
          </li>
        </ul>
        <NuxtLink class="edit" to="/cart">Change books or dedications</NuxtLink>
        <OrderSummary :books-cents="quote.booksCents" :shipping-cents="quote.shippingCents" :tax-cents="quote.taxCents" :total-cents="quote.totalCents" :copies="quote.copies" />
        <p v-if="quote.lines.some((l) => l.preorder)" class="note">
          Pre-orders are paid now and ship when the book is released<template v-if="quote.lines.find((l) => l.expectedRelease)">, expected {{ expectedLabel(quote.lines.find((l) => l.expectedRelease)!.expectedRelease) }}</template>.
        </p>
        <p v-if="message" :class="message.kind === 'error' ? 'alert' : 'info'" role="alert">{{ message.text }}</p>
        <template v-if="payment && quote.ok">
          <p v-if="quote.taxCents === null" class="note">Choose the state you're shipping to, to see the final total.</p>
          <PayPalButtons :class="{ waiting: paying }" :payment="payment" :validate="validate" :create-order="createOrder" :approve="approve" :cancel="cancel" :fail="fail" />
        </template>
        <p v-else-if="!payment" class="info">Online ordering opens soon. Your cart will be kept.</p>
        <p class="fine">Payment is handled by PayPal; your card details never reach this site.</p>
      </aside>
    </div>
  </div>
</template>

<style scoped>
.page { padding-top: 10px; padding-bottom: 60px; }
h1 { font-size: 40px; margin-bottom: 20px; }
.muted { color: var(--soft); }
.card { background: #fff; border-radius: 18px; padding: 28px; text-align: center; }
.layout { display: grid; grid-template-columns: minmax(0, 1fr) 380px; gap: 36px; align-items: start; }
.side { background: #fff; border-radius: 18px; padding: 22px 24px; position: sticky; top: 20px; }
.side h2 { font-size: 22px; margin-bottom: 8px; }
.items { list-style: none; margin: 0; padding: 0; }
.items li { display: grid; grid-template-columns: 1fr auto; padding: 6px 0; font-weight: 600; }
.items small { color: var(--soft); font-weight: 600; }
.ded { grid-column: 1 / -1; font-size: 14px; }
.edit { display: inline-block; margin: 4px 0 10px; font-size: 15px; font-weight: 700; color: var(--amber); }
.note { font-size: 15px; margin: 10px 0; }
.alert, .info, .changed { margin: 12px 0; padding: 10px 14px; border-radius: 10px; font-size: 15px; }
.alert { background: #fbe3e0; color: #7d1d14; font-weight: 700; }
.alert a { color: inherit; }
.info, .changed { background: #fff3d6; }
.changed ul { margin: 6px 0; padding-left: 20px; }
.waiting { opacity: 0.6; pointer-events: none; }
.fine { font-size: 13px; color: var(--soft); margin: 10px 0 0; }
@media (max-width: 900px) {
  .layout { grid-template-columns: 1fr; }
  .side { position: static; }
}
</style>
