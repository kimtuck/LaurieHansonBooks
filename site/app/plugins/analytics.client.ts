import type { BrowserEvent, BrowserEventName } from '#shared/analytics/events'
import { MAX_EVENTS_PER_REQUEST } from '#shared/analytics/events'
import { attributeSource, deviceType, withoutTrackingParams } from '#shared/analytics/source'
import type { VisitInfo } from '#shared/checkout'
import { resolveFirstSource, resolveVisit, type StoredFirstSource, type StoredVisit } from '#shared/analytics/visit'

/**
 * First-party analytics in the browser (docs/ANALYTICS.md). No cookies: the visit ID and source labels live in
 * local storage. Nothing here may slow or break the page, so every failure is swallowed.
 */

const STORAGE = {
  visit: 'lhb.visit',
  firstSource: 'lhb.first-source',
  /** Set on our own devices; their events are marked as test */
  ourDevice: 'lhb.our-device',
  /** Set by the switch on the privacy page; nothing is collected */
  optOut: 'lhb.analytics-off',
} as const

/** Opening any page with `?lhb-device=ours` marks this browser as ours; `?lhb-device=reset` clears it. */
const DEVICE_PARAM = 'lhb-device'

const read = (key: string): unknown => {
  try {
    const raw = localStorage.getItem(key)
    return raw ? JSON.parse(raw) : null
  } catch {
    return null
  }
}
const write = (key: string, value: unknown) => {
  try {
    localStorage.setItem(key, JSON.stringify(value))
  } catch {
    // Storage full or blocked: carry on without it
  }
}

export default defineNuxtPlugin((nuxtApp) => {
  const router = useRouter()
  const queue: BrowserEvent[] = []
  let timer: ReturnType<typeof setTimeout> | undefined

  // Our device flag is read first, on every page load
  const startUrl = new URL(window.location.href)
  const deviceParam = startUrl.searchParams.get(DEVICE_PARAM)
  if (deviceParam === 'ours') write(STORAGE.ourDevice, true)
  if (deviceParam === 'reset') {
    try {
      localStorage.removeItem(STORAGE.ourDevice)
    } catch {}
  }

  const enabled = () => read(STORAGE.optOut) !== true

  /** The current visit, continued or started; the entry address decides the source of a new one. */
  const currentVisit = (): { visit: StoredVisit; first: StoredFirstSource } => {
    const now = Date.now()
    const { visit } = resolveVisit(read(STORAGE.visit), now, () => crypto.randomUUID(), () => attributeSource(startUrl, document.referrer, location.host))
    write(STORAGE.visit, visit)
    const first = resolveFirstSource(read(STORAGE.firstSource), now, visit.source)
    write(STORAGE.firstSource, first)
    return { visit, first }
  }

  const flush = (leaving = false) => {
    clearTimeout(timer)
    timer = undefined
    while (queue.length) {
      const body = JSON.stringify({ events: queue.splice(0, MAX_EVENTS_PER_REQUEST) })
      // When leaving, a beacon survives the page closing. It is sent as plain text, the one type every browser allows
      // for beacons; the server reads the body the same way whatever its type.
      let beaconed = false
      try {
        beaconed = leaving && !!navigator.sendBeacon?.('/api/events', body)
      } catch {
        // Fall back to fetch below
      }
      if (beaconed) continue
      try {
        void fetch('/api/events', { method: 'POST', body, keepalive: true, headers: { 'content-type': 'application/json' } }).catch(() => {})
      } catch {
        // Never let analytics break the page
      }
    }
  }

  const track = (name: BrowserEventName, details: Partial<BrowserEvent> = {}) => {
    if (!enabled()) return
    try {
      const { visit, first } = currentVisit()
      queue.push({
        id: crypto.randomUUID(),
        name,
        visitId: visit.id,
        page: router.currentRoute.value.path,
        device: deviceType(window.innerWidth),
        source: visit.source.source,
        medium: visit.source.medium,
        campaign: visit.source.campaign,
        firstSource: first.source,
        firstMedium: first.medium,
        firstCampaign: first.campaign,
        test: read(STORAGE.ourDevice) === true,
        ...details,
      })
      // Events from one page go together: a short wait collects them into one request
      timer ??= setTimeout(() => flush(), 1000)
    } catch {
      // Never let analytics break the page
    }
  }

  // One page_view for the first page and for each change of page (not for changes of hash or query only)
  let lastPath: string | null = null
  const pageView = (path: string) => {
    // The back office isn't part of the site's traffic
    if (path === '/admin' || path.startsWith('/admin/')) return
    if (path === lastPath) return
    lastPath = path
    track('page_view')
  }
  nuxtApp.hook('app:mounted', () => {
    pageView(router.currentRoute.value.path)
    // Remove the tags once read, so a shared link doesn't carry them on. Done through the router, after its first
    // navigation, because the router would otherwise write the original address back.
    const cleaned = withoutTrackingParams(startUrl, [DEVICE_PARAM])
    if (cleaned) router.replace(cleaned).catch(() => {})
  })
  router.afterEach((to, _from, failure) => {
    if (!failure && nuxtApp.isHydrating === false) pageView(to.path)
  })

  document.addEventListener('visibilitychange', () => {
    if (document.visibilityState === 'hidden') flush(true)
  })
  window.addEventListener('pagehide', () => flush(true))

  /** The visit's source labels, saved with a signup (MKT-01). Null when analytics is turned off. */
  const visitSource = () => {
    if (!enabled()) return null
    try {
      return currentVisit().visit.source
    } catch {
      return null
    }
  }

  /**
   * The visit as the server needs it for checkout events and the order (ANALYTICS §5). Null when analytics is
   * turned off: the order is then saved without a visit.
   */
  const visitInfo = (): VisitInfo | null => {
    if (!enabled()) return null
    try {
      const { visit, first } = currentVisit()
      return {
        visitId: visit.id,
        page: router.currentRoute.value.path,
        device: deviceType(window.innerWidth),
        source: visit.source.source,
        medium: visit.source.medium,
        campaign: visit.source.campaign,
        firstSource: first.source,
        firstMedium: first.medium,
        firstCampaign: first.campaign,
        test: read(STORAGE.ourDevice) === true,
      }
    } catch {
      return null
    }
  }

  /** The switch on the privacy page */
  const analyticsEnabled = () => enabled()
  const setAnalyticsEnabled = (on: boolean) => {
    if (on) {
      try {
        localStorage.removeItem(STORAGE.optOut)
      } catch {}
    } else {
      queue.length = 0
      write(STORAGE.optOut, true)
    }
  }

  /** Signing in to the back office marks this browser as ours, so its visits are left out of reports (RPT-09) */
  const markOurDevice = () => write(STORAGE.ourDevice, true)

  return { provide: { track, visitSource, visitInfo, analyticsEnabled, setAnalyticsEnabled, markOurDevice } }
})
