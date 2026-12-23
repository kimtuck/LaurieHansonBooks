/**
 * Every 15 minutes on the live site (TECHNICAL_DESIGN §8): asks the Nuxt app to settle pending payments, retry emails
 * and add waiting signups. Netlify runs scheduled functions only on published deploys; on test, call
 * /api/internal/reconcile by hand with the same header.
 */
export default async () => {
  const site = process.env.URL
  const secret = process.env.NUXT_INTERNAL_SECRET
  if (!site || !secret) {
    console.error('[check-payments] URL or NUXT_INTERNAL_SECRET missing')
    return new Response('not configured', { status: 500 })
  }
  const res = await fetch(`${site}/api/internal/reconcile`, { method: 'POST', headers: { 'x-internal-secret': secret } })
  const body = await res.text()
  if (!res.ok) console.error(`[check-payments] ${res.status} ${body.slice(0, 300)}`)
  else console.info(`[check-payments] ${body.slice(0, 300)}`)
  return new Response(body, { status: res.status })
}

export const config = { schedule: '*/15 * * * *' }
