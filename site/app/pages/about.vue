<script setup lang="ts">
import { person } from '#shared/structured'

/**
 * About Laurie (PG-01), from the old site's "Meet the Author", lightly edited. Laurie re-confirms the facts before
 * launch (how many dogs today, and so on); anything that may have changed is left out until she does.
 */
const title = 'About Laurie Hanson, author of golden retriever stories | Laurie Hanson Books'
const description = 'Laurie Hanson has loved and trained dogs all her life. Her golden retrievers, starting with Treasure, inspired her books for children and teens.'
useSeoMeta({ title, description, ogTitle: title, ogDescription: description })
useJsonLd(person(useRuntimeConfig().public.siteUrl.replace(/\/$/, '')))
</script>

<template>
  <ContentPage kicker="Meet the author" title="About Laurie" lead="Laurie Hanson has loved and owned dogs her whole life. Her golden retrievers are the heart of every book she writes.">
    <figure class="photo right">
      <img src="/images/laurie-and-treasure.webp" alt="Laurie Hanson kneeling beside Treasure, her golden retriever" width="760" height="1120" loading="lazy">
      <figcaption>Laurie with Treasure</figcaption>
    </figure>
    <h2>Why Treasure?</h2>
    <p>
      Laurie wanted to capture the joy that Treasure brought to her family. A book was the perfect way to do it, and
      telling the story through Treasure lets the enthusiasm she felt every day come through. Treasure wasn't just a dog:
      she was a teammate, a great friend and a joy to live with. She was especially loved by Laurie's daughter, and,
      as the family likes to point out, she was born on Laurie's birthday.
    </p>

    <h2>A life with dogs</h2>
    <p>
      Laurie has shown dogs all over the United States and Canada. With her Siberian huskies and golden retrievers she
      has taken part in obedience, agility, lure coursing, therapy dog work, sled dog racing, conformation showing and
      tracking.
    </p>
    <figure class="photo">
      <img
        src="/images/about/treasure-agility-960.webp"
        srcset="/images/about/treasure-agility-480.webp 480w, /images/about/treasure-agility-960.webp 960w"
        sizes="(max-width: 860px) 100vw, 780px"
        alt="Treasure, a golden retriever, weaving through blue and white agility poles on a grass course"
        width="960"
        height="641"
        loading="lazy"
      >
      <figcaption>Treasure on the agility course</figcaption>
    </figure>
    <p>
      She has been active in all-breed kennel clubs and breed clubs, serving in leadership roles over the years, and in
      4-H, training young dog owners in rally, agility and obedience. She has also judged at county and state level.
    </p>

    <h2>Away from the dogs</h2>
    <p>
      In her free time Laurie enjoys reading and running, and has qualified for the Boston Marathon. She and her husband
      live in Ramsey, Minnesota, and have two children.
    </p>

    <div class="card cta">
      <p><strong>Every book bought here is signed by Laurie</strong>, with your own message inside if you'd like.</p>
      <NuxtLink class="btn" to="/books" :prefetch="false">See the books</NuxtLink>
      <NuxtLink class="link" to="/signed-copies" :prefetch="false">How signed copies work</NuxtLink>
    </div>
  </ContentPage>
</template>

<style scoped>
.photo { margin: 18px 0 24px; }
.photo img { width: 100%; height: auto; border-radius: 16px; display: block; }
.photo figcaption { font: 500 22px var(--hand); color: var(--soft); margin-top: 4px; }
.right { float: right; width: 260px; margin: 6px 0 16px 28px; }
.cta { clear: both; display: flex; flex-wrap: wrap; align-items: center; gap: 12px 20px; }
.cta p { margin: 0; flex: 1 1 100%; }
@media (max-width: 640px) {
  .right { float: none; width: 100%; max-width: 320px; margin: 0 auto 16px; }
}
</style>
