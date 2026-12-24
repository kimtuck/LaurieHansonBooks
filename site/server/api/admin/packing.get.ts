/** Packing slips for the chosen shipments, or for every parcel ready to mail with `?ready=1` (BO-13). Slips never show prices */
export default defineEventHandler(async (event) => {
  await requireStaff(event)
  return useStore().admin.packingSlips(await shipmentIdsForRequest(event))
})
