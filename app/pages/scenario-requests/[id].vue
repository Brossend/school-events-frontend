<script setup lang="ts">
definePageMeta({
  access: { tenant: true },
  middleware: [to => navigateTo({ path: '/constructor', query: { ...to.query, request: String(to.params.id) } }, { replace: true })],
})
</script>

<template><div /></template>
