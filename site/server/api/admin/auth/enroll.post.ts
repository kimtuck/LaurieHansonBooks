/**
 * Set up an authenticator app, for someone who has signed in with their password but has none yet. Replies with a
 * QR code to scan and the secret to type in instead. Refused once one is set up: changing it is done by the
 * developer (scripts/staff.ts), so a stolen password alone can never replace it.
 */
export default defineEventHandler(async (event) => {
  const auth = useStaffAuth(event)
  const session = await auth.session()
  if (!session) throw createError({ statusCode: 401, statusMessage: 'Your sign-in has expired. Please start again.' })
  if (!(await useStore().admin.getStaff(session.userId))) throw createError({ statusCode: 403, statusMessage: "This account can't use the back office." })
  if (await auth.verifiedFactor()) throw createError({ statusCode: 409, statusMessage: 'An authenticator is already set up.' })
  return auth.enroll()
})
