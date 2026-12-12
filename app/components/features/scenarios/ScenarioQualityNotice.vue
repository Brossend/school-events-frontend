<script setup lang="ts">
import { reviewLabels } from '~/utils/quality-review'
import { teacherField, teacherText, qualityAdvice } from '~/utils/teacher-language'
import type { QualityReview } from '~/types/generation'
defineProps<{ review?: QualityReview | null; mock?: boolean; confirmed?: boolean }>()
</script>
<template>
  <section v-if="review?.ai_review && !mock" class="expert-report" aria-label="Результаты проверки ИИ">
    <strong>Результаты проверки ИИ</strong>
    <p v-if="review.ai_review.status === 'edited'">После редактирования ИИ эту версию не проверял.</p>
    <p v-else-if="review.ai_review.status === 'unavailable'">ИИ не завершил проверку. Черновик сохранён. Проверьте содержание и источники вручную.</p>
    <template v-else>
      <ul>
        <li v-for="(label, key) in reviewLabels" :key="key" :class="{ issue: review.ai_review.checks[key] === 'fix' }">
          <span aria-hidden="true">{{ review.ai_review.checks[key] === 'ok' ? '✓' : '!' }}</span>
          {{ label }}{{ review.ai_review.checks[key] === 'fix' ? ' — нужна правка' : '' }}
        </li>
        <li v-if="review.technical_checks === 'passed'"><span aria-hidden="true">✓</span> Сумма таймингов</li>
      </ul>
      <p v-if="review.ai_review.corrected">Фрагментов исправлено и проверено повторно — {{ review.ai_review.corrected }}.</p>
      <p>Оценка ИИ не гарантирует точность фактов. Сверьте их с источниками.</p>
    </template>
    <p v-if="!confirmed"><b>Требуется подтверждение педагога.</b></p>
  </section>
  <UiAlert v-if="mock || review?.status === 'blocked' || review?.findings.length" class="quality-notice" :tone="review?.status === 'blocked' ? 'error' : 'warning'">
    <strong>{{ review?.status === 'blocked' ? 'Требуется исправление материала' : 'Проверьте сценарий перед проведением' }}</strong>
    <p v-if="mock">Сценарий создан в тестовом режиме. Дополните материалы перед использованием.</p>
    <details v-if="review?.findings.length"><summary>Замечания: {{ review.findings.length }}</summary><ul><li v-for="(finding, index) in review.findings" :key="index"><strong>{{ qualityAdvice(finding.path, finding.message) }}</strong><p v-if="finding.text">{{ teacherText(finding.text) }}</p><p class="muted">{{ teacherField(finding.path) }}</p></li></ul></details>
  </UiAlert>
</template>
<style scoped>
.expert-report { border: 1px solid var(--color-border); border-radius: 16px; padding: 18px 20px; font-size: 14px; line-height: 1.5; background: white; }
.expert-report strong { font-size: 17px; }
.expert-report ul { display: grid; grid-template-columns: repeat(auto-fit, minmax(min(100%, 220px), 1fr)); gap: 8px 16px; list-style: none; padding: 0; margin: 14px 0; }
.expert-report li { display: flex; gap: 8px; align-items: baseline; }
.expert-report li span { color: #086f4d; font-weight: 700; }
.expert-report .issue, .expert-report .issue span { color: #954307; }
.expert-report p { margin: 6px 0 0; }
</style>
