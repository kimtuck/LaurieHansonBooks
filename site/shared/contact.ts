import * as v from 'valibot'

/** What the contact and libraries forms send to `/api/contact` (PRD PG-04, LIB-03). Shared by the form and the server. */

export const MAX_CONTACT_BODY_BYTES = 8 * 1024
export const MAX_MESSAGE_LENGTH = 3000

export const INQUIRY_TYPES = [
  ['general', 'A general question'],
  ['order', 'A question about my order'],
  ['bulk', 'Library, school or bulk order'],
  ['visit', 'School visit or reading'],
] as const

export const ContactSchema = v.object({
  type: v.picklist(INQUIRY_TYPES.map(([t]) => t), 'Please choose what your message is about.'),
  name: v.pipe(v.string(), v.trim(), v.nonEmpty('Please enter your name.'), v.maxLength(100, 'Please shorten your name to 100 characters.')),
  email: v.pipe(v.string(), v.trim(), v.toLowerCase(), v.maxLength(254), v.email('Please enter a whole email address, like name@example.com.')),
  organization: v.pipe(v.optional(v.nullable(v.string()), ''), v.transform((s) => (s ?? '').trim() || null), v.nullable(v.pipe(v.string(), v.maxLength(150, 'Please shorten the school or library name.')))),
  message: v.pipe(v.string(), v.trim(), v.nonEmpty('Please write your message.'), v.maxLength(MAX_MESSAGE_LENGTH, `Please keep your message under ${MAX_MESSAGE_LENGTH} characters.`)),
  page: v.pipe(v.string(), v.startsWith('/'), v.maxLength(300)),
  /** Left empty by people; filled in by many bots. Never shown */
  website: v.optional(v.string(), ''),
})

export type ContactRequest = v.InferInput<typeof ContactSchema>
export type ContactParse = { ok: true; contact: v.InferOutput<typeof ContactSchema> } | { ok: false; fields: Record<string, string> }

export function parseContact(input: unknown): ContactParse {
  const result = v.safeParse(ContactSchema, input)
  if (result.success) return { ok: true, contact: result.output }
  const fields: Record<string, string> = {}
  for (const issue of result.issues) fields[String(issue.path?.[0]?.key ?? 'form')] ??= issue.message
  return { ok: false, fields }
}
