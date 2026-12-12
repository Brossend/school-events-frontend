<script setup lang="ts">
import { teacherText } from '~/utils/teacher-language'
import type { GenerationRun } from '~/types/generation'
import { runLabels, moderationLabel, failureMessage } from '~/utils/generation'
defineProps<{ run: GenerationRun; pending?: boolean; readError?: string; pauseReason?: string; showDiagnostics?: boolean }>()
defineEmits<{ refresh: [] }>()
</script>
<template>
  <section class="generation-state" :class="`generation-state--${run.status}`" aria-labelledby="run-heading">
    <div v-if="run.status === 'queued' || run.status === 'running'" class="generation-active ui-state ui-state--loading">
      <span class="spinner" aria-hidden="true" />
      <h2 id="run-heading" aria-live="polite">{{ run.phase === 'review' ? 'Проверяем сценарий с помощью ИИ' : 'Готовим сценарий' }}</h2>
    </div>
    <div v-else class="generation-indicator">
      <div class="generation-result-mark" aria-hidden="true">{{ run.status === 'completed' ? '✓' : '!' }}</div>
      <h2 id="run-heading" aria-live="polite">{{ runLabels[run.status] }}</h2>
    </div>

    <UiAlert v-if="readError" tone="warning">
      <strong>Не удалось обновить состояние</strong>
      <p>{{ teacherText(readError) }}</p>
    </UiAlert>
    <UiAlert v-if="pauseReason === 'local_limit'">Ожидание приостановлено. Подготовка может продолжаться.</UiAlert>

    <template v-if="run.status === 'completed'">
      <p>Сценарий готов к оценке педагогом. Проверьте материал и источники перед проведением.</p>
      <p v-if="run.provider_name === 'litellm'">Результаты проверки ИИ доступны в сценарии.</p>
      <p v-else-if="run.moderation_status">{{ moderationLabel(run.moderation_status) }}</p>
      <UiAlert v-if="!run.scenario_id" tone="warning">Сценарий подготовлен, но его не удалось открыть. Обновите состояние.</UiAlert>
    </template>
    <template v-else-if="run.status === 'failed' || run.status === 'timed_out'">
      <p>{{ failureMessage(run) }}</p>
      <details v-if="showDiagnostics && run.error_message">
        <summary>Техническая диагностика</summary>
        <p>{{ run.error_message }}</p>
      </details>
    </template>

    <div v-if="run.status !== 'queued' && run.status !== 'running' || pauseReason === 'local_limit' || pauseReason === 'network_limit'" class="generation-actions">
      <NuxtLink v-if="run.status === 'completed' && run.scenario_id" :to="{ path: `/scenarios/${run.scenario_id}`, query: { run: run.id } }" class="ui-button ui-button--primary">Открыть сценарий</NuxtLink>
      <NuxtLink v-if="run.status === 'failed' || run.status === 'timed_out'" :to="{ path: '/constructor', query: { request: run.scenario_request_id, retry_run: run.id } }" class="ui-button ui-button--primary">Перейти к новой попытке</NuxtLink>
      <UiButton v-if="pauseReason === 'local_limit' || pauseReason === 'network_limit' || (run.status === 'completed' && !run.scenario_id)" variant="secondary" :loading="pending" @click="$emit('refresh')">Проверить ещё раз</UiButton>
    </div>
  </section>
</template>
