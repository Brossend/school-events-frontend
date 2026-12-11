<script setup lang="ts">
definePageMeta({})
useHead({ title: 'Мой профиль · Школьные события' })
const auth = useAuthStore()
const roleLabels = { none: 'Пользователь школы', catalog_curator: 'Куратор каталога', system_admin: 'Системный администратор', teacher: 'Педагог', school_admin: 'Администратор школы' }
</script>
<template>
  <div>
  <div class="page-heading"><div><h1>Мой профиль</h1></div></div>
  <UiAlert v-if="auth.bootstrapError" tone="error">{{ auth.bootstrapError }}</UiAlert>
  <div class="profile-grid">
    <UiCard><h2>{{ auth.user?.name }}</h2><dl class="profile-details"><div><dt>Рабочая почта</dt><dd>{{ auth.user?.email }}</dd></div><div><dt>Роль в системе</dt><dd>{{ roleLabels[auth.systemRole] }}</dd></div><div v-if="auth.tenant"><dt>Роль в школе</dt><dd>{{ roleLabels[auth.tenant.role] }}</dd></div></dl><UiButton variant="secondary" :loading="auth.busy" @click="auth.initialize(true)">Обновить профиль</UiButton></UiCard>
    <SchoolSelector />
  </div>
  <NuxtLink v-if="auth.tenant?.role === 'school_admin' || auth.systemRole === 'system_admin'" :to="{ path: '/invitations', query: auth.tenant ? { school: auth.tenant.school_id } : {} }" class="ui-button ui-button--primary">Пригласить педагога</NuxtLink>

  </div>
</template>
