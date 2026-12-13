<script setup lang="ts">
import { computed } from 'vue'
import type { JsonValue, ScenarioResult } from '~/types/generation'
const props = defineProps<{ scenario: ScenarioResult; schoolName?: string; showDiagnostics?: boolean; switchingDisabled?: boolean; switching?: boolean }>()
defineEmits<{ inspect: [id: string]; version: [version: number] }>()
const revision = computed(() => props.scenario.revision), content = computed(() => revision.value?.content_payload ?? {})
const audience = computed(() => { const value = content.value.target_audience; return value && typeof value === 'object' && !Array.isArray(value) ? value : {} })
const formatLabel = computed(() => { const value = content.value.format; const type = value && typeof value === 'object' && !Array.isArray(value) ? value.format_type : null; return typeof type === 'string' ? ({ class_hour: 'Классный час', quest: 'Квест', quiz: 'Викторина', roundtable: 'Круглый стол', workshop: 'Мастерская', festival: 'Фестиваль', competition: 'Конкурс', discussion: 'Обсуждение', concert: 'Концерт', other: 'Другой формат' } as Record<string, string>)[type] ?? 'Формат уточняется' : 'Формат не указан' })
const sections = [{ id: 'purpose', label: 'Цель и результат' }, { id: 'preparation', label: 'Подготовка' }, { id: 'stages', label: 'Ход мероприятия' }, { id: 'roles', label: 'Роли участников' }, { id: 'materials', label: 'Материалы' }, { id: 'recommendations', label: 'Рекомендации' }, { id: 'sources', label: 'Источники и факты' }]
const stages = computed(() => Array.isArray(content.value.stages) ? content.value.stages.filter(v => v && typeof v === 'object' && !Array.isArray(v)) as Record<string, JsonValue>[] : [])
function jump(id: string) { const section = document.getElementById(`scenario-${id}`); section?.scrollIntoView({ block: 'start', behavior: window.matchMedia?.('(prefers-reduced-motion: reduce)').matches ? 'instant' : 'smooth' }); section?.focus({ preventScroll: true }) }
function range(index: number) { const from = stages.value.slice(0, index).reduce((n, s) => n + (typeof s.duration_minutes === 'number' ? s.duration_minutes : 0), 0); const duration = stages.value[index]?.duration_minutes; return typeof duration === 'number' ? `${from}–${from + duration} мин` : 'Хронометраж не указан' }
</script>
<template>
  <div class="scenario-result">
    <header class="scenario-header">
      <slot name="navigation" />
      <h1>{{ scenario.title }}</h1>
      <div class="scenario-badges">
        <UiBadge v-if="revision && !revision.is_current">Предыдущая версия</UiBadge>
        <UiBadge v-else>{{ ({ draft: 'Черновик', completed: 'Есть подтверждение', archived: 'Архив' } as Record<string, string>)[scenario.status] ?? 'Статус уточняется' }}</UiBadge>
        <span v-if="revision" class="muted">Версия {{ revision.version_number }}</span>
      </div>
      <div v-if="revision && scenario.currentVersion" class="version-picker" role="group" aria-label="История версий">
        <strong>История версий</strong>
        <div class="version-options">
          <button
            v-for="n in scenario.currentVersion" :key="n" type="button"
            :disabled="switchingDisabled || switching || n === revision.version_number"
            :aria-pressed="n === revision.version_number" @click="$emit('version', n)">
            Версия {{ n }}{{ n === scenario.currentVersion ? ' · текущая' : '' }}
          </button>
        </div>
        <span v-if="switching" role="status">Открываем версию…</span>
      </div>
      <dl class="scenario-summary">
        <div><dt>Классы</dt><dd>{{ Array.isArray(audience.target_grades) ? audience.target_grades.join(', ') : 'Не указаны' }}</dd></div>
        <div v-if="audience.participants_count_min"><dt>Участники</dt><dd>{{ audience.participants_count_min }}<template v-if="audience.participants_count_max && audience.participants_count_max !== audience.participants_count_min">–{{ audience.participants_count_max }}</template></dd></div>
        <div><dt>Продолжительность</dt><dd>{{ revision ? `${revision.total_duration_minutes} мин` : 'Не указана' }}</dd></div>
        <div><dt>Формат</dt><dd>{{ formatLabel }}</dd></div>
        <div v-if="schoolName"><dt>Школа</dt><dd>{{ schoolName }}</dd></div>
      </dl>
    </header>
    <div v-if="$slots.actions" class="scenario-toolbar"><slot name="actions" /></div>
    <slot name="after-actions" />

    <details v-if="showDiagnostics" class="scenario-diagnostics">
      <summary>Техническая диагностика</summary>
      <p>Provider: {{ scenario.provider ?? 'unknown' }} · Model: {{ scenario.model ?? 'unknown' }}</p>
      <p>Scenario: {{ scenario.id }} · Revision: {{ revision?.id }}</p>
    </details>
    <div class="scenario-notices">
      <UiAlert v-if="revision && !revision.is_current" tone="warning">Показана версия {{ revision.version_number }}. Откройте актуальную версию перед внесением изменений.</UiAlert>
      <ScenarioQualityNotice v-if="revision" :hide-status="!!$slots['after-actions']" :review="revision.is_current ? revision.quality_review ?? scenario.quality_review : revision.quality_review" :confirmed="scenario.status === 'completed' && revision.is_current" :mock="scenario.provider === 'mock'" />
    </div>

    <UiState v-if="!revision" kind="empty" title="Версия сценария недоступна" />
    <template v-else>
      <slot v-if="$slots.editing" name="editing" />
      <div v-else class="scenario-layout">
        <nav class="scenario-toc" aria-label="Оглавление сценария">
          <strong>Содержание</strong>
          <a v-for="section in sections" :key="section.id" :href="`#scenario-${section.id}`" @click.prevent="jump(section.id)">{{ section.label }}</a>
        </nav>
        <div class="scenario-sections">
          <section id="scenario-purpose" tabindex="-1"><h2>Цель и ожидаемый результат</h2><p>{{ revision.concept }}</p><h3>Педагогическая цель</h3><p>{{ revision.pedagogical_goal }}</p><h3>Воспитательные задачи</h3><ScenarioJson :value="content.pedagogical_tasks" /><h3>Ожидаемые результаты</h3><ScenarioJson :value="content.expected_outcomes" /><h3 v-if="content.pedagogical_mechanism">Педагогический механизм</h3><ScenarioJson v-if="content.pedagogical_mechanism" :value="content.pedagogical_mechanism" /></section>
          <section id="scenario-preparation" tabindex="-1"><h2>Подготовка педагога</h2><ScenarioJson :value="content.preparation_checklist" /></section>
          <section id="scenario-stages" tabindex="-1"><h2>Ход мероприятия</h2><p v-if="!stages.length">Этапы не включены в ответ.</p><article v-for="(stage, i) in stages" :key="i" class="scenario-stage"><div class="scenario-stage-heading"><h3>{{ stage.title }}</h3><UiBadge tone="success">{{ range(i) }}</UiBadge></div><h4>Действия педагога</h4><p>{{ stage.teacher_actions }}</p><h4>Действия участников</h4><p>{{ stage.student_actions }}</p><template v-if="stage.dialogue_prompts"><h4>Вопросы для обсуждения</h4><ScenarioJson :value="stage.dialogue_prompts" /></template><UiAlert v-if="stage.teacher_tips">{{ stage.teacher_tips }}</UiAlert><p v-if="stage.transition_text" class="muted">{{ stage.transition_text }}</p></article><h3 v-if="content.activities">Задания и обратная связь</h3><ScenarioJson v-if="content.activities" :value="content.activities" /></section>
          <section id="scenario-roles" tabindex="-1"><h2>Роли участников</h2><ScenarioJson :value="content.roles" /></section>
          <section id="scenario-materials" tabindex="-1"><h2>Материалы и задания</h2><ScenarioJson :value="content.materials" /><h3>Ресурсы и реквизит</h3><ScenarioJson :value="content.props" /></section>
          <section id="scenario-recommendations" tabindex="-1"><h2>Методические рекомендации</h2><ScenarioJson :value="content.teacher_instructions" /></section>
          <section id="scenario-sources" tabindex="-1"><h2>Культурные сведения, источники и доказательства</h2><ScenarioCulturalClaims :value="content.cultural_claims" @inspect="$emit('inspect', $event)" /></section>
        </div>
      </div>
    </template>
  </div>
</template>

<style scoped>
.version-picker, .version-options { display: flex; align-items: center; flex-wrap: wrap; gap: 8px; }
.version-picker { font-size: 14px; margin-block: 12px; gap: 10px 16px; }
.version-options { max-height: 136px; overflow-y: auto; padding: 3px; }
.version-options button { background: white; color: #15574b; border: 1px solid #a9c8bf; border-radius: 10px; padding: 9px 13px; font: inherit; cursor: pointer; }
.version-options button:enabled:hover { background: #e4f6ed; }
.version-options button:disabled { cursor: default; opacity: .58; }
.version-options button[aria-pressed=true] { color: white; background: #08784f; border-color: #08784f; opacity: 1; }
</style>
