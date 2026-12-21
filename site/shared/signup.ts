import * as v from 'valibot'

/** What the signup form sends to `/api/signup` (PRD MKT-01). Shared by the form and the server. */

export const NEWSLETTER = 'newsletter'
/** Largest request body `/api/signup` accepts, in bytes */
export const MAX_SIGNUP_BODY_BYTES = 4 * 1024

export const EMAIL_MESSAGE = 'Please enter a whole email address, like name@example.com.'

const slug = v.pipe(v.string(), v.regex(/^[a-z0-9]+(?:-[a-z0-9]+)*$/), v.maxLength(80))
const label = v.optional(v.nullable(v.pipe(v.string(), v.maxLength(100))))

export const SignupSchema = v.object({
  email: v.pipe(v.string(), v.trim(), v.toLowerCase(), v.maxLength(254), v.email()),
  /** 'newsletter', or the slug of the book they want to hear about */
  interest: slug,
  page: v.pipe(v.string(), v.startsWith('/'), v.maxLength(300)),
  /** Left empty by people; filled in by many bots. Never shown */
  website: v.optional(v.string(), ''),
  source: label,
  medium: label,
  campaign: label,
})

export type SignupRequest = v.InferInput<typeof SignupSchema>
export type ValidSignup = v.InferOutput<typeof SignupSchema>

export type SignupParse = { ok: true; signup: ValidSignup } | { ok: false; message: string }

export function parseSignup(input: unknown): SignupParse {
  const result = v.safeParse(SignupSchema, input)
  if (result.success) return { ok: true, signup: result.output }
  const emailIssue = result.issues.find((i) => i.path?.[0]?.key === 'email')
  return { ok: false, message: emailIssue ? EMAIL_MESSAGE : 'Something in the form was not right. Please try again.' }
}
