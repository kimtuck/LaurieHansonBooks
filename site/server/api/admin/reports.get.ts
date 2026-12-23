import { addDays, isDay, minnesotaDay, periodFor } from '#shared/reports'

/**
 * The reports (RPT-04, RPT-08; ANALYTICS §7) for whole Minnesota days, `from` to `to` inclusive (default: the last
 * 30 days). At most two years at once.
 */
export default defineEventHandler(async (event) => {
  await requireStaff(event)
  const q = getQuery(event)
  const today = minnesotaDay(new Date())
  const to = isDay(q.to) ? q.to : today
  let from = isDay(q.from) ? q.from : addDays(to, -29)
  if (from > to) from = to
  if (from < addDays(to, -731)) from = addDays(to, -731)
  const period = periodFor(from, to)
  const report = await useStore().admin.report(period.from, period.to, reportsIncludeTest(event))
  return { from, to, report, includesTest: reportsIncludeTest(event) }
})
