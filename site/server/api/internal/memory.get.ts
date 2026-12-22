/**
 * What the memory store holds, for the browser tests. Only ever answers with the memory store, which can't run on
 * Netlify (store.ts), so there is nothing to see on a real site.
 */
export default defineEventHandler(() => {
  const store = useStore() as ReturnType<typeof useStore> & { events?: unknown; orders?: unknown }
  if (store.kind !== 'memory') throw createError({ statusCode: 404, statusMessage: 'Not found' })
  const { events, orders, outbox, inquiries, payments, webhookEvents } = store as unknown as Record<string, unknown>
  return { events, orders, outbox, inquiries, payments, webhookEvents }
})
