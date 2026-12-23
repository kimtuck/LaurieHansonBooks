<script setup lang="ts">
import type { AdminCounts } from '#shared/admin'
import type { Report } from '#shared/reports'

definePageMeta({ layout: 'admin' })
useHead({ title: 'Dashboard · Back office' })

const api = useAdminApi()
const { data, error } = await useAsyncData('admin-dashboard', () =>
  api.get<{ counts: AdminCounts; last30: Report; before: Report; from: string; to: string }>('/api/admin/dashboard'),
)
</script>

<template>
  <div>
    <h1>Dashboard</h1>
    <p v-if="error" class="alert" role="alert">The dashboard couldn't load. Please refresh the page.</p>
    <template v-else-if="data">
      <h2>Waiting for you</h2>
      <AdminWorkCounts :counts="data.counts" />
      <h2>The last 30 days</h2>
      <AdminSummaryCards :current="data.last30" :previous="data.before" />
      <p class="muted"><NuxtLink to="/admin/reports">See the full reports</NuxtLink></p>
    </template>
    <p v-else class="muted">Loading…</p>
  </div>
</template>
