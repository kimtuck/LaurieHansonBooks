/** Today's prices and shipping charge, for the prices page (BO-31, BO-33) */
export default defineEventHandler(async (event) => {
  await requireStaff(event)
  return useStore().admin.priceSheet()
})
