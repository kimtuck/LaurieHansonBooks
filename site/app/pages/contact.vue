<script setup lang="ts">
/** Contact (PG-04): a spam-protected form; no personal email address is published. Messages go to Laurie (EM-05). */
const title = 'Contact | Laurie Hanson Books'
const description = 'Questions about an order, a signed copy, a bulk order or a school visit? Send Laurie a message.'
useSeoMeta({ title, description, ogTitle: title, ogDescription: description })
</script>

<template>
  <ContentPage title="Contact Laurie" lead="Questions about a book, a dedication or your order? Thinking about a school visit? Send a message and Laurie will reply by email, usually within a few days.">
    <ContactForm />
    <h2>Before you write</h2>
    <ul>
      <li>To change a dedication or address, include your order number (it starts with LH-). Changes are possible until Laurie signs.</li>
      <li>Ordering more than 10 copies? Choose "Library, school or bulk order".</li>
      <li>See <NuxtLink to="/shipping-returns" :prefetch="false">shipping and returns</NuxtLink> for delivery times and damaged books.</li>
    </ul>
  </ContentPage>
</template>
