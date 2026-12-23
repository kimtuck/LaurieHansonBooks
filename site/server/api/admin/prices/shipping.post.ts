import { MAX_ADMIN_BODY_BYTES, ShippingSchema, shippingWarnings } from '#shared/admin'

/** Change the shipping charge (BO-33). Owner only; unusual changes ask to confirm, as prices do */
export default defineEventHandler(async (event) => {
  const staff = await requireStaff(event, 'owner')
  const body = await readChecked(event, ShippingSchema, MAX_ADMIN_BODY_BYTES)
  const admin = useStore().admin
  const before = (await admin.priceSheet()).shipping
  const warnings = shippingWarnings(before, body)
  if (warnings.length && !body.confirm) {
    setResponseStatus(event, 409)
    return { status: 'confirm', warnings }
  }
  await admin.updateShipping(body.baseCents, body.perBookCents, actorOf(staff))
  // Pages that mention the shipping charge show the catalog's tag
  return { status: 'saved', pages: await purgeCatalog([]) }
})
