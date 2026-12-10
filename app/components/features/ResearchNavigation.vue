<script setup lang="ts">
const auth = useAuthStore()
</script>

<template>
  <nav class="research-nav" aria-label="Исследования и сравнения">
    <NuxtLink v-if="auth.tenant" to="/research">Обзор</NuxtLink>
    <NuxtLink v-if="auth.tenant" to="/comparisons">Сравнение сценариев</NuxtLink>
    <NuxtLink to="/pilot">Обратная связь</NuxtLink>
  </nav>
</template>
