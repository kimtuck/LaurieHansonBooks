export default defineEventHandler(async (event) => {
  await useStaffAuth(event).signOut()
  return { ok: true }
})
