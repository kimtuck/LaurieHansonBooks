<script setup lang="ts">
import type { PriceSheet } from '#shared/admin'
import { errorMessage } from '~/composables/useAdmin'

definePageMeta({ layout: 'admin' })
useHead({ title: 'Prices · Back office' })

const api = useAdminApi()
const { me, load } = useAdminMe()
await load().catch(() => {})
const { data: sheet, error, refresh } = await useAsyncData('admin-prices', () => api.get<PriceSheet>('/api/admin/prices'))

interface RowState { busy: boolean; error: string; warnings: string[]; saved: string }
const rows = reactive<Record<string, RowState>>({})
const row = (id: string) => (rows[id] ??= { busy: false, error: '', warnings: [], saved: '' })

const pagesNote = (pages: string) =>
  pages === 'purged' ? 'The site shows it now.' : pages === 'failed' ? "The site's pages may take up to an hour to show it (checkout already uses it)." : ''

async function send(id: string, url: string, body: object, done: (r: Record<string, any>) => string) {
  const s = row(id)
  s.busy = true
  s.error = ''
  s.saved = ''
  try {
    const r = await api.post<Record<string, any>>(url, body)
    s.warnings = []
    await refresh()
    s.saved = done(r)
  } catch (e) {
    const data = (e as { data?: { status?: string; warnings?: string[] } }).data
    if ((e as { statusCode?: number }).statusCode === 409 && data?.status === 'confirm') s.warnings = data.warnings ?? []
    else s.error = errorMessage(e, "That couldn't be saved. Please try again.")
  } finally {
    s.busy = false
  }
}

const saveEdition = (value: { id: string } & Record<string, unknown>) =>
  send(value.id, '/api/admin/prices/edition', value, (r) =>
    `Saved. ${r.released ? `${r.released} pre-ordered ${r.released === 1 ? 'parcel is' : 'parcels are'} now ready to sign. ` : ''}${pagesNote(r.pages)}`,
  )
const saveShipping = (value: object) => send('shipping', '/api/admin/prices/shipping', value, (r) => `Saved. ${pagesNote(r.pages)}`)
</script>

<template>
  <div>
    <h1>Prices</h1>
    <p v-if="me && me.role !== 'owner'" class="warn">Only the owner can change prices.</p>
    <p v-else-if="error" class="alert" role="alert">The prices couldn't load. Please refresh the page.</p>
    <template v-else-if="sheet">
      <p class="muted">Orders already placed keep the price they were placed at. Checkout always uses the price saved here.</p>
      <div class="editions">
        <AdminPriceEditor
          v-for="e in sheet.editions" :key="e.id" :edition="e" :busy="row(e.id).busy" :error="row(e.id).error"
          :warnings="row(e.id).warnings" :saved="row(e.id).saved" @save="saveEdition"
        />
      </div>
      <h2>Shipping</h2>
      <AdminShippingEditor
        :shipping="sheet.shipping" :busy="row('shipping').busy" :error="row('shipping').error"
        :warnings="row('shipping').warnings" :saved="row('shipping').saved" @save="saveShipping"
      />
    </template>
  </div>
</template>

<style scoped>
.editions { display: flex; flex-direction: column; gap: 14px; }
</style>
