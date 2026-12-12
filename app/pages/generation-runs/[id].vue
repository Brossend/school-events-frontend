<script setup lang="ts">
import { teacherText } from '~/utils/teacher-language'
definePageMeta({ access: { tenant: true } })
useHead({ title: 'Генерация сценария · Школьные события' })
const route = useRoute(), auth = useAuthStore()
const { data, pending, error, pauseReason, refresh } = useGenerationRun(() => String(route.params.id))
</script>
<template>
  <div class="generation-page">
    <header>
      <NuxtLink to="/constructor" class="muted">Конструктор / Подготовка проекта</NuxtLink>
      <h1>Подготовка сценария</h1>
    </header>
    <GenerationState v-if="data" :run="data" :show-diagnostics="auth.systemRole === 'system_admin'" :pending="pending" :read-error="error ? teacherText(error.message) : undefined" :pause-reason="pauseReason" @refresh="refresh" />
    <section v-else-if="pending" class="generation-state">
      <div class="generation-active ui-state ui-state--loading">
        <span class="spinner" aria-hidden="true" />
        <h2 aria-live="polite">Готовим сценарий</h2>
      </div>
    </section>
    <UiCard v-else>
      <UiState kind="error" title="Состояние недоступно" :description="error?.message"><UiButton @click="refresh">Загрузить ещё раз</UiButton></UiState>
    </UiCard>
  </div>
</template>
