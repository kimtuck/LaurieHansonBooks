import { MAX_ADMIN_BODY_BYTES, SignInSchema } from '#shared/admin'

/**
 * Step 1 of staff sign-in (BO-01): email and password. Replies with the next step: `verify` (type the code from the
 * authenticator app) or `enroll` (set one up first); or, while the code step is off (staffMfaRequired), `done` with
 * the staff member's name and role. Supabase Auth limits how often this can be tried.
 */
export default defineEventHandler(async (event) => {
  const body = await readChecked(event, SignInSchema, MAX_ADMIN_BODY_BYTES)
  const auth = useStaffAuth(event)
  const result = await auth.signIn(body.email, body.password)
  if (!result.ok) throw createError({ statusCode: 401, statusMessage: "That email and password don't match." })
  // Being able to sign in isn't enough: the person must be listed as staff
  const staff = await useStore().admin.getStaff(result.userId)
  if (!staff) {
    await auth.signOut()
    throw createError({ statusCode: 403, statusMessage: "This account can't use the back office." })
  }
  if (!staffMfaRequired(event)) return { step: 'done' as const, staff: { name: staff.name, role: staff.role } }
  return { step: (await auth.verifiedFactor()) ? ('verify' as const) : ('enroll' as const) }
})
