/**
 * Structured data for search engines (SEO-07), as a JSON-LD script in the page's head. `<` is escaped so text from
 * the catalog can't close the script.
 */
export function useJsonLd(data: MaybeRefOrGetter<Record<string, unknown> | Record<string, unknown>[]>) {
  useHead({
    script: [
      {
        type: 'application/ld+json',
        key: 'json-ld',
        innerHTML: computed(() => JSON.stringify(toValue(data)).replace(/</g, '\\u003c')),
      },
    ],
  })
}
