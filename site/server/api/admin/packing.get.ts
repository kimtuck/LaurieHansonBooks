/** Packing slips for the chosen shipments (BO-13). Slips never show prices */
export default defineEventHandler(async (event) => {
  await requireStaff(event)
  return useStore().admin.packingSlips(shipmentIdsFrom(event))
})
