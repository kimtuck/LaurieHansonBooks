import type { VisitInfo } from '#shared/checkout'

type Analytics = {
  $visitInfo?: () => VisitInfo | null
  $analyticsEnabled?: () => boolean
  $setAnalyticsEnabled?: (on: boolean) => void
}

/**
 * The analytics plugin's extras, for pages that need them. Each is safe on the server and in Storybook, where the
 * plugin isn't loaded.
 */
export function useVisit() {
  const app = useNuxtApp() as unknown as Analytics
  return {
    /** The visit, for checkout events and the order; null when analytics is off or not loaded */
    info: (): VisitInfo | null => (import.meta.client ? (app.$visitInfo?.() ?? null) : null),
    enabled: (): boolean => app.$analyticsEnabled?.() ?? true,
    setEnabled: (on: boolean) => app.$setAnalyticsEnabled?.(on),
  }
}
