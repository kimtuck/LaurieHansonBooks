<script setup lang="ts">
/**
 * Shipping, returns and terms of sale (PG-05). Wording follows the owner's decisions so far (PRD Q9, Q21, Q22) and
 * must be approved by Laurie before launch (IMPLEMENTATION_PLAN §7).
 */
const title = 'Shipping, returns and terms | Laurie Hanson Books'
const description = 'How signed books are shipped, what happens with pre-orders, and returns for damaged or personalized books.'
useSeoMeta({ title, description, ogTitle: title, ogDescription: description })
</script>

<template>
  <ContentPage title="Shipping and returns" lead="Signed books are mailed from Minnesota. Here is what to expect, and what to do if something isn't right.">
    <h2>Shipping</h2>
    <ul>
      <li>We ship within the United States.</li>
      <li>Books that are already out are signed and mailed within 1 week of your order.</li>
      <li>The shipping charge is shown in your cart and at checkout, before you pay: a set amount for each order plus a little for each book.</li>
      <li>You'll get an email when your order is placed, with a link to check on it at any time.</li>
    </ul>

    <h2>Pre-orders</h2>
    <ul>
      <li>Pre-orders are paid when you order, at the pre-order price.</li>
      <li>They ship when the book is released. The expected month is shown on the book's page and before you pay.</li>
      <li>One shipping charge covers your whole order, even when a pre-order ships later than the rest.</li>
      <li>If the release date moves, we'll email you the new date and offer a full refund if you'd rather not wait.</li>
    </ul>

    <h2>Returns and problems</h2>
    <p>
      Because each book is signed, and often dedicated to someone by name, we can't take back books that arrive in
      good condition. If a book arrives damaged, or isn't what you ordered, please
      <NuxtLink to="/contact?type=order" :prefetch="false">contact us</NuxtLink> within 30 days with your order number
      and a photo, and we'll send a replacement or refund you.
    </p>
    <p>A pre-order can be cancelled for a full refund until it ships.</p>

    <h2>Terms of sale</h2>
    <ul>
      <li>Prices are in US dollars. The price you pay is the one shown at checkout; if a price changes while a book is in your cart, we show you before you pay.</li>
      <li>Payment is handled by PayPal, including Venmo and cards. Your card details are never sent to this site.</li>
      <li>Sales tax is added where it applies, and shown before you pay.</li>
      <li>Orders on this site are limited to 10 copies. For more, <NuxtLink to="/contact?type=bulk" :prefetch="false">ask about a bulk order</NuxtLink>.</li>
      <li>Laurie Hanson Books is based in Ramsey, Minnesota.</li>
    </ul>
  </ContentPage>
</template>
