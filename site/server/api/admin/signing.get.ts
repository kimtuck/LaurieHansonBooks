/** The signing sheet (BO-12): every copy waiting to be signed, by book, oldest order first */
export default defineEventHandler(async (event) => {
  await requireStaff(event)
  return useStore().admin.signingSheet()
})
