import { addDays, minnesotaDay, periodFor } from '#shared/reports'

/** The dashboard (BO-04; ANALYTICS §7.1): work waiting, and the last 30 days against the 30 before */
export default defineEventHandler(async (event) => {
  await requireStaff(event)
  const admin = useStore().admin
  const today = minnesotaDay(new Date())
  const current = periodFor(addDays(today, -29), today)
  const previous = periodFor(addDays(today, -59), addDays(today, -30))
  const includeTest = reportsIncludeTest(event)
  const [counts, last30, before] = await Promise.all([
    admin.counts(),
    admin.report(current.from, current.to, includeTest),
    admin.report(previous.from, previous.to, includeTest),
  ])
  return { counts, last30, before, from: addDays(today, -29), to: today }
})
