import { CodeSchema, MAX_ADMIN_BODY_BYTES } from '#shared/admin'

/**
 * Step 2 of staff sign-in: the 6-digit code. With an authenticator already set up, only that one counts; otherwise
 * the one just set up (`factorId` from enroll). Replies with the staff member's name and role.
 */
export default defineEventHandler(async (event) => {
  const body = await readChecked(event, CodeSchema, MAX_ADMIN_BODY_BYTES)
  const auth = useStaffAuth(event)
  const session = await auth.session()
  if (!session) throw createError({ statusCode: 401, statusMessage: 'Your sign-in has expired. Please start again.' })
  const staff = await useStore().admin.getStaff(session.userId)
  if (!staff) {
    await auth.signOut()
    throw createError({ statusCode: 403, statusMessage: "This account can't use the back office." })
  }
  const factorId = (await auth.verifiedFactor()) ?? body.factorId
  if (!factorId) throw createError({ statusCode: 400, statusMessage: 'Please set up your authenticator app first.' })
  if (!(await auth.verify(factorId, body.code))) {
    throw createError({ statusCode: 401, statusMessage: "That code didn't work. Codes change every 30 seconds: please type the one showing now." })
  }
  return { name: staff.name, role: staff.role }
})
