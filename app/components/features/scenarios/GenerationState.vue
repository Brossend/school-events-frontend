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
      <h2 id="run-heading" aria-live="polite">{{ runLabels[run.status] }}</h2>
      <p v-if="run.status === 'queued'">Запрос принят в очередь. Выполнение ещё не началось.</p>
      <p v-else>Готовим сценарий с учётом ваших условий.</p>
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
      {{ pauseReason === 'hidden' ? 'Опрос приостановлен в неактивной вкладке.' : pauseReason === 'local_limit' ? 'Ожидание обновлений приостановлено. Подготовка может продолжаться. Обновите состояние.' : 'Автоматический опрос приостановлен после ошибок связи.' }}
    </UiAlert>

    <div v-if="run.status === 'running'" class="generation-progress" role="progressbar" aria-label="Генерация сценария"><span /></div>
    <div v-if="run.status === 'queued' || run.status === 'running'" class="generation-phases">
      <div><img src="/icons/fe006/check.svg" alt="" width="18" height="18"><span>Запрос сохранён и задача принята</span></div>
      <div><img :src="run.status === 'running' ? '/icons/fe006/loader.svg' : '/icons/fe006/circle.svg'" :class="{ 'generation-spin': run.status === 'running' }" alt="" width="18" height="18"><span>{{ run.status === 'running' ? 'Генерация выполняется' : 'Ожидание выполнения' }}</span></div>
      <div><img src="/icons/fe006/circle.svg" alt="" width="18" height="18"><span>Получение готового сценария</span></div>
    </div>
    <template v-else-if="run.status === 'completed'">
      <p>Сценарий готов к оценке педагогом. Проверьте материал и источники перед проведением.</p>
      <p v-if="run.moderation_status">{{ moderationLabel(run.moderation_status) }}</p>
      <UiAlert v-if="!run.scenario_id" tone="warning">Сценарий подготовлен, но его не удалось открыть. Обновите состояние.</UiAlert>
    </template>
    <template v-else>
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
      <NuxtLink v-if="run.status === 'completed'" to="/events">Мои мероприятия</NuxtLink>
    </div>
  </section>
</template>
