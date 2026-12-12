<script setup lang="ts">

definePageMeta({ access: { tenant: true } })
useHead({ title: 'Генерация сценария · Школьные события' })
const route = useRoute()
const requestId = typeof route.query.request === 'string' ? route.query.request : ''
const back = { path: '/constructor', query: requestId ? { request: requestId } : {} }
await navigateTo(back, { replace: true })
</script>
<template><div /></template>
