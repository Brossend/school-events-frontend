<script setup lang="ts">
import { vMotion } from '~/utils/motion'
import { teacherText } from '~/utils/teacher-language'
import type { GenerationRun } from '~/types/generation'
import { runLabels, moderationLabel, failureMessage } from '~/utils/generation'
defineProps<{ run: GenerationRun; pending?: boolean; readError?: string; pauseReason?: string; showDiagnostics?: boolean }>()
defineEmits<{ refresh: [] }>()
</script>
<template>
  <section v-motion="run.status" class="generation-state" :class="`generation-state--${run.status}`" aria-labelledby="run-heading">
    <div v-if="run.status === 'queued' || run.status === 'running'" class="generation-active ui-state ui-state--loading">
      <span class="spinner" aria-hidden="true" />
      <h2 id="run-heading" aria-live="polite">{{ runLabels[run.status] }}</h2>
    </div>
    <div v-else class="generation-indicator">
      <div class="generation-result-mark" aria-hidden="true">{{ run.status === 'completed' ? '✓' : '!' }}</div>
      <h2 id="run-heading" aria-live="polite">{{ runLabels[run.status] }}</h2>
    </div>

    <UiAlert v-if="run.provider_name === 'mock'" tone="warning">Сценарий создаётся в тестовом режиме. Это пример структуры; дополните материалы перед использованием.</UiAlert>
    <UiAlert v-if="readError" tone="warning">
      <strong>Не удалось обновить состояние</strong>
      <p>{{ teacherText(readError) }}</p>
      <p>Подготовка может продолжаться. Нажмите «Обновить состояние».</p>
    </UiAlert>
    <UiAlert v-if="pauseReason && pauseReason !== 'access'">
      {{ pauseReason === 'hidden' ? 'Обновите статус, чтобы проверить готовность.' : pauseReason === 'local_limit' ? 'Ожидание обновлений приостановлено. Подготовка может продолжаться. Обновите состояние.' : 'Не удалось обновить статус.' }}
    </UiAlert>

    <div v-if="run.status === 'running'" class="generation-progress" role="progressbar" aria-label="Генерация сценария"><span /></div>
    <template v-if="run.status === 'completed'">
      <p>Сценарий готов к оценке педагогом. Проверьте материал и источники перед проведением.</p>
      <p v-if="run.moderation_status">{{ moderationLabel(run.moderation_status) }}</p>
      <UiAlert v-if="!run.scenario_id" tone="warning">Сценарий подготовлен, но его не удалось открыть. Обновите состояние.</UiAlert>
    </template>
    <template v-else-if="run.status === 'failed' || run.status === 'timed_out'">
      <p>{{ failureMessage(run) }}</p>
      <details v-if="showDiagnostics && run.error_message">
        <summary>Техническая диагностика</summary>
        <p>{{ run.error_message }}</p>
      </details>
    </template>

    <div class="generation-actions">
      <NuxtLink v-if="run.status === 'completed' && run.scenario_id" :to="{ path: `/scenarios/${run.scenario_id}`, query: { run: run.id } }" class="ui-button ui-button--primary">Открыть сценарий</NuxtLink>
      <NuxtLink v-if="run.status === 'failed' || run.status === 'timed_out'" :to="{ path: '/constructor', query: { request: run.scenario_request_id, retry_run: run.id } }" class="ui-button ui-button--primary">Перейти к новой попытке</NuxtLink>
      <UiButton variant="secondary" :loading="pending" @click="$emit('refresh')">Обновить состояние</UiButton>
      <NuxtLink v-if="run.status === 'completed'" to="/events">Мои сценарии</NuxtLink>
    </div>
  </section>
</template>
