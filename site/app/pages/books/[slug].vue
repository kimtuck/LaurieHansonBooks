<script setup lang="ts">
import { ageLabel, expectedLabel, isPreorder, paragraphs } from '#shared/catalog'
import { bookData } from '#shared/structured'
import { galleryFor } from '~/data/books'
import { testimonials } from '~/data/testimonials'

/** One book (BK-01 to BK-05): cover, a look inside, every way to buy, the details, kind words and the other books. */
const route = useRoute()
const slug = computed(() => String(route.params.slug))
const { books, orderingPaused } = await useCatalog()
const book = computed(() => books.value.find((b) => b.slug === slug.value))
if (!book.value) throw createError({ statusCode: 404, statusMessage: 'Book not found', fatal: true })

const b = computed(() => book.value!)
const pages = computed(() => galleryFor(b.value.slug))
const others = computed(() => books.value.filter((x) => x.slug !== b.value.slug))
const preorder = computed(() => isPreorder(b.value))
const notYetOut = computed(() => preorder.value || b.value.print?.availability === 'coming_soon')

/** Quotes about this book; until they are matched to books (PRD Q16), the general ones */
const quotes = computed(() => {
  const own = testimonials.filter((t) => t.book === b.value.slug)
  return { list: own.length ? own : testimonials.filter((t) => !t.book), own: own.length > 0 }
})

/** Format details (BK-01), leaving out what isn't known yet */
const details = computed(() => {
  const p = b.value.print
  const rows: [string, string][] = [
    ['Ages', ageLabel(b.value).replace(/^Ages /, '')],
    ['Format', p?.binding ?? 'To be announced'],
  ]
  if (b.value.pageCount) rows.push(['Pages', String(b.value.pageCount)])
  if (b.value.illustrator) rows.push(['Illustrated by', b.value.illustrator])
  if (p?.isbn) rows.push(['ISBN', p.isbn])
  if (p?.publisher) rows.push(['Publisher', p.publisher])
  if (p?.publishedYear) rows.push(['Published', String(p.publishedYear)])
  else if (b.value.expectedRelease) rows.push(['Expected', expectedLabel(b.value.expectedRelease)!])
  if (p?.dimensions) rows.push(['Size', p.dimensions])
  if (b.value.award) rows.push(['Award', b.value.award])
  return rows
})

const title = computed(() => b.value.seoTitle ?? `${b.value.title} by Laurie Hanson | Signed copies`)
const description = computed(() => b.value.seoDescription ?? b.value.blurb)
useSeoMeta({ title, description, ogTitle: title, ogDescription: description, ogType: 'book' })
const siteUrl = useRuntimeConfig().public.siteUrl.replace(/\/$/, '')
useJsonLd(() => bookData(b.value, siteUrl))

const track = useTrack()
onMounted(() => track('book_view', { book: b.value.slug }))
</script>

<template>
  <div>
    <OrderingPaused v-if="orderingPaused" />
    <nav class="wrap crumbs" aria-label="Breadcrumb">
      <ol>
        <li><NuxtLink to="/">Home</NuxtLink></li>
        <li><NuxtLink to="/books" :prefetch="false">Books</NuxtLink></li>
        <li><span aria-current="page">{{ b.title }}</span></li>
      </ol>
    </nav>

    <div class="wrap top">
      <BookCover class="cover" :book="b" />
      <div class="intro">
        <p v-if="b.award" class="flag">🏆 {{ b.award }}</p>
        <p v-else-if="preorder || b.print?.availability === 'coming_soon'" class="flag soon">
          Coming soon<template v-if="b.expectedRelease"> · Expected {{ expectedLabel(b.expectedRelease) }}</template>
        </p>
        <h1>{{ b.title }}</h1>
        <p class="age">{{ ageLabel(b) }}</p>
        <p class="lead">{{ b.blurb }}</p>
        <p v-if="b.illustrator" class="credit">Written by Laurie Hanson · Illustrated by {{ b.illustrator }}</p>
        <p v-else class="credit">Written by Laurie Hanson</p>
      </div>
      <BuyPanel class="buy" :book="b" :ordering-paused="orderingPaused" />
    </div>

    <section v-if="notYetOut" id="notify" class="wrap notify" aria-labelledby="notify-title">
      <div class="card">
        <h2 id="notify-title">Email me when it's out</h2>
        <p>Be the first to know when <i>{{ b.title }}</i> is released<template v-if="b.expectedRelease">, expected {{ expectedLabel(b.expectedRelease) }}</template>. We'll send you an email when it's out.</p>
        <SignupForm :interest="b.slug" :book="b.slug" button-label="Email me" />
      </div>
    </section>

    <section v-if="pages.length" class="wrap inside" aria-labelledby="inside-title">
      <h2 id="inside-title">Take a look inside</h2>
      <BookGallery :title="b.title" :pages="pages" cta-href="#buy" :cta-label="preorder ? 'Pre-order a signed copy' : 'Get a signed copy'" />
    </section>

    <section class="tinted" aria-labelledby="about-title">
      <div class="wrap about">
        <div>
          <h2 id="about-title">About the book</h2>
          <template v-if="b.description"><p v-for="(p, i) in paragraphs(b)" :key="i">{{ p }}</p></template>
          <!-- The blurb is already at the top of the page -->
          <p v-else>More about the story is coming soon.</p>
        </div>
        <div class="card">
          <h3>Book details</h3>
          <dl>
            <div v-for="[term, value] in details" :key="term"><dt>{{ term }}</dt><dd>{{ value }}</dd></div>
          </dl>
        </div>
      </div>
    </section>

    <section v-if="quotes.list.length" class="wrap" aria-labelledby="quotes-title">
      <h2 id="quotes-title" class="center">{{ quotes.own ? 'What families say' : "What families say about Laurie's books" }}</h2>
      <TestimonialCards :quotes="quotes.list" :books="books" />
    </section>

    <section v-if="others.length" class="tinted" aria-labelledby="more-title">
      <div class="wrap">
        <h2 id="more-title" class="center">More from Laurie</h2>
        <ul class="others">
          <li v-for="o in others" :key="o.slug">
            <NuxtLink :to="`/books/${o.slug}`" :prefetch="false" class="other">
              <BookCover class="mini" :book="o" decorative />
              <span><strong>{{ o.title }}</strong><small>{{ ageLabel(o) }}</small></span>
            </NuxtLink>
          </li>
        </ul>
        <p class="center"><NuxtLink to="/books" :prefetch="false" class="compare">Compare all the books</NuxtLink></p>
      </div>
    </section>
  </div>
</template>

<style scoped>
.crumbs ol { display: flex; flex-wrap: wrap; gap: 4px; list-style: none; margin: 0; padding: 6px 0 18px; font-size: 15px; color: var(--soft); }
.crumbs li + li::before { content: '›'; margin-right: 6px; }
.crumbs a { padding: 6px 0; }

.top { display: grid; grid-template-columns: 280px minmax(0, 1fr) 320px; gap: 40px; align-items: start; }
.top .cover { width: 100%; }
.flag { font-size: 15px; font-weight: 800; color: var(--amber); margin: 0 0 6px; }
.flag.soon { color: var(--navy); }
h1 { font-size: 46px; margin-bottom: 0.2em; }
.age { font-size: 18px; font-weight: 800; color: var(--soft); margin: 0 0 14px; }
.lead { font-size: 20px; margin: 0 0 14px; }
.credit { font-size: 15px; color: var(--soft); margin: 0; }

.notify { max-width: 760px; padding-bottom: 0; scroll-margin-top: 20px; }
.notify h2 { font-size: 30px; }
.inside h2, .about h2 { margin-bottom: 18px; }
.inside { max-width: 760px; }
.about { display: grid; grid-template-columns: minmax(0, 1.4fr) minmax(0, 1fr); gap: 48px; align-items: start; }
.about p { max-width: 38em; }
.card { background: #fff; border-radius: 18px; padding: 24px 26px; }
.card h3 { font-size: 22px; }
dl { margin: 0; font-size: 16px; }
dl div { display: grid; grid-template-columns: 120px 1fr; gap: 12px; padding: 8px 0; border-top: 1px solid var(--paper2); }
dt { font-weight: 800; color: var(--soft); }
dd { margin: 0; }

.others { display: flex; flex-wrap: wrap; justify-content: center; gap: 20px; list-style: none; margin: 0 0 20px; padding: 0; }
.other { display: flex; align-items: center; gap: 16px; width: 330px; padding: 16px; background: #fff; border-radius: 18px; text-decoration: none; }
.other:hover strong { text-decoration: underline; }
.other .mini { width: 72px; flex: none; }
.other strong { display: block; font: 700 20px/1.2 var(--serif); }
.other small { display: block; margin-top: 4px; font-size: 14px; color: var(--soft); }
.compare { font-weight: 700; color: var(--amber); }

@media (max-width: 1080px) {
  .top { grid-template-columns: 220px minmax(0, 1fr); }
  .buy { grid-column: 1 / -1; }
}
@media (max-width: 900px) {
  h1 { font-size: 34px; }
  .about { grid-template-columns: 1fr; gap: 28px; }
}
@media (max-width: 640px) {
  .top { grid-template-columns: 1fr; gap: 22px; }
  .top .cover { max-width: 220px; margin: 0 auto; }
  .other { width: 100%; }
}
</style>
