<script setup lang="ts">
definePageMeta({ access: { tenant: true } })
useHead({ title: 'Музыка · Школьные события' })
const auth = useAuthStore()
</script>

<template>
  <MusicWorkspace v-if="auth.tenant" :key="[auth.user?.id, auth.tenant.school_id].join(':')" />
</template>
