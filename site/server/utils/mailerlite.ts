/**
 * Adds signups to MailerLite (PRD Q4, MKT-01), with plain `fetch` against its API
 * (https://developers.mailerlite.com/docs/subscribers.html).
 *
 * MailerLite sends the confirmation email itself when double opt-in is switched on in the MailerLite account, which
 * is where it must be set. Only the email and groups are sent: never a name, and never anything from an order (MKT-11).
 */

const ENDPOINT = 'https://connect.mailerlite.com/api/subscribers'
const TIMEOUT_MS = 5000
/** After this many attempts, or a refusal that retrying can't fix, a signup is left for a person to look at */
export const MAX_SYNC_ATTEMPTS = 5

export interface MailerLiteConfig {
  apiKey: string
  /**
   * JSON naming the MailerLite group IDs for each interest, e.g.
   * `{"newsletter": ["111"], "cara-nose-it-all": ["222"]}`. An interest that isn't listed uses `newsletter`'s.
   */
  groups: unknown
}

export type SyncResult = { ok: true } | { ok: false; error: string; retry: boolean }

/** Nuxt parses a JSON-looking environment value itself, so the setting may arrive as text or as an object. */
export function groupsFor(setting: unknown, interest: string): string[] {
  let map: unknown = setting || {}
  if (typeof map === 'string') {
    try {
      map = JSON.parse(map)
    } catch {
      throw new Error('MailerLite groups setting is not valid JSON')
    }
  }
  if (typeof map !== 'object' || map === null || Array.isArray(map)) throw new Error('MailerLite groups setting must be a JSON object')
  const groups = map as Record<string, unknown>
  const ids = groups[interest] ?? groups.newsletter ?? []
  if (!Array.isArray(ids) || !ids.every((id) => typeof id === 'string' && /^\d+$/.test(id))) {
    throw new Error(`MailerLite groups for "${interest}" must be a list of group IDs`)
  }
  return ids
}

/** Add or update one subscriber. Never throws: the signup is already saved, and a failure is retried later. */
export async function addSubscriber(config: MailerLiteConfig, email: string, interest: string, fetcher: typeof fetch = fetch): Promise<SyncResult> {
  if (!config.apiKey) return { ok: false, error: 'MailerLite is not configured', retry: true }
  try {
    const groups = groupsFor(config.groups, interest)
    const res = await fetcher(ENDPOINT, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Accept: 'application/json', Authorization: `Bearer ${config.apiKey}` },
      body: JSON.stringify({ email, groups }),
      signal: AbortSignal.timeout(TIMEOUT_MS),
    })
    if (res.ok) return { ok: true }
    const text = (await res.text().catch(() => '')).slice(0, 300)
    // 422 is MailerLite refusing this person, for example someone who unsubscribed before: trying again won't help
    return { ok: false, error: `MailerLite ${res.status}: ${text}`, retry: res.status !== 422 }
  } catch (error) {
    return { ok: false, error: error instanceof Error ? error.message : String(error), retry: true }
  }
}
