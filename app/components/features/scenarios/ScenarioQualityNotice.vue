<script setup lang="ts">
import { teacherField, teacherText, qualityAdvice } from '~/utils/teacher-language'
import type { QualityReview } from '~/types/generation'
defineProps<{ review?: QualityReview | null; mock?: boolean; confirmed?: boolean; hideStatus?: boolean }>()
</script>
<template>
  <p v-if="!hideStatus && review?.ai_review && !mock" class="muted">
    <template v-if="review.ai_review.status === 'passed'">ИИ проверил сценарий<span v-if="review.ai_review.corrected"> · исправлено и проверено повторно — {{ review.ai_review.corrected }}</span></template>
    <template v-else-if="review.ai_review.status === 'edited'">ИИ эту версию не проверял</template>
    <template v-else-if="review.ai_review.status === 'needs_revision'">У ИИ есть замечания</template>
    <template v-else>ИИ не завершил проверку</template>
  </p>
  <UiAlert v-if="mock || review?.status === 'blocked' || review?.findings.length" class="quality-notice" :tone="review?.status === 'blocked' ? 'error' : 'warning'">
    <strong>{{ review?.status === 'blocked' ? 'Требуется исправление материала' : 'Проверьте сценарий перед проведением' }}</strong>
    <p v-if="mock">Сценарий создан в тестовом режиме. Дополните материалы перед использованием.</p>
    <details v-if="review?.findings.length"><summary>Замечания: {{ review.findings.length }}</summary><ul><li v-for="(finding, index) in review.findings" :key="index"><strong>{{ qualityAdvice(finding.path, finding.message) }}</strong><p v-if="finding.text">{{ teacherText(finding.text) }}</p><p class="muted">{{ teacherField(finding.path) }}</p></li></ul></details>
  </UiAlert>
</template>
