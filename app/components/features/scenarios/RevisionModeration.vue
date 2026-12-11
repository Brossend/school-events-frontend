<script setup lang="ts">
import { vMotion } from '~/utils/motion'
import { teacherField, teacherText } from '~/utils/teacher-language'
import type { Verification } from '~/types/editor'
import { moderationLabel } from '~/utils/generation'
defineProps<{ verification: Verification | null; pause?: string }>()
</script>
<template>
  <section v-motion="verification?.status" class="editor-moderation" aria-label="Результат автоматической проверки">
    <p aria-live="polite">{{ verification ? moderationLabel(verification.status) : 'Проверка не загружена' }}</p>
    <div v-if="verification" class="editor-actions">
      <UiBadge :tone="verification.p0 ? 'warning' : 'neutral'">Критические: {{ verification.p0 }}</UiBadge>
      <UiBadge :tone="verification.p1 ? 'warning' : 'neutral'">Требуют внимания: {{ verification.p1 }}</UiBadge>
    </div>
    <p v-if="pause" role="status">{{ pause }}</p>
    <div v-for="finding in verification?.findings ?? []" :key="finding.id" class="verification-finding" :class="`verification-finding--${finding.severity}`">
      <strong>{{ finding.severity === 'P0' ? 'Нужно исправить до использования' : 'Обратите внимание' }}</strong>
      <p class="muted">{{ teacherField(finding.target_path) }}</p>
      <p>{{ teacherText(finding.message) }}</p>
      <p v-if="finding.suggested_fix"><strong>Рекомендация:</strong> {{ teacherText(finding.suggested_fix) }}</p>
    </div>
    <p v-if="verification?.id" class="muted">Если источники изменились, проверьте сценарий повторно.</p>
  </section>
</template>
