<script setup lang="ts">
import type { OrderView } from '#shared/order'

/**
 * The order's own page, reached by the secret link in the confirmation email (POST-01, POST-02). Drawn in the browser,
 * never cached, hidden from search engines. Straight after paying it doubles as the thank-you page.
 */
useSeoMeta({ title: 'Your order | Laurie Hanson Books', robots: 'noindex' })
const route = useRoute()
const token = computed(() => String(route.params.token))
const justPaid = computed(() => route.query.new === '1')

const { data: order, error, refresh } = await useFetch<OrderView>(() => `/api/order/${token.value}`, { server: false })

// A payment held for review settles within minutes, usually; look again now and then
let timer: ReturnType<typeof setInterval> | undefined
onMounted(() => {
  timer = setInterval(() => order.value?.paymentStatus === 'pending' && refresh(), 15_000)
})
onBeforeUnmount(() => clearInterval(timer))
</script>

<template>
  <div class="wrap page">
    <template v-if="justPaid && order">
      <p class="hand">Thank you!</p>
      <h1>{{ order.paymentStatus === 'paid' ? 'Your order is in' : "We're confirming your payment" }}</h1>
      <p class="lead">
        {{ order.paymentStatus === 'paid'
          ? "Laurie will sign your books by hand. We've emailed your receipt, with a link back to this page."
          : order.paymentStatus === 'needs_review'
            ? "Your payment arrived, but it needs a quick check by hand before Laurie signs. We'll email you once it's done; nothing more is needed from you."
            : "PayPal is checking your payment, which usually takes a few minutes. We'll email you as soon as it's confirmed." }}
      </p>
    </template>
    <h1 v-else>Your order</h1>

    <p v-if="error" class="alert" role="alert">
      We can't find that order. Please use the link in your confirmation email, or <NuxtLink to="/contact?type=order">contact us</NuxtLink>.
    </p>
    <p v-else-if="!order" class="muted">Loading your order…</p>
    <OrderStatus v-else :order="order" />

    <p v-if="order" class="help">
      Need to change a dedication or the address? Reply to your confirmation email, or <NuxtLink to="/contact?type=order">send us a message</NuxtLink>, before Laurie signs.
      Keep this page's address private: anyone with it can see your order.
    </p>
  </div>
</template>

<style scoped>
.page { max-width: 760px; padding-top: 10px; padding-bottom: 60px; }
.hand { font: 500 29px/1.3 var(--hand); color: var(--amber); margin: 0; }
h1 { font-size: 38px; margin-bottom: 10px; }
.lead { font-size: 19px; margin: 0 0 24px; }
.muted { color: var(--soft); }
.alert { padding: 12px 16px; border-radius: 10px; background: #fbe3e0; color: #7d1d14; font-weight: 700; }
.alert a { color: inherit; }
.help { margin-top: 20px; font-size: 15px; color: var(--soft); }
</style>
