import { describe, expect, it, vi } from 'vitest'
import { FIRST_SOURCE_TTL_MS, VISIT_TIMEOUT_MS, resolveFirstSource, resolveVisit, type StoredVisit } from '#shared/analytics/visit'
import { DIRECT, type Source } from '#shared/analytics/source'

const ID_A = '11111111-1111-4111-8111-111111111111'
const ID_B = '22222222-2222-4222-8222-222222222222'
const google: Source = { source: 'google', medium: 'search', campaign: null }
const stored = (lastActiveAt: number, source: Source = google): StoredVisit => ({ id: ID_A, lastActiveAt, source })
const T = 1_800_000_000_000

describe('resolveVisit: a visit ends after 30 minutes without activity', () => {
  it('starts a visit when none is stored', () => {
    const entry = vi.fn(() => DIRECT)
    const { visit, isNew } = resolveVisit(null, T, () => ID_B, entry)
    expect(isNew).toBe(true)
    expect(visit).toEqual({ id: ID_B, lastActiveAt: T, source: DIRECT })
    expect(entry).toHaveBeenCalledOnce()
  })

  it('continues a visit active 29 minutes 59 seconds ago, keeping its source', () => {
    const entry = vi.fn(() => DIRECT)
    const { visit, isNew } = resolveVisit(stored(T - VISIT_TIMEOUT_MS + 1000), T, () => ID_B, entry)
    expect(isNew).toBe(false)
    expect(visit).toEqual({ id: ID_A, lastActiveAt: T, source: google })
    expect(entry).not.toHaveBeenCalled()
  })

  it('starts a new visit after exactly 30 minutes idle', () => {
    const { visit, isNew } = resolveVisit(stored(T - VISIT_TIMEOUT_MS), T, () => ID_B, () => DIRECT)
    expect(isNew).toBe(true)
    expect(visit.id).toBe(ID_B)
    expect(visit.source).toEqual(DIRECT)
  })

  it('each event extends the visit, so steady activity keeps one visit', () => {
    let visit = resolveVisit(null, T, () => ID_A, () => google).visit
    for (let i = 1; i <= 6; i++) {
      const next = resolveVisit(visit, T + i * 20 * 60 * 1000, () => ID_B, () => DIRECT)
      expect(next.isNew).toBe(false)
      visit = next.visit
    }
    expect(visit.id).toBe(ID_A)
  })

  it.each([
    ['unreadable data', 'not a visit'],
    ['a bad ID', { id: 'abc', lastActiveAt: T, source: google }],
    ['a missing time', { id: ID_A, source: google }],
    ['a clock that went backwards', stored(T + 60_000)],
  ])('starts a new visit for %s', (_label, value) => {
    expect(resolveVisit(value, T, () => ID_B, () => DIRECT).isNew).toBe(true)
  })
})

describe('resolveFirstSource: the first source is kept for 30 days', () => {
  it('stores the current source when none is stored', () => {
    expect(resolveFirstSource(null, T, google)).toEqual({ ...google, at: T })
  })

  it('keeps the first source within 30 days', () => {
    const first = { ...google, at: T - FIRST_SOURCE_TTL_MS + 1 }
    expect(resolveFirstSource(first, T, DIRECT)).toBe(first)
  })

  it('replaces it after 30 days', () => {
    const first = { ...google, at: T - FIRST_SOURCE_TTL_MS }
    expect(resolveFirstSource(first, T, DIRECT)).toEqual({ ...DIRECT, at: T })
  })
})
