<script setup lang="ts">
import { onBeforeRouteLeave } from 'vue-router'
import { teacherField, teacherPath, teacherText } from '~/utils/teacher-language'
import { ApiError } from '~/utils/api-error'
import { createScenarioEditor } from '~/utils/scenario-editor'
const props = defineProps<{ id: string }>(), auth = useAuthStore()
const context = () => ({ scenario: props.id, school: auth.tenant?.school_id ?? '', user: auth.user?.id ?? '', role: auth.tenant?.role ?? '' })
const editor = createScenarioEditor(useScenarioEditorApi(props.id, context().school), context)
const { document: doc, latest, draft, checks, error, busy, uncertain, conflict, checklist, confirmed, pause, dirty, canEdit, block, savedVersion } = editor
const editing = ref(false), signoffOpen = ref(false), inspectorOpen = ref(false), sourceId = ref<string | null>(null), historyVersion = ref('1'), discardOpen = ref(false), leaveOpen = ref(false)
const editSections = [
  { id: 'purpose', label: 'Цель и задачи' },
  { id: 'stages', label: 'Ход мероприятия' },
  { id: 'materials', label: 'Материалы' },
] as const
const editSection = ref<(typeof editSections)[number]['id']>('purpose')
const errorSummary = useTemplateRef<HTMLElement>('errorSummary')
const fieldErrors = computed(() => error.value instanceof ApiError ? error.value.details : [])
let leaveResolve: ((value: boolean) => void) | undefined
function beforeUnload(e: BeforeUnloadEvent) { if (dirty.value || busy.value) { e.preventDefault(); e.returnValue = '' } }
function visibility() { editor.setVisible(!document.hidden) }
function inspect(id: string) { sourceId.value = id; inspectorOpen.value = true }
watch(() => [auth.user?.id, auth.tenant?.school_id, props.id], () => { editing.value = false; signoffOpen.value = false; inspectorOpen.value = false; sourceId.value = null; editor.reset() }, { flush: 'sync' })
watch(() => doc.value?.revision.id, (id, previous) => {
  signoffOpen.value = false
  historyVersion.value = String(doc.value?.revision.version_number ?? 1)
  if (id && !previous) editing.value = canEdit.value
  if (!canEdit.value) editing.value = false
})
watch(confirmed, value => { if (value) signoffOpen.value = false })
onBeforeRouteLeave(() => { if (!dirty.value && !busy.value) return true; leaveOpen.value = true; return new Promise<boolean>(resolve => { leaveResolve = resolve }) })
watch(leaveOpen, value => { if (!value && leaveResolve) { leaveResolve(false); leaveResolve = undefined } })
function leave() { const resolve = leaveResolve; leaveResolve = undefined; leaveOpen.value = false; resolve?.(true) }
function accept() { editing.value = false; editor.acceptLatest(); discardOpen.value = false }
async function save() {
  await editor.save()
  const field = fieldErrors.value[0]?.field
  if (field && canEdit.value) {
    const root = teacherPath(field).split('.')[0]
    editSection.value = root === 'stages' || root === 'materials' ? root : 'purpose'
    editing.value = true
  }
  if (error.value) {
    await nextTick()
    errorSummary.value?.focus()
  }
}
function goToReview(event: MouseEvent) {
  const panel = document.getElementById('scenario-review')
  if (!panel) return
  event.preventDefault()
  panel.scrollIntoView({ block: 'start' })
  panel.focus({ preventScroll: true })
}
onMounted(() => { window.addEventListener('beforeunload', beforeUnload); document.addEventListener('visibilitychange', visibility); visibility(); void editor.load() })
onBeforeUnmount(() => { window.removeEventListener('beforeunload', beforeUnload); document.removeEventListener('visibilitychange', visibility); leaveResolve?.(false); editor.reset() })
</script>
<template>
  <div class="generation-page editor-workspace">
    <div v-if="error" ref="errorSummary" tabindex="-1">
      <UiAlert tone="error">
        <strong>{{ teacherText(error.message) }}</strong>
        <ul v-if="fieldErrors.length">
          <li v-for="issue in fieldErrors" :key="issue.field + issue.message">{{ teacherField(issue.field) }}: {{ teacherText(issue.message) }}</li>
        </ul>
      </UiAlert>
    </div>
    <UiAlert v-if="uncertain" tone="warning">
      <strong>Результат операции неизвестен</strong>
      <p>Сверьте серверную версию. Ваши изменения сохранены в этой вкладке.</p>
      <UiButton variant="secondary" :disabled="!!busy" @click="editor.reconcile">Сверить результат</UiButton>
    </UiAlert>
    <UiCard v-if="conflict" class="editor-conflict">
      <h2>Версия изменилась — сравните изменения</h2>
      <p>Ваш черновик сохранён. Сравните оба текста перед сохранением.</p>
      <div v-if="latest" class="editor-compare">
        <div><h3>Ваши изменения</h3><ScenarioJson :value="draft" /></div>
        <div>
          <h3>На сервере · версия {{ latest.revision.version_number }}</h3>
          <ScenarioJson :value="{ concept: latest.revision.concept, pedagogical_goal: latest.revision.pedagogical_goal, pedagogical_tasks: latest.revision.content_payload.pedagogical_tasks ?? null, stages: latest.revision.content_payload.stages ?? null, materials: latest.revision.content_payload.materials ?? null }" />
        </div>
      </div>
      <div class="editor-actions">
        <UiButton variant="secondary" :disabled="!!busy" @click="editor.reconcile">Перечитать актуальную версию</UiButton>
        <UiButton v-if="latest" variant="secondary" :disabled="!!busy" @click="discardOpen = true">Использовать серверную версию</UiButton>
      </div>
    </UiCard>

    <UiCard v-if="!doc && busy" class="scenario-loading"><UiState kind="loading" title="Загружаем редактор" /></UiCard>
    <UiCard v-else-if="!doc">
      <NuxtLink :to="`/scenarios/${id}`" class="scenario-back">← К просмотру сценария</NuxtLink>
      <UiState kind="error" title="Редактор недоступен"><UiButton @click="editor.load">Повторить чтение</UiButton></UiState>
    </UiCard>
    <ScenarioResult v-else :scenario="doc.scenario" :school-name="auth.tenant?.school_name" :show-diagnostics="auth.systemRole === 'system_admin'" @inspect="inspect">
      <template #navigation>
        <div class="scenario-breadcrumb"><NuxtLink :to="`/scenarios/${id}`" class="scenario-back">← К просмотру сценария</NuxtLink><span>Редактор</span></div>
      </template>
      <template #actions>
        <div class="scenario-main-actions">
          <UiButton v-if="canEdit" :disabled="!dirty || !!busy || conflict || !!uncertain" :loading="busy === 'save'" @click="save">Сохранить новую версию</UiButton>
          <UiButton v-if="canEdit" variant="secondary" :disabled="!!busy" @click="editing = !editing">{{ editing ? 'Предпросмотр' : 'Редактировать' }}</UiButton>
          <a href="#scenario-review" class="ui-button ui-button--secondary" @click="goToReview">К проверке</a>
        </div>
        <p v-if="dirty" class="text-warning" role="status">Есть несохранённые изменения</p>
        <p v-else-if="savedVersion" class="muted" role="status">Версия {{ savedVersion }} сохранена. Проверьте её перед подтверждением.</p>
      </template>
      <template v-if="editing && draft && canEdit" #editing>
        <section class="ui-card editor-document" aria-labelledby="editor-section-title">
          <nav class="editor-section-nav" aria-label="Разделы редактора">
            <button v-for="section in editSections" :key="section.id" type="button" :aria-pressed="section.id === editSection" @click="editSection = section.id">{{ section.label }}</button>
          </nav>
          <h2 id="editor-section-title">{{ editSections.find(section => section.id === editSection)?.label }}</h2>
          <ScenarioEditFields v-model="draft" :section="editSection" :disabled="!!busy || conflict || !!uncertain" :errors="fieldErrors" />
        </section>
      </template>
      <template #moderation>
        <RevisionModeration :verification="checks" :busy="!!busy" :disabled="!canEdit || dirty || conflict || !!uncertain" :pause="pause" @verify="editor.verify" @refresh="editor.refreshChecks" />
        <UiCard class="editor-review-actions">
          <h2>Подтверждение и материалы</h2>
          <UiAlert v-if="confirmed" tone="info">Подтверждение текущей версии принято.</UiAlert>
          <p v-if="!canEdit" class="muted">Редактирование и подтверждение доступны для текущей версии при наличии прав.</p>
          <div class="editor-actions">
            <UiButton v-if="canEdit" :disabled="!!busy || dirty || conflict || !!uncertain" @click="signoffOpen = true">Подтвердить сценарий</UiButton>
            <ExportPanel :key="`${auth.user?.id}:${auth.tenant?.school_id}:${doc.revision.id}`" :scenario-id="id" :revision-id="doc.revision.id" :version="doc.revision.version_number" :disabled="dirty || !!busy || conflict || !!uncertain" />
          </div>
          <details v-if="doc.signoff" class="editor-signoff">
            <summary>Запись подтверждения</summary>
            <p>{{ doc.signoff.user?.name ?? 'Педагог' }} · {{ doc.signoff.confirmed_at ?? 'Дата не указана' }}</p>
            <p>{{ doc.signoff.teacher_notes }}</p>
          </details>
        </UiCard>
        <details class="revision-history">
          <summary>История версий</summary>
          <form class="editor-actions" @submit.prevent="editor.history(Number(historyVersion))">
            <UiField :model-value="historyVersion" label="Номер версии" type="number" min="1" required @update:model-value="historyVersion = String($event)" />
            <UiButton type="submit" :disabled="!!busy || dirty || !!uncertain" variant="secondary">Открыть версию</UiButton>
            <UiButton v-if="!doc.revision.is_current" :disabled="!!busy || dirty || !!uncertain" variant="secondary" @click="editor.load">Вернуться к текущей</UiButton>
          </form>
        </details>
      </template>
    </ScenarioResult>

    <UiModal v-model="signoffOpen" title="Подтверждение педагогом">
      <UiAlert v-if="error" tone="error">{{ teacherText(error.message) }}</UiAlert>
      <TeacherSignoffForm v-model="checklist" :block="block" :warnings="!!checks && (checks.p1 > 0 || checks.status === 'passed_with_warnings')" :busy="!!busy" @confirm="editor.signoff" />
    </UiModal>
    <UiModal v-model="discardOpen" title="Заменить локальный черновик?">
      <p>Несохранённые изменения будут удалены из формы. Серверная версия откроется для дальнейшей работы.</p>
      <div class="actions"><UiButton variant="secondary" @click="discardOpen = false">Оставить черновик</UiButton><UiButton @click="accept">Использовать серверную версию</UiButton></div>
    </UiModal>
    <UiModal v-model="leaveOpen" title="Есть несохранённые изменения">
      <p>При уходе локальный черновик будет утрачен. Уже отправленная операция может завершиться на сервере.</p>
      <div class="actions"><UiButton variant="secondary" @click="leaveOpen = false">Остаться</UiButton><UiButton @click="leave">Уйти со страницы</UiButton></div>
    </UiModal>
    <SourceInspector v-model="inspectorOpen" :source-id="sourceId" />
  </div>
</template>
