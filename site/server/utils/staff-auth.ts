import { createHmac, timingSafeEqual } from 'node:crypto'
import type { H3Event } from 'h3'
import { createServerClient } from '@supabase/ssr'
import type { AdminStore, StaffMember } from './admin'
import { FAKE_CODE, FAKE_STAFF } from './admin'

/**
 * Staff sign-in (PRD BO-01; TECHNICAL_DESIGN §6): a password, then a 6-digit code from an authenticator app. The
 * code step is off for now (see staffMfaRequired) and comes back by setting NUXT_STAFF_MFA=true.
 * Everything runs on the server. The session lives in httpOnly cookies that only /api/admin/* routes set.
 *
 * - `supabase`: Supabase Auth through @supabase/ssr, with the project's publishable key.
 * - `fake`: for the memory store (the browser tests, a developer's machine), with the people in FAKE_STAFF. It can't
 *   run on Netlify, because the memory store can't.
 */

export interface StaffSession {
  userId: string
  /** 'aal2' once the code from the authenticator app has been checked */
  aal: 'aal1' | 'aal2'
}

export interface StaffAuth {
  kind: 'supabase' | 'fake'
  /** Checks the email and password and starts a session that still needs its code */
  signIn(email: string, password: string): Promise<{ ok: true; userId: string } | { ok: false }>
  /** The session from the cookies, with its signature checked; null when there is none */
  session(): Promise<StaffSession | null>
  /** The authenticator already set up for this person, if any */
  verifiedFactor(): Promise<string | null>
  /** Starts setting up an authenticator: a QR code to scan, and the secret to type in instead */
  enroll(): Promise<{ factorId: string; qrCode: string; secret: string }>
  /** Checks a code; on success the session becomes 'aal2' */
  verify(factorId: string, code: string): Promise<boolean>
  signOut(): Promise<void>
}

const COOKIE_BASE = { httpOnly: true, sameSite: 'lax', path: '/' } as const
const secureFor = (event: H3Event) => getRequestProtocol(event, { xForwardedProto: true }) === 'https'

export function supabaseStaffAuth(event: H3Event, url: string, publishableKey: string): StaffAuth {
  const client = createServerClient(url, publishableKey, {
    cookieOptions: { name: 'lhb-staff' },
    cookies: {
      getAll: () => Object.entries(parseCookies(event)).map(([name, value]) => ({ name, value })),
      setAll: (cookies) => {
        for (const c of cookies) setCookie(event, c.name, c.value, { ...c.options, ...COOKIE_BASE, secure: secureFor(event) })
      },
    },
  })

  return {
    kind: 'supabase',
    async signIn(email, password) {
      const { data, error } = await client.auth.signInWithPassword({ email, password })
      return error || !data.user ? { ok: false } : { ok: true, userId: data.user.id }
    },
    async session() {
      // getClaims checks the token's signature, not just that a cookie exists
      const { data, error } = await client.auth.getClaims()
      if (error || !data?.claims?.sub) return null
      return { userId: data.claims.sub, aal: data.claims.aal === 'aal2' ? 'aal2' : 'aal1' }
    },
    async verifiedFactor() {
      const { data, error } = await client.auth.mfa.listFactors()
      if (error) return null
      return data.all.find((f) => f.factor_type === 'totp' && f.status === 'verified')?.id ?? null
    },
    async enroll() {
      // A set-up abandoned earlier would otherwise linger; only verified authenticators are kept
      const { data: listed } = await client.auth.mfa.listFactors()
      for (const f of listed?.all ?? []) {
        if (f.factor_type === 'totp' && f.status !== 'verified') await client.auth.mfa.unenroll({ factorId: f.id })
      }
      const { data, error } = await client.auth.mfa.enroll({ factorType: 'totp', friendlyName: `Laurie Hanson Books ${new Date().toISOString().slice(0, 16)}` })
      if (error || !data) throw new Error(`enroll: ${error?.message ?? 'no answer'}`)
      return { factorId: data.id, qrCode: data.totp.qr_code, secret: data.totp.secret }
    },
    async verify(factorId, code) {
      const { error } = await client.auth.mfa.challengeAndVerify({ factorId, code })
      return !error
    },
    async signOut() {
      await client.auth.signOut({ scope: 'local' })
    },
  }
}

// The stand-in. Its session is a signed cookie; nothing here protects anything real.

const FAKE_COOKIE = 'lhb-fake-staff'
const FAKE_KEY = 'memory store only: never used on Netlify'
const sign = (value: string) => createHmac('sha256', FAKE_KEY).update(value).digest('base64url')

export function fakeStaffAuth(event: H3Event): StaffAuth {
  const write = (s: StaffSession) => {
    const value = Buffer.from(JSON.stringify(s)).toString('base64url')
    setCookie(event, FAKE_COOKIE, `${value}.${sign(value)}`, { ...COOKIE_BASE, secure: secureFor(event) })
    current = s
  }
  const read = (): StaffSession | null => {
    const raw = getCookie(event, FAKE_COOKIE)
    const [value, mac] = raw?.split('.') ?? []
    if (!value || !mac) return null
    const a = Buffer.from(mac)
    const b = Buffer.from(sign(value))
    if (a.length !== b.length || !timingSafeEqual(a, b)) return null
    try {
      return JSON.parse(Buffer.from(value, 'base64url').toString()) as StaffSession
    } catch {
      return null
    }
  }
  let current: StaffSession | null | undefined
  const person = () => FAKE_STAFF.find((p) => p.userId === (current ?? read())?.userId)

  return {
    kind: 'fake',
    async signIn(email, password) {
      const p = FAKE_STAFF.find((x) => x.email === email.toLowerCase() && x.password === password)
      if (!p) return { ok: false }
      write({ userId: p.userId, aal: 'aal1' })
      return { ok: true, userId: p.userId }
    },
    async session() {
      if (current === undefined) current = read()
      return current
    },
    async verifiedFactor() {
      // The helper is asked to set up an authenticator every time, so the browser tests can always walk through it
      return person()?.enrolled ? 'fake-factor' : null
    },
    async enroll() {
      const qr = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 10 10"><rect width="10" height="10" fill="#fff"/><rect x="1" y="1" width="3" height="3"/><rect x="6" y="1" width="3" height="3"/><rect x="1" y="6" width="3" height="3"/></svg>`
      return { factorId: 'fake-new-factor', qrCode: `data:image/svg+xml;utf-8,${encodeURIComponent(qr)}`, secret: 'FAKESECRETFORTESTS' }
    },
    async verify(_factorId, code) {
      const s = current ?? read()
      if (!s || code !== FAKE_CODE) return false
      write({ ...s, aal: 'aal2' })
      return true
    },
    async signOut() {
      deleteCookie(event, FAKE_COOKIE, { path: '/' })
      current = null
    },
  }
}

/** The sign-in to use for this request: the stand-in only alongside the memory store */
export function useStaffAuth(event: H3Event): StaffAuth {
  const cached = event.context.staffAuth as StaffAuth | undefined
  if (cached) return cached
  let auth: StaffAuth
  if (useStore().kind === 'memory') auth = fakeStaffAuth(event)
  else {
    const config = useRuntimeConfig(event)
    if (!config.supabaseUrl || !config.supabasePublishableKey) {
      throw createError({ statusCode: 503, statusMessage: "The back office isn't set up yet (NUXT_SUPABASE_PUBLISHABLE_KEY)." })
    }
    auth = supabaseStaffAuth(event, config.supabaseUrl, config.supabasePublishableKey)
  }
  event.context.staffAuth = auth
  return auth
}

/** Set by the browser tests to walk through the code step; honoured only by the stand-in sign-in */
export const FAKE_MFA_COOKIE = 'lhb-fake-mfa'

/**
 * Whether sign-in asks for the code from an authenticator app (runtime config `staffMfa`, NUXT_STAFF_MFA). Off at
 * Laurie's request; turning it on needs nothing else, and anyone already signed in is asked for a code next time.
 */
export function staffMfaRequired(event: H3Event): boolean {
  // Nuxt turns NUXT_STAFF_MFA=true into a boolean; the string is checked too, in case it arrives unparsed
  const on: unknown = useRuntimeConfig(event).staffMfa
  if (on === true || on === 'true') return true
  return useStaffAuth(event).kind === 'fake' && getCookie(event, FAKE_MFA_COOKIE) === 'on'
}

/**
 * The signed-in staff member, or null. Requires a row in `staff`, since being signed in to Supabase isn't enough
 * (TECHNICAL_DESIGN §6), and the code step (aal2) when that is turned on.
 */
export async function currentStaff(event: H3Event, admin: AdminStore = useStore().admin): Promise<StaffMember | null> {
  if ('staff' in event.context) return event.context.staff as StaffMember | null
  const session = await useStaffAuth(event).session()
  const enough = session && (session.aal === 'aal2' || !staffMfaRequired(event))
  const staff = enough ? await admin.getStaff(session.userId) : null
  event.context.staff = staff
  return staff
}

/** For a route: the staff member, or a 401 (not signed in) or 403 (an owner-only action) */
export async function requireStaff(event: H3Event, role?: 'owner'): Promise<StaffMember> {
  const staff = await currentStaff(event)
  if (!staff) throw createError({ statusCode: 401, statusMessage: 'Please sign in' })
  if (role === 'owner' && staff.role !== 'owner') throw createError({ statusCode: 403, statusMessage: 'Only the owner can do that' })
  return staff
}

/** The staff member as the audit log names them */
export const actorOf = (s: StaffMember) => ({ id: s.userId, name: s.name })

/** Test sites show all their data, which is all test data; live leaves test events and orders out (BO-45, RPT-09) */
export const reportsIncludeTest = (event: H3Event) => useRuntimeConfig(event).siteEnv !== 'live'
