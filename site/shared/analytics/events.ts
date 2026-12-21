/** Event names and the shape the browser sends (docs/ANALYTICS.md §4). Add an event there first. */
import type { Device } from './source'

export const EVENT_NAMES = [
  'page_view',
  'book_view',
  'add_to_cart',
  'remove_from_cart',
  'outbound_click',
  'signup',
] as const
/** `begin_checkout`, `payment_started` and `payment_failed` are logged by the server itself, never accepted from browsers. */
export type BrowserEventName = (typeof EVENT_NAMES)[number]

export const EVENT_SCHEMA_VERSION = 1
/** Largest request body `/api/events` accepts, in bytes. */
export const MAX_EVENTS_BODY_BYTES = 8 * 1024
export const MAX_EVENTS_PER_REQUEST = 25

export interface BrowserEvent {
  id: string
  name: BrowserEventName
  visitId: string
  page: string
  device: Device
  source: string
  medium: string
  campaign: string | null
  firstSource: string | null
  firstMedium: string | null
  firstCampaign: string | null
  test: boolean
  book?: string
  edition?: string
  preorder?: boolean
  quantity?: number
  valueCents?: number
  destination?: string
  props?: Record<string, string | number | boolean | null>
}

export interface EventBatch {
  events: BrowserEvent[]
}
