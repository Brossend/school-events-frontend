<script setup lang="ts">
import { computed, ref, watch } from 'vue'
import type { JsonValue, ScenarioResult } from '~/types/generation'
const props = defineProps<{ scenario: ScenarioResult; schoolName?: string; showDiagnostics?: boolean; switchingDisabled?: boolean; switching?: boolean; manage?: boolean }>()
defineEmits<{ inspect: [id: string]; version: [version: number]; managed: []; download: [version: number] }>()
const revision = computed(() => props.scenario.revision), content = computed(() => revision.value?.content_payload ?? {})
const audience = computed(() => { const value = content.value.target_audience; return value && typeof value === 'object' && !Array.isArray(value) ? value : {} })
const formatLabel = computed(() => { const value = content.value.format; const type = value && typeof value === 'object' && !Array.isArray(value) ? value.format_type : null; return typeof type === 'string' ? ({ class_hour: 'Классный час', quest: 'Квест', quiz: 'Викторина', roundtable: 'Круглый стол', workshop: 'Мастерская', festival: 'Фестиваль', competition: 'Конкурс', discussion: 'Обсуждение', concert: 'Концерт', other: 'Другой формат' } as Record<string, string>)[type] ?? 'Формат уточняется' : 'Формат не указан' })
const sections = [{ id: 'purpose', label: 'Цель и результат' }, { id: 'preparation', label: 'Подготовка' }, { id: 'stages', label: 'Ход мероприятия' }, { id: 'roles', label: 'Роли участников' }, { id: 'materials', label: 'Материалы' }, { id: 'music', label: 'Музыка' }, { id: 'recommendations', label: 'Рекомендации' }, { id: 'sources', label: 'Источники и факты' }]
const stages = computed(() => Array.isArray(content.value.stages) ? content.value.stages.filter(v => v && typeof v === 'object' && !Array.isArray(v)) as Record<string, JsonValue>[] : [])
const result = ref<HTMLElement | null>(null)
const sectionList = ref<HTMLElement | null>(null)
const activeSection = ref('scenario-purpose')

watch(sectionList, (list, _, onCleanup) => {
  if (!list) return
  const scroller = list.closest('.app-content') ?? document.scrollingElement
  const scrollTarget = scroller === document.scrollingElement ? window : scroller
  let frame = 0
  function refresh() {
    frame = 0
    const items = Array.from(list?.children ?? []).filter(item => item.id)
    let current = items[0]
    const viewportTop = scroller === document.scrollingElement ? 0 : scroller?.getBoundingClientRect().top ?? 0
    if (scroller && scroller.scrollTop > 0 && scroller.scrollHeight - scroller.scrollTop - scroller.clientHeight <= 2) current = items.at(-1)
    else for (const item of items) {
      const margin = parseFloat(getComputedStyle(item).scrollMarginTop) || 0
      if (item.getBoundingClientRect().top > viewportTop + margin + 2) break
      current = item
    }
    if (current) activeSection.value = current.id
  }
  function schedule() { if (!frame) frame = window.requestAnimationFrame(refresh) }
  scrollTarget?.addEventListener('scroll', schedule, { passive: true })
  window.addEventListener('resize', schedule)
  const observer = typeof ResizeObserver === 'undefined' ? null : new ResizeObserver(schedule)
  observer?.observe(list)
  if (result.value) observer?.observe(result.value)
  refresh()
  onCleanup(() => {
    scrollTarget?.removeEventListener('scroll', schedule)
    window.removeEventListener('resize', schedule)
    observer?.disconnect()
    window.cancelAnimationFrame(frame)
  })
}, { flush: 'post' })

function jump(id: string) { const section = sectionList.value?.querySelector<HTMLElement>(`#scenario-${id}`); section?.scrollIntoView({ block: 'start', behavior: window.matchMedia?.('(prefers-reduced-motion: reduce)').matches ? 'instant' : 'smooth' }); section?.focus({ preventScroll: true }) }
function range(index: number) { const from = stages.value.slice(0, index).reduce((n, s) => n + (typeof s.duration_minutes === 'number' ? s.duration_minutes : 0), 0); const duration = stages.value[index]?.duration_minutes; return typeof duration === 'number' ? `${from}–${from + duration} мин` : 'Хронометраж не указан' }
</script>
<template>
  <div ref="result" class="scenario-result">
    <header class="scenario-header">
      <slot name="navigation" />
      <h1>{{ scenario.title }}</h1>
      <div class="scenario-badges">
        <UiBadge v-if="scenario.archived">Архив</UiBadge>
        <UiBadge v-else-if="revision">{{ scenario.versions?.find(v => v.id === revision?.id)?.confirmed ?? (scenario.status === 'completed' && revision.is_current) ? 'Подтверждена' : 'Черновик' }}</UiBadge>
        <ScenarioVersions v-if="revision && scenario.versions?.length" :scenario="scenario" :revision="revision" :manage="manage" :disabled="switchingDisabled" @version="$emit('version', $event)" @managed="$emit('managed')" @download="$emit('download', $event)" />
        <span v-else-if="revision" class="muted">Версия {{ revision.version_number }}</span>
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
      <UiAlert v-if="revision && !revision.is_current" tone="warning">Показана версия {{ revision.version_number }}. Текущая версия — {{ scenario.currentVersion }}.</UiAlert>
      <ScenarioQualityNotice v-if="revision" :hide-status="!!$slots['after-actions']" :review="revision.is_current ? revision.quality_review ?? scenario.quality_review : revision.quality_review" :confirmed="scenario.status === 'completed' && revision.is_current" :mock="scenario.provider === 'mock'" />
    </div>

    <UiState v-if="!revision" kind="empty" title="Версия сценария недоступна" />
    <template v-else>
      <slot v-if="$slots.editing" name="editing" />
      <div v-else class="scenario-layout">
        <nav class="scenario-toc" aria-label="Оглавление сценария">
          <strong>Содержание</strong>
          <template v-for="section in sections" :key="section.id">
            <a v-if="section.id !== 'music' || $slots.music" :href="`#scenario-${section.id}`" :aria-current="activeSection === `scenario-${section.id}` ? 'location' : undefined" @click.prevent="jump(section.id)">{{ section.label }}</a>
          </template>
        </nav>
        <div ref="sectionList" class="scenario-sections">
          <section id="scenario-purpose" tabindex="-1"><h2>Цель и ожидаемый результат</h2><p>{{ revision.concept }}</p><h3>Педагогическая цель</h3><p>{{ revision.pedagogical_goal }}</p><h3>Воспитательные задачи</h3><ScenarioJson :value="content.pedagogical_tasks" /><h3>Ожидаемые результаты</h3><ScenarioJson :value="content.expected_outcomes" /><h3 v-if="content.pedagogical_mechanism">Педагогический механизм</h3><ScenarioJson v-if="content.pedagogical_mechanism" :value="content.pedagogical_mechanism" /></section>
          <section id="scenario-preparation" tabindex="-1"><h2>Подготовка педагога</h2><ScenarioJson :value="content.preparation_checklist" /></section>
          <section id="scenario-stages" tabindex="-1"><h2>Ход мероприятия</h2><p v-if="!stages.length">Этапы не включены в ответ.</p><article v-for="(stage, i) in stages" :key="i" class="scenario-stage"><div class="scenario-stage-heading"><h3>{{ stage.title }}</h3><UiBadge tone="success">{{ range(i) }}</UiBadge></div><h4>Действия педагога</h4><p>{{ stage.teacher_actions }}</p><h4>Действия участников</h4><p>{{ stage.student_actions }}</p><template v-if="stage.dialogue_prompts"><h4>Вопросы для обсуждения</h4><ScenarioJson :value="stage.dialogue_prompts" /></template><UiAlert v-if="stage.teacher_tips">{{ stage.teacher_tips }}</UiAlert><p v-if="stage.transition_text" class="muted">{{ stage.transition_text }}</p></article><h3 v-if="content.activities">Задания и обратная связь</h3><ScenarioJson v-if="content.activities" :value="content.activities" /></section>
          <section id="scenario-roles" tabindex="-1"><h2>Роли участников</h2><ScenarioJson :value="content.roles" /></section>
          <section id="scenario-materials" tabindex="-1"><h2>Материалы и задания</h2><ScenarioJson :value="content.materials" /><h3>Ресурсы и реквизит</h3><ScenarioJson :value="content.props" /></section>
          <section v-if="$slots.music" id="scenario-music" tabindex="-1"><slot name="music" /></section>
          <section id="scenario-recommendations" tabindex="-1"><h2>Методические рекомендации</h2><ScenarioJson :value="content.teacher_instructions" /></section>
          <section id="scenario-sources" tabindex="-1"><h2>Культурные сведения, источники и доказательства</h2><ScenarioCulturalClaims :value="content.cultural_claims" @inspect="$emit('inspect', $event)" /></section>
        </div>
      </div>
    </template>
  </div>
</template>
