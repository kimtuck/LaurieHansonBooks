import { describe, expect, it } from 'vitest'
import { EMAIL_MESSAGE, parseSignup } from '#shared/signup'
import { addSubscriber, groupsFor } from '../../server/utils/mailerlite'

const valid = { email: '  Reader@Example.COM ', interest: 'cara-nose-it-all', page: '/books/cara-nose-it-all' }

describe('parseSignup', () => {
  it('trims and lowercases the address', () => {
    const r = parseSignup(valid)
    expect(r.ok && r.signup).toMatchObject({ email: 'reader@example.com', interest: 'cara-nose-it-all', website: '' })
  })

  it.each([['no-at-sign'], ['two@@example.com'], [''], [`${'a'.repeat(250)}@example.com`]])('refuses %j with a plain message', (email) => {
    expect(parseSignup({ ...valid, email })).toEqual({ ok: false, message: EMAIL_MESSAGE })
  })

  it('refuses an interest that is not a slug, or a page that is not ours', () => {
    expect(parseSignup({ ...valid, interest: 'Cara!' }).ok).toBe(false)
    expect(parseSignup({ ...valid, page: 'https://elsewhere.example/' }).ok).toBe(false)
  })
})

describe('MailerLite groups', () => {
  const setting = '{"newsletter": ["111"], "cara-nose-it-all": ["222"]}'

  it("uses the interest's own groups, or the newsletter's", () => {
    expect(groupsFor(setting, 'cara-nose-it-all')).toEqual(['222'])
    expect(groupsFor(setting, 'another-book')).toEqual(['111'])
    expect(groupsFor(JSON.parse(setting), 'newsletter')).toEqual(['111'])
    expect(groupsFor('', 'newsletter')).toEqual([])
  })

  it('refuses a setting that is not a map of group IDs', () => {
    expect(() => groupsFor('{oops', 'newsletter')).toThrow(/JSON/)
    expect(() => groupsFor('{"newsletter": "111"}', 'newsletter')).toThrow(/list of group IDs/)
    expect(() => groupsFor('["111"]', 'newsletter')).toThrow(/object/)
  })
})

describe('addSubscriber', () => {
  const config = { apiKey: 'key', groups: '{"newsletter": ["111"]}' }
  const reply = (status: number, body = '{}') => async () => new Response(body, { status })

  it('sends only the address and groups, with the key', async () => {
    let sent: { url: string; init: RequestInit } | undefined
    const fetcher = (async (url: string, init: RequestInit) => {
      sent = { url, init }
      return new Response('{}', { status: 201 })
    }) as unknown as typeof fetch
    expect(await addSubscriber(config, 'reader@example.com', 'newsletter', fetcher)).toEqual({ ok: true })
    expect(sent!.url).toBe('https://connect.mailerlite.com/api/subscribers')
    expect(JSON.parse(String(sent!.init.body))).toEqual({ email: 'reader@example.com', groups: ['111'] })
    expect((sent!.init.headers as Record<string, string>).Authorization).toBe('Bearer key')
  })

  it('treats an existing subscriber (200) as done', async () => {
    expect(await addSubscriber(config, 'a@example.com', 'newsletter', reply(200) as unknown as typeof fetch)).toEqual({ ok: true })
  })

  it("doesn't retry a refusal, but retries an outage", async () => {
    expect(await addSubscriber(config, 'a@example.com', 'newsletter', reply(422, '{"message":"invalid"}') as unknown as typeof fetch)).toMatchObject({ ok: false, retry: false })
    expect(await addSubscriber(config, 'a@example.com', 'newsletter', reply(503) as unknown as typeof fetch)).toMatchObject({ ok: false, retry: true })
    const down = (async () => {
      throw new Error('network down')
    }) as unknown as typeof fetch
    expect(await addSubscriber(config, 'a@example.com', 'newsletter', down)).toEqual({ ok: false, error: 'network down', retry: true })
  })

  it('waits, without calling MailerLite, when there is no key', async () => {
    expect(await addSubscriber({ apiKey: '', groups: '' }, 'a@example.com', 'newsletter')).toMatchObject({ ok: false, retry: true })
  })
})
