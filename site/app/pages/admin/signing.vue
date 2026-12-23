<script setup lang="ts">
import type { SigningCopy } from '#shared/admin'
import { errorMessage } from '~/composables/useAdmin'

definePageMeta({ layout: 'admin' })
useHead({ title: 'Signing sheet · Back office' })

const api = useAdminApi()
const { data: copies, error, refresh } = await useAsyncData('admin-signing', () => api.get<SigningCopy[]>('/api/admin/signing'))

/** Ticked parcels (a parcel is signed when all its copies are) */
const selected = ref<string[]>([])
const busy = ref(false)
const message = ref('')
const failure = ref('')

async function markSigned() {
  busy.value = true
  failure.value = ''
  try {
    const r = await api.post<{ changed: number }>('/api/admin/shipments/status', { ids: [...new Set(selected.value)], status: 'ready' })
    message.value = `${r.changed} ${r.changed === 1 ? 'parcel' : 'parcels'} marked signed and ready to mail.`
    selected.value = []
    await refresh()
  } catch (e) {
    failure.value = errorMessage(e, "Those couldn't be marked signed. Please try again.")
  } finally {
    busy.value = false
  }
}
const print = () => window.print()
</script>

<template>
  <div>
    <h1>Signing sheet</h1>
    <p class="muted noprint">
      Every copy waiting for your signature, by book. Print it to sign from, then tick what you've signed and mark it here.
      Ticking one copy ticks its whole parcel.
    </p>
    <p class="actions noprint">
      <button class="abtn quiet" type="button" @click="print">Print</button>
      <button class="abtn" type="button" :disabled="busy || !selected.length" @click="markSigned">
        {{ busy ? 'Saving…' : selected.length ? `Mark ${new Set(selected).size} signed` : 'Tick copies to mark them signed' }}
      </button>
    </p>
    <p v-if="message" class="ok noprint" role="status">{{ message }}</p>
    <p v-if="failure" class="alert noprint" role="alert">{{ failure }}</p>
    <p v-if="error" class="alert" role="alert">The signing sheet couldn't load. Please refresh the page.</p>
    <AdminSigningSheet v-else-if="copies" v-model:selected="selected" :copies="copies" selectable />
  </div>
</template>

<style scoped>
.actions { display: flex; gap: 12px; flex-wrap: wrap; }
</style>
