/**
 * Visit counting rules (docs/ANALYTICS.md §3). Every past number depends on these, so they are kept small,
 * pure and tested. Change them only on purpose, and say so in the analytics document.
 */
import type { Source } from './source'

/** A visit ends after 30 minutes without activity. */
export const VISIT_TIMEOUT_MS = 30 * 60 * 1000
/** The first-source label is remembered for 30 days. */
export const FIRST_SOURCE_TTL_MS = 30 * 24 * 60 * 60 * 1000

export interface StoredVisit {
  id: string
  /** Milliseconds since 1970 */
  lastActiveAt: number
  source: Source
}

export interface StoredFirstSource extends Source {
  at: number
}

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i

export function isStoredVisit(value: unknown): value is StoredVisit {
  const v = value as StoredVisit
  return !!v && typeof v.id === 'string' && UUID.test(v.id) && Number.isFinite(v.lastActiveAt) && !!v.source && typeof v.source.source === 'string'
}

/**
 * Continue the stored visit, or start a new one when there is none, it is unreadable, or it has been idle for
 * 30 minutes or more. A clock that went backwards also starts a new visit. `entrySource` is only called for a new visit.
 */
export function resolveVisit(
  stored: unknown,
  now: number,
  newId: () => string,
  entrySource: () => Source,
): { visit: StoredVisit; isNew: boolean } {
  if (isStoredVisit(stored)) {
    const idle = now - stored.lastActiveAt
    if (idle >= 0 && idle < VISIT_TIMEOUT_MS) return { visit: { ...stored, lastActiveAt: now }, isNew: false }
  }
  return { visit: { id: newId(), lastActiveAt: now, source: entrySource() }, isNew: true }
}

/** Keep the first source for 30 days from when it was first seen, then replace it with the current one. */
export function resolveFirstSource(stored: unknown, now: number, current: Source): StoredFirstSource {
  const s = stored as StoredFirstSource
  const valid = !!s && typeof s.source === 'string' && Number.isFinite(s.at) && now - s.at >= 0 && now - s.at < FIRST_SOURCE_TTL_MS
  return valid ? s : { ...current, at: now }
}
