/**
 * Manage who can use the back office (TECHNICAL_DESIGN §12). Run from site/ with the database settings, for the
 * test or the live project:
 *
 *   node --env-file=.env scripts/staff.ts list
 *   node --env-file=.env scripts/staff.ts add laurie@example.com "Laurie" --owner
 *   node --env-file=.env scripts/staff.ts add helper@example.com "Helper"
 *   node --env-file=.env scripts/staff.ts reset-password laurie@example.com
 *   node --env-file=.env scripts/staff.ts reset-authenticator laurie@example.com
 *   node --env-file=.env scripts/staff.ts remove helper@example.com
 *
 * `add` creates the sign-in if there isn't one and prints a new password once: pass it on in person or by phone,
 * never by email. The person sets up an authenticator app the first time they sign in. `reset-authenticator` is for
 * a lost or replaced phone: their next sign-in sets up a new one. `remove` deletes the sign-in entirely.
 * Needs NUXT_SUPABASE_URL and NUXT_SUPABASE_SECRET_KEY; it never prints the key.
 */
import { randomBytes } from 'node:crypto'
import { createClient, type User } from '@supabase/supabase-js'

const url = process.env.NUXT_SUPABASE_URL
const key = process.env.NUXT_SUPABASE_SECRET_KEY
if (!url || !key) {
  console.error('Set NUXT_SUPABASE_URL and NUXT_SUPABASE_SECRET_KEY (for example with --env-file=.env).')
  process.exit(1)
}
const db = createClient(url, key, { auth: { persistSession: false, autoRefreshToken: false } })

const newPassword = () => randomBytes(18).toString('base64url')

async function findUser(email: string): Promise<User | null> {
  const wanted = email.trim().toLowerCase()
  for (let page = 1; ; page++) {
    const { data, error } = await db.auth.admin.listUsers({ page, perPage: 200 })
    if (error) throw new Error(`listing sign-ins: ${error.message}`)
    const found = data.users.find((u) => u.email?.toLowerCase() === wanted)
    if (found) return found
    if (data.users.length < 200) return null
  }
}

async function mustFind(email: string): Promise<User> {
  const user = await findUser(email)
  if (!user) throw new Error(`No sign-in for ${email}.`)
  return user
}

async function removeFactors(user: User): Promise<number> {
  const { data, error } = await db.auth.admin.mfa.listFactors({ userId: user.id })
  if (error) throw new Error(`listing authenticators: ${error.message}`)
  for (const f of data.factors) {
    const { error: e } = await db.auth.admin.mfa.deleteFactor({ id: f.id, userId: user.id })
    if (e) throw new Error(`removing an authenticator: ${e.message}`)
  }
  return data.factors.length
}

async function list() {
  const { data, error } = await db.from('staff').select('user_id,name,role,created_at').order('created_at')
  if (error) throw new Error(error.message)
  if (!data.length) return console.log('No staff yet. Add the owner with: scripts/staff.ts add <email> "<name>" --owner')
  for (const s of data) {
    const { data: u } = await db.auth.admin.getUserById(s.user_id)
    const { data: f } = await db.auth.admin.mfa.listFactors({ userId: s.user_id })
    const ready = f?.factors.some((x) => x.status === 'verified') ? 'authenticator set up' : 'no authenticator yet'
    console.log(`${s.name} <${u.user?.email ?? '?'}>: ${s.role}, ${ready}`)
  }
}

async function add(email: string, name: string, owner: boolean) {
  if (!/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(email)) throw new Error('Please give an email address.')
  if (!name?.trim()) throw new Error('Please give a name, as it should show in order histories.')
  let user = await findUser(email)
  let password: string | null = null
  if (!user) {
    password = newPassword()
    const { data, error } = await db.auth.admin.createUser({ email: email.trim().toLowerCase(), password, email_confirm: true })
    if (error || !data.user) throw new Error(`creating the sign-in: ${error?.message}`)
    user = data.user
  }
  const { error } = await db.from('staff').upsert({ user_id: user.id, name: name.trim(), role: owner ? 'owner' : 'staff' })
  if (error) throw new Error(`adding to staff: ${error.message}`)
  console.log(`${name.trim()} <${email}> can use the back office as ${owner ? 'owner' : 'staff'}.`)
  if (password) console.log(`Their password (shown only now): ${password}`)
  else console.log('They already had a sign-in, so their password is unchanged (reset-password makes a new one).')
}

async function resetPassword(email: string) {
  const user = await mustFind(email)
  const password = newPassword()
  const { error } = await db.auth.admin.updateUserById(user.id, { password })
  if (error) throw new Error(error.message)
  console.log(`New password for ${email} (shown only now): ${password}`)
}

async function resetAuthenticator(email: string) {
  const n = await removeFactors(await mustFind(email))
  console.log(`Removed ${n} authenticator${n === 1 ? '' : 's'} for ${email}. Their next sign-in sets up a new one.`)
}

async function remove(email: string) {
  const user = await mustFind(email)
  // Deleting the sign-in removes the staff row with it (on delete cascade); order histories keep the name
  const { error } = await db.auth.admin.deleteUser(user.id)
  if (error) throw new Error(error.message)
  console.log(`${email} can no longer sign in.`)
}

async function main() {
  const [command, ...args] = process.argv.slice(2)
  const words = args.filter((a) => !a.startsWith('--'))
  switch (command) {
    case 'list':
      return list()
    case 'add':
      return add(words[0] ?? '', words[1] ?? '', args.includes('--owner'))
    case 'reset-password':
      return resetPassword(words[0] ?? '')
    case 'reset-authenticator':
      return resetAuthenticator(words[0] ?? '')
    case 'remove':
      return remove(words[0] ?? '')
    default:
      console.log('Commands: list | add <email> "<name>" [--owner] | reset-password <email> | reset-authenticator <email> | remove <email>')
  }
}

main().catch((error) => {
  console.error(error instanceof Error ? error.message : error)
  process.exit(1)
})
