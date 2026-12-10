<script setup lang="ts">
import { computed } from 'vue'
import type { PilotMetrics } from '~/types/pilot'
const props = defineProps<{ metrics: PilotMetrics; synthetic?: boolean }>()
const completed = computed(() => props.metrics.is_pilot_completed && props.metrics.sample_size >= props.metrics.target_sample_size && props.metrics.audited_responses_count >= props.metrics.sample_size && props.metrics.critical_cultural_errors_count === 0)
const cards = computed(() => {
  const m = props.metrics, b = m.sample_breakdown
  return [
    { key: 'time_saving_ge_50', title: 'Сокращение времени', value: m.median_relative_time_saving_percent, unit: '%', goal: 'От 50%', sample: `${m.sample_size} анкет`, description: 'По времени подготовки, указанному педагогами.' },
    { key: 'personalization_ge_70', title: 'Выбор персонализации', value: m.personalization_choice_percent, unit: '%', goal: 'От 70%', sample: `${b.personalization.selected} из ${b.personalization.total}`, description: 'Ответы анкеты; не результат причинного A/B-эксперимента.' },
    { key: 'manual_edit_under_20_ge_70', title: 'Ручные доработки ≤20%', value: m.manual_edit_under_20_percent_ratio, unit: '%', goal: 'От 70%', sample: `${b.manual_edits.under_20_percent} из ${b.manual_edits.total}`, description: 'Доля педагогов с указанным объёмом доработок.' },
    { key: 'cultural_usage_ge_60', title: 'Культурный контекст', value: m.cultural_context_usage_percent, unit: '%', goal: 'От 60%', sample: `${b.cultural_context.used} из ${b.cultural_context.total}`, description: 'Фактическое использование по ответам анкеты.' },
    { key: 'cultural_usefulness_ge_4', title: 'Полезность контекста', value: m.average_cultural_usefulness_score, unit: '/5', goal: 'От 4 из 5', sample: `Оценок: ${b.cultural_context.rated_count}`, description: 'Среднее только по использовавшим и оценившим контекст.' },
    { key: 'zero_critical_cultural_errors', title: 'Критические ошибки', value: m.critical_cultural_errors_count, unit: '', goal: '0 ошибок при полном покрытии', sample: `${m.audited_responses_count} из ${m.sample_size}`, description: 'По завершённым экспертным проверкам.' },
  ] as const
})
const resultTitle = computed(() => {
  const m = props.metrics
  if (completed.value) return 'Исследование завершено'
  if (m.is_expert_evaluation_completed && (m.critical_cultural_errors_count ?? 0) > 0) return 'Проверка завершена, найдены критические ошибки'
  return m.is_survey_completed ? 'Ответы собраны, проверка продолжается' : 'Идёт сбор ответов'
})
function status(key: keyof PilotMetrics['criteria_status']) {
  const m = props.metrics
  if (key === 'zero_critical_cultural_errors' && m.critical_cultural_errors_count === 0 && m.audited_responses_count < m.sample_size) return 'pending_review'
  return m.criteria_status[key]
}
function label(value: string) { return ({ pass: 'Цель достигнута', fail: 'Цель не достигнута', pending_data: 'Недостаточно данных', pending_review: 'Ожидается экспертиза' })[value] ?? 'Нет оценки' }
</script>
<template>
  <div class="pilot-metrics">
    <UiAlert v-if="synthetic" tone="warning">В показатели включены тестовые анкеты.</UiAlert>
    <UiState v-if="metrics.status === 'no_data'" kind="empty" title="Анкет пока нет" description="Показатели появятся после получения ответов." />
    <template v-else>
      <section class="fe010-panel fe010-form">
        <h3>{{ resultTitle }}</h3>
        <dl class="research-totals">
          <div><dt>Получено анкет</dt><dd>{{ metrics.sample_size }} <span>из {{ metrics.target_sample_size }}</span></dd></div>
          <div><dt>Проверено</dt><dd>{{ metrics.audited_responses_count }} <span>из {{ metrics.sample_size }}</span></dd></div>
          <div><dt>Ожидают проверки</dt><dd>{{ metrics.pending_expert_reviews_count }}</dd></div>
        </dl>
      </section>
      <h3>Показатели опроса</h3>
      <div class="fe010-kpi-grid">
        <article v-for="card in cards" :key="card.key" class="fe010-kpi">
          <h4 class="fe010-kpi__title">{{ card.title }}</h4>
          <p class="fe010-kpi__value">{{ card.value === null ? '—' : `${card.value}${card.unit}` }}</p>
          <p class="fe010-kpi__target">Цель {{ card.goal.toLowerCase() }}</p>
          <UiBadge :tone="status(card.key) === 'pass' ? 'success' : 'neutral'">{{ label(status(card.key)) }}</UiBadge>
          <p class="muted">{{ card.sample }} · {{ card.description }}</p>
        </article>
      </div>
      <p class="muted">Показатели описывают ответы педагогов. Критические ошибки учитываются по проверенным анкетам.</p>
    </template>
  </div>
</template>
