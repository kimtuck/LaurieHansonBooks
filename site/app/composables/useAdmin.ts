import type { AdminMe } from '#shared/admin'

/** The message a server error carries, or a fallback */
export const errorMessage = (e: unknown, fallback: string): string =>
  (e as { data?: { statusMessage?: string; message?: string } }).data?.statusMessage ?? fallback

/** Field messages from a 400 the server's checks sent */
export const fieldMessages = (e: unknown): Record<string, string> => (e as { data?: { data?: { fields?: Record<string, string> } } }).data?.data?.fields ?? {}

/**
 * Calls to /api/admin from the back office's pages. A 401 (signed out, or the session ended) goes to the sign-in
 * page and comes back here afterwards.
 */
export function useAdminApi() {
  const route = useRoute()
  const call = async <T>(url: string, options: Parameters<typeof $fetch>[1] = {}): Promise<T> => {
    try {
      return (await $fetch(url, options as never)) as T
    } catch (e) {
      if ((e as { statusCode?: number }).statusCode === 401) {
        await navigateTo(`/admin/sign-in?next=${encodeURIComponent(route.fullPath)}`)
      }
      throw e
    }
  }
  return {
    get: <T>(url: string, query?: Record<string, unknown>) => call<T>(url, { query }),
    post: <T>(url: string, body?: unknown) => call<T>(url, { method: 'POST', body: body as never }),
  }
}

/** Who is signed in, loaded once for every back-office page */
export function useAdminMe() {
  const me = useState<AdminMe | null>('admin-me', () => null)
  const api = useAdminApi()
  const load = async () => {
    if (!me.value) me.value = await api.get<AdminMe>('/api/admin/me')
    return me.value
  }
  return { me, load }
}
