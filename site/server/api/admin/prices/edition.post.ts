import { EditionPriceSchema, MAX_ADMIN_BODY_BYTES, priceWarnings } from '#shared/admin'

/**
 * Change an edition's prices or availability (BO-31). Owner only. An unusual change replies
 * `409 { status: 'confirm', warnings }` until it is sent again with `confirm: true`. Once saved, Netlify is asked to
 * refresh the pages that show the book; checkout reprices from the database in any case.
 */
export default defineEventHandler(async (event) => {
  const staff = await requireStaff(event, 'owner')
  const body = await readChecked(event, EditionPriceSchema, MAX_ADMIN_BODY_BYTES)
  if (body.availability === 'available' && body.priceCents === null) throw createError({ statusCode: 400, statusMessage: 'A book on sale needs a price.' })
  if (body.availability === 'preorder' && body.priceCents === null && body.preorderPriceCents === null) {
    throw createError({ statusCode: 400, statusMessage: 'A pre-order needs a pre-order price or a price.' })
  }
  const admin = useStore().admin
  const before = (await admin.priceSheet()).editions.find((e) => e.id === body.id)
  if (!before) throw createError({ statusCode: 404, statusMessage: 'No such edition' })
  const warnings = priceWarnings(before, body)
  if (warnings.length && !body.confirm) {
    setResponseStatus(event, 409)
    return { status: 'confirm', warnings }
  }
  const values = { priceCents: body.priceCents, preorderPriceCents: body.preorderPriceCents, listPriceCents: body.listPriceCents, availability: body.availability }
  const result = await asBadRequest(admin.updateEdition(body.id, values, actorOf(staff)), 'Please check the prices.')
  if (!result) throw createError({ statusCode: 404, statusMessage: 'No such edition' })
  return { status: 'saved', released: result.released, pages: await purgeCatalog([result.bookSlug]) }
})
