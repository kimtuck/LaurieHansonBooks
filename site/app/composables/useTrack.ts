import type { BrowserEvent, BrowserEventName } from '#shared/analytics/events'

type Track = (name: BrowserEventName, details?: Partial<BrowserEvent>) => void

/**
 * Send an analytics event from a component (docs/ANALYTICS.md §4). Does nothing on the server, in Storybook (which
 * leaves the analytics plugin out), or when the visitor has turned analytics off.
 */
export function useTrack(): Track {
  const nuxtApp = useNuxtApp()
  return (name, details) => {
    if (import.meta.server) return
    const track = (nuxtApp as unknown as { $track?: Track }).$track
    track?.(name, details)
  }
}
