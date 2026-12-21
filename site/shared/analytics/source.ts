/** Where a visit came from (docs/ANALYTICS.md §6). Labels only: never a full referring address. */

export interface Source {
  source: string
  medium: string
  campaign: string | null
}

export const DIRECT: Source = { source: 'direct', medium: 'none', campaign: null }

const SEARCH_ENGINES: [RegExp, string][] = [
  [/(^|\.)google\.[a-z.]+$/, 'google'],
  [/(^|\.)bing\.com$/, 'bing'],
  [/(^|\.)duckduckgo\.com$/, 'duckduckgo'],
  [/(^|\.)search\.yahoo\.com$/, 'yahoo'],
  [/(^|\.)yahoo\.com$/, 'yahoo'],
  [/(^|\.)ecosia\.org$/, 'ecosia'],
  [/(^|\.)search\.brave\.com$/, 'brave'],
  [/(^|\.)baidu\.com$/, 'baidu'],
  [/(^|\.)yandex\.[a-z.]+$/, 'yandex'],
]

/** Parameters removed from the address bar once read. */
export const TRACKING_PARAMS = ['utm_source', 'utm_medium', 'utm_campaign', 'utm_term', 'utm_content', 'gclid', 'fbclid', 'msclkid']

const label = (value: string | null | undefined, max = 100) => {
  const v = (value ?? '').trim().toLowerCase().slice(0, max)
  return v || null
}

const bareHost = (host: string) => host.toLowerCase().replace(/^www\./, '')

/**
 * Work out the source of a visit from the address it opened and the referring page.
 * Order: our tags, then ad-click IDs, then the referring website, then direct.
 */
export function attributeSource(url: URL, referrer: string, siteHost: string): Source {
  const q = url.searchParams
  const utmSource = label(q.get('utm_source'))
  if (utmSource) return { source: utmSource, medium: label(q.get('utm_medium')) ?? 'unknown', campaign: label(q.get('utm_campaign')) }
  if (q.has('gclid')) return { source: 'google', medium: 'cpc', campaign: null }
  if (q.has('msclkid')) return { source: 'bing', medium: 'cpc', campaign: null }
  if (q.has('fbclid')) return { source: 'facebook', medium: 'social', campaign: null }

  let refHost: string
  try {
    refHost = bareHost(new URL(referrer).hostname)
  } catch {
    return DIRECT
  }
  if (!refHost || refHost === bareHost(siteHost)) return DIRECT
  for (const [pattern, name] of SEARCH_ENGINES) if (pattern.test(refHost)) return { source: name, medium: 'search', campaign: null }
  return { source: refHost.slice(0, 100), medium: 'referral', campaign: null }
}

/** The address without tracking parameters, or null when there were none to remove. */
export function withoutTrackingParams(url: URL, extra: string[] = []): string | null {
  const clean = new URL(url.href)
  let changed = false
  for (const name of [...TRACKING_PARAMS, ...extra]) {
    if (clean.searchParams.has(name)) {
      clean.searchParams.delete(name)
      changed = true
    }
  }
  return changed ? clean.pathname + clean.search + clean.hash : null
}

export type Device = 'phone' | 'tablet' | 'desktop'

export function deviceType(viewportWidth: number): Device {
  if (viewportWidth < 640) return 'phone'
  if (viewportWidth < 1024) return 'tablet'
  return 'desktop'
}
