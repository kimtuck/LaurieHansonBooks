import type { AdminMe } from '#shared/admin'

/** Who is signed in. The pages call this first; a 401 sends them to the sign-in page */
export default defineEventHandler(async (event): Promise<AdminMe> => {
  const staff = await requireStaff(event)
  return { name: staff.name, role: staff.role, testSite: reportsIncludeTest(event) }
})
