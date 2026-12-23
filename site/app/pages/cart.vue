<script setup lang="ts">
import type { Quote } from '#shared/pricing'

/**
 * The cart (CHK-01, CHK-03, CHK-05, CHK-10, CHK-16). The page itself is cached and the same for everyone; the cart is
 * read from this browser and priced by the server whenever it changes.
 */
useSeoMeta({ title: 'Your cart | Laurie Hanson Books', robots: 'noindex' })

const cart = useCart()
const { books } = await useCatalog()
const quote = ref<Quote | null>(null)
const error = ref('')
const loading = ref(false)

let timer: ReturnType<typeof setTimeout> | undefined
let asked = 0
async function reprice() {
  const ask = ++asked
  if (!cart.lines.value.length) {
    quote.value = null
    return
  }
  loading.value = true
  try {
    const res = await $fetch<{ quote: Quote }>('/api/cart/quote', { method: 'POST', body: { lines: cart.lines.value } })
    if (ask === asked) {
      quote.value = res.quote
      error.value = ''
    }
  } catch (e) {
    if (ask === asked) error.value = (e as { data?: { statusMessage?: string } }).data?.statusMessage ?? "We couldn't load today's prices. Please try again in a moment."
  } finally {
    if (ask === asked) loading.value = false
  }
}

// Prices follow quantities straight away; typing a dedication only needs the length check, so it waits a moment
watch(
  () => [cart.ready.value, cart.lines.value.map((l) => `${l.editionId}:${l.dedications.length}`).join(',')],
  () => cart.ready.value && reprice(),
  { immediate: true },
)
watch(
  () => cart.lines.value.map((l) => l.dedications.join('\u0000')).join('\u0001'),
  () => {
    clearTimeout(timer)
    timer = setTimeout(reprice, 600)
  },
)

/** Today's prices, with the dedications as typed (the quote holds them tidied) */
const lines = computed(() =>
  (quote.value?.lines ?? []).map((l) => ({
    ...l,
    // Paired by edition, not by position: the cart may have changed while the quote was on its way
    dedications: cart.lines.value.find((c) => c.editionId === l.editionId)?.dedications ?? l.dedications,
  })),
)
const bookFor = (slug: string) => books.value.find((b) => b.slug === slug) ?? null
const about = (l: { bookSlug: string; preorder: boolean }) => ({ slug: l.bookSlug, preorder: l.preorder })

function checkout() {
  if (!quote.value?.ok) return
  // The buyer has now seen today's prices
  cart.rememberPrices(Object.fromEntries(quote.value.lines.map((l) => [l.editionId, l.unitPriceCents])))
  navigateTo('/checkout')
}
</script>

<template>
  <div class="wrap page">
    <h1>Your cart</h1>
    <ClientOnly>
      <template #fallback><p class="muted">Loading your cart…</p></template>
      <div v-if="cart.ready.value && !cart.lines.value.length" class="empty">
        <p>Your cart is empty.</p>
        <NuxtLink class="btn" to="/books" :prefetch="false">Find a book</NuxtLink>
      </div>
      <div v-else-if="cart.ready.value" class="layout">
        <div class="lines">
          <p v-if="error" class="alert" role="alert">{{ error }}</p>
          <p v-if="!quote && !error" class="muted">Checking today's prices…</p>
          <CartLineItem
            v-for="line in lines"
            :key="line.editionId"
            :line="line"
            :book="bookFor(line.bookSlug)"
            :max-dedication-length="quote?.maxDedicationLength ?? 150"
            :max-copies="quote?.maxCopies ?? 10"
            @quantity="cart.setQuantity(line.editionId, $event, about(line))"
            @dedication="(copy, text) => cart.setDedication(line.editionId, copy, text)"
            @remove="cart.remove(line.editionId, about(line))"
          />
          <NuxtLink class="more" to="/books" :prefetch="false">← Keep shopping</NuxtLink>
        </div>
        <aside v-if="quote" class="side" aria-labelledby="summary-title">
          <h2 id="summary-title">Order summary</h2>
          <OrderSummary :books-cents="quote.booksCents" :shipping-cents="quote.shippingCents" :tax-cents="quote.taxCents" :total-cents="quote.totalCents" :copies="quote.copies" />
          <p v-if="quote.overLimit" class="alert" role="alert">
            Online orders are limited to {{ quote.maxCopies }} copies. For more, please
            <NuxtLink to="/contact?type=bulk" :prefetch="false">ask about a bulk order</NuxtLink>.
          </p>
          <p v-else-if="quote.lines.some((l) => l.problem === 'dedication_too_long')" class="alert" role="alert">
            A dedication is longer than {{ quote.maxDedicationLength }} characters. Please shorten it to continue.
          </p>
          <button type="button" class="btn go" :disabled="!quote.ok || loading" @click="checkout">Check out</button>
          <p class="fine">Pay with PayPal, Venmo or a card. Any sales tax is added at checkout, once we know where the books are going.</p>
        </aside>
      </div>
    </ClientOnly>
  </div>
</template>

<style scoped>
.page { padding-top: 10px; padding-bottom: 60px; }
h1 { font-size: 40px; margin-bottom: 20px; }
.muted { color: var(--soft); }
.empty { background: #fff; border-radius: 18px; padding: 28px; text-align: center; }
.empty p { font-size: 19px; margin: 0 0 16px; }
.layout { display: grid; grid-template-columns: minmax(0, 1fr) 340px; gap: 32px; align-items: start; }
.lines { display: grid; gap: 18px; }
.more { font-weight: 700; color: var(--amber); padding: 6px 0; }
.side { background: #fff; border-radius: 18px; padding: 22px 24px; position: sticky; top: 20px; }
.side h2 { font-size: 22px; margin-bottom: 8px; }
.alert { margin: 12px 0 0; padding: 10px 14px; border-radius: 10px; background: #fbe3e0; color: #7d1d14; font-weight: 700; font-size: 15px; }
.alert a { color: inherit; }
.go { width: 100%; min-height: 50px; margin-top: 16px; border: 0; cursor: pointer; font-family: var(--sans); }
.go:disabled { opacity: 0.55; cursor: not-allowed; }
.fine { font-size: 14px; color: var(--soft); margin: 10px 0 0; }
@media (max-width: 900px) {
  .layout { grid-template-columns: 1fr; }
  .side { position: static; }
}
</style>
