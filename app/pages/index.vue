<script setup lang="ts">
definePageMeta({ access: { tenant: true } })
useHead({ title: 'Главная · Школьные события' })
const auth = useAuthStore()
const api = useApi()
const { data, pending, error, refresh } = useSchoolResource(
  async signal => parseDashboard(await api.request('get', '/dashboard/summary', { signal, reportError: false })),
  undefined, undefined, { retainWhileLoading: true, snapshotList: 'dashboard' },
)
</script>
<template>
  <DashboardContent :dashboard="data" :pending="pending" :error="error" :name="auth.user?.name ?? ''" @refresh="refresh" />
</template>
