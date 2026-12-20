<script setup lang="ts">
import { ageRange, books, formatPrice } from '~/data/books'

const title = 'Laurie Hanson Books | Signed golden retriever stories for children and teens'
const description =
  "Golden retriever stories by Laurie Hanson for ages 2 to 18. Every copy is signed by Laurie and dedicated with your own message."
useSeoMeta({ title, description, ogTitle: title, ogDescription: description, ogType: 'website' })

const steps = [
  { title: 'Write your message', text: "Add a dedication to each copy at checkout, or leave it blank for Laurie's signature only." },
  { title: 'Laurie signs it', text: 'She writes your message by hand on the title page, in her own pen.' },
  { title: "It's on its way", text: 'Shipped from Minnesota with tracking. Gift orders ship without prices.' },
]
const quotes = [
  { by: 'Stephanie', text: "What a wonderful book! We gave to a lovely, and lively, little girl on Christmas Eve. She sat still on her grandma's lap and insisted that Grandma read it over and over." },
  { by: 'Mark', text: "I've purchased two of these books and given them to young children as gifts. They were in love with the book. Wonderfully written and illustrated." },
  { by: 'Susan', text: 'I gave this book to the children of 3 of my friends and they all said it was the “best gift ever!” Parents loved it too!' },
]
</script>

<template>
  <div>
    <div class="wrap">
      <div class="top">
        <div>
          <p class="hand">Golden retriever stories, signed by the author</p>
          <h1>A book for every age, from toddler to teen.</h1>
          <p class="lead">Find their age below. Every copy is signed by Laurie and dedicated with your message.</p>
        </div>
        <div class="note">
          <small>Your message, in Laurie's hand</small>
          <p>For Emma, may you always have a friend like Treasure! <span>— Laurie</span></p>
          <a href="#signed">How dedications work →</a>
        </div>
      </div>
      <BookShelf :books="books" />
      <div class="ctas">
        <a class="btn" href="#books">Shop signed copies</a>
        <a class="btn ghost" href="#cara-nose-it-all">Pre-order Cara Nose It All</a>
      </div>
    </div>

    <div class="tinted strip">
      <ul class="wrap">
        <li>✍️ Signed &amp; personally dedicated</li>
        <li>🏆 AKC Family Book Award</li>
        <li>🏆 Purple Dragonfly Award</li>
        <li>📦 Ships from Minnesota</li>
      </ul>
    </div>

    <section id="books" class="wrap">
      <div class="center">
        <h2>Find their book</h2>
        <p class="sub">True stories inspired by Laurie's own golden retrievers, written for each stage of growing up.</p>
      </div>
      <article v-for="book in books" :id="book.slug" :key="book.slug" class="row">
        <div class="ages"><span class="sr">Ages </span>{{ ageRange(book) }}<small>{{ book.stage }}</small></div>
        <BookCover class="pic" :book="book" />
        <div>
          <p v-if="book.award" class="award">🏆 {{ book.award }}</p>
          <p v-else-if="book.status === 'preorder'" class="award soon">Coming soon · Pre-order now</p>
          <h3>{{ book.title }}</h3>
          <p>{{ book.blurb }}</p>
        </div>
        <div class="buy">
          <template v-if="book.price">
            <div class="price">{{ formatPrice(book.price) }}</div>
            <small v-if="book.listPrice">List price {{ formatPrice(book.listPrice) }}</small>
          </template>
          <div v-else class="tba">Price to be announced</div>
          <NuxtLink class="btn" :to="`/books/${book.slug}`" :prefetch="false" :aria-label="`${book.status === 'preorder' ? 'Pre-order' : 'Get a signed copy'}: ${book.title}`">
            {{ book.status === 'preorder' ? 'Pre-order' : 'Get a signed copy' }}
          </NuxtLink>
        </div>
      </article>
    </section>

    <section id="signed" class="tinted">
      <div class="wrap">
        <div class="center">
          <h2>How your signed copy is made</h2>
          <p class="sub">Just a few days from your note to their bookshelf.</p>
        </div>
        <ol class="three steps">
          <li v-for="step in steps" :key="step.title" class="card"><h3>{{ step.title }}</h3><p>{{ step.text }}</p></li>
        </ol>
      </div>
    </section>

    <section class="wrap">
      <div class="center">
        <h2>“Read it again, Grandma!”</h2>
        <p class="sub">What families say after the wrapping paper comes off.</p>
      </div>
      <div class="three">
        <blockquote v-for="quote in quotes" :key="quote.by" class="card"><p>{{ quote.text }}</p><cite>{{ quote.by }}</cite></blockquote>
      </div>
    </section>

    <section class="wrap meet">
      <img src="/images/laurie-and-treasure.webp" alt="Laurie Hanson with her golden retriever, Treasure" width="760" height="1120" loading="lazy">
      <div>
        <p class="hand">Hi, I'm Laurie.</p>
        <h2>I've loved and shown dogs my whole life.</h2>
        <p>Treasure wasn't just a dog: she was a teammate, a great friend and a joy to live with. I write to capture that joy for readers of every age. From my home in Ramsey, Minnesota, I sign every copy myself.</p>
        <NuxtLink class="btn ghost" to="/about" :prefetch="false">Read my story</NuxtLink>
      </div>
    </section>
  </div>
</template>

<style scoped>
.sr { position: absolute; width: 1px; height: 1px; overflow: hidden; clip-path: inset(50%); }
.hand { font: 500 29px/1.3 var(--hand); color: var(--amber); margin: 0; }
.top { display: grid; grid-template-columns: 1.5fr 1fr; gap: 40px; align-items: end; padding: 6px 0 10px; }
h1 { font-size: 48px; margin-bottom: 0.3em; }
.lead { font-size: 19px; color: var(--soft); margin: 0; max-width: 32em; }
.note { justify-self: end; max-width: 330px; padding: 18px 22px; background: #fffdf7; border-radius: 4px; box-shadow: 0 12px 26px rgba(59, 47, 42, 0.16); transform: rotate(2.5deg); }
.note small { font-size: 11px; letter-spacing: 0.15em; text-transform: uppercase; color: var(--soft); }
.note p { font: 500 27px/1.15 var(--hand); color: #2c4f86; margin: 6px 0 0; }
.note p span { white-space: nowrap; }
.note a { display: inline-block; margin-top: 8px; font-size: 14px; font-weight: 700; color: var(--amber); }
.ctas { display: flex; flex-wrap: wrap; justify-content: center; gap: 14px; margin: 18px 0 34px; }

.strip ul { display: flex; flex-wrap: wrap; justify-content: space-around; gap: 8px 20px; list-style: none; padding-block: 16px; font-size: 16px; font-weight: 600; }

.row { display: grid; grid-template-columns: 110px 130px 1fr 200px; gap: 28px 34px; align-items: center; background: #fff; border-radius: 18px; padding: 24px 28px; margin-bottom: 22px; scroll-margin-top: 20px; }
.row .ages { font: 700 30px/1 var(--serif); text-align: center; }
.row .ages small { display: block; margin-top: 8px; font: 700 13px/1.3 var(--sans); color: var(--soft); text-transform: uppercase; }
.row h3 { font-size: 26px; margin: 0 0 4px; }
.row p { font-size: 16px; margin: 0; }
.row .award { font-size: 14px; font-weight: 800; color: var(--amber); }
.row .award.soon { color: var(--navy); }
.buy { text-align: right; }
.buy small { font-size: 14px; color: var(--soft); }
.buy .btn { margin-top: 8px; padding-inline: 22px; }
.price { font-size: 24px; font-weight: 800; line-height: 1.3; }
.tba { font-size: 16px; font-weight: 700; }

.three { display: grid; grid-template-columns: repeat(3, 1fr); gap: 26px; list-style: none; margin: 0; padding: 0; }
.card { margin: 0; padding: 28px; background: #fff; border-radius: 18px; font-size: 17px; }
.card h3 { font-size: 21px; }
.card p { margin: 0; }
.steps { counter-reset: step; }
.steps .card::before { counter-increment: step; content: counter(step); display: grid; place-items: center; width: 44px; height: 44px; margin-bottom: 12px; border-radius: 50%; background: var(--amber); color: #fff; font: 700 21px var(--serif); }
blockquote::before { content: '“'; display: block; height: 34px; font: 700 70px/1 var(--serif); color: var(--amber-light); }
cite { display: block; margin-top: 12px; font: 500 25px var(--hand); color: var(--amber); }

.meet { display: grid; grid-template-columns: 360px 1fr; gap: 60px; align-items: center; padding-top: 10px; }
.meet img { width: 100%; height: auto; border-radius: 200px 200px 18px 18px; }

@media (max-width: 900px) {
  .top, .three, .meet { grid-template-columns: 1fr; }
  .note { display: none; }
  h1 { font-size: 34px; }
  .row { grid-template-columns: 1fr; justify-items: center; text-align: center; gap: 18px; }
  .row .pic { width: 150px; }
  .buy { text-align: center; }
  .meet { gap: 28px; }
  .meet img { max-width: 360px; margin: 0 auto; }
}
</style>
