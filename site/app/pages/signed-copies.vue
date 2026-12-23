<script setup lang="ts">
/**
 * How signed copies and dedications work (PG-02). Photos of real inscriptions are added once Laurie supplies them;
 * until then the examples are written out.
 */
const title = 'Signed copies with your own dedication | Laurie Hanson Books'
const description = 'Every book bought from Laurie is signed by hand, with your own message inside if you like. How it works, ideas for a dedication, and when it ships.'
useSeoMeta({ title, description, ogTitle: title, ogDescription: description })

const examples = [
  'For Emma, may you always have a friend like Treasure!',
  'Happy 6th birthday, Leo! Love, Grandma and Grandpa',
  'To the readers of Room 12 at Lincoln Elementary. Keep reading!',
  'For Maya and Biscuit, best friends forever',
]
</script>

<template>
  <ContentPage kicker="Your message, in Laurie's hand" title="Signed copies" lead="Every book bought on this site is signed by Laurie herself. Add a message and she'll write it inside, by hand, above her signature.">
    <h2>How it works</h2>
    <ol class="steps">
      <li><strong>Add books to your cart.</strong> Each copy can have its own message, so three copies can go to three different children.</li>
      <li><strong>Write your message, or leave it blank.</strong> A blank message means Laurie's signature only. Messages can be up to 150 characters; you'll see a preview as you type.</li>
      <li><strong>Laurie signs each copy</strong> on the title page, in her own pen, and we mail it from Minnesota within 1 week.</li>
    </ol>

    <h2>Ideas for a message</h2>
    <ul class="examples">
      <li v-for="e in examples" :key="e">{{ e }}</li>
    </ul>
    <p>Write names exactly as you'd like them spelled. Laurie copies your message as written.</p>

    <h2>Pre-orders</h2>
    <p>
      Pre-ordered books are paid for when you order. Laurie signs them, with your message, as soon as the books arrive
      from the printer, and they ship on release. If you also order books that are already out, those ship straight
      away and the pre-order follows.
    </p>

    <h2>Changing a message</h2>
    <p>
      Made a typo, or changed your mind? Reply to your order confirmation email, or
      <NuxtLink to="/contact?type=order" :prefetch="false">send us a message</NuxtLink>, before Laurie signs your book.
      Once a book is signed, the message can't be changed.
    </p>

    <div class="card">
      <p><strong>Books bought from other stores aren't signed.</strong> Only copies bought here come from Laurie's own hand.</p>
      <NuxtLink class="btn" to="/books" :prefetch="false">Choose a book</NuxtLink>
    </div>
  </ContentPage>
</template>

<style scoped>
.steps { padding-left: 22px; }
.steps li { margin-bottom: 12px; }
.examples { list-style: none; padding: 0; display: grid; gap: 10px; }
.examples li { background: #fffdf8; border: 1px dashed var(--wood); border-radius: 12px; padding: 12px 18px; font: 500 24px/1.25 var(--hand); }
</style>
