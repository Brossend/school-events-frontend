<script setup lang="ts">
import { vMotion } from '~/utils/motion'
import { onBeforeRouteLeave } from 'vue-router'
import { teacherPath, teacherText } from '~/utils/teacher-language'
import { ApiError } from '~/utils/api-error'
import { createScenarioEditor } from '~/utils/scenario-editor'
const props = defineProps<{ id: string }>(), auth = useAuthStore()
const context = () => ({ scenario: props.id, school: auth.tenant?.school_id ?? '', user: auth.user?.id ?? '', role: auth.tenant?.role ?? '' })
const editor = createScenarioEditor(useScenarioEditorApi(props.id, context().school), context)
const { document: doc, latest, draft, error, busy, uncertain, conflict, dirty, canEdit, savedVersion } = editor
const saveOpen = ref(false)
const initialVersion = Number(useRoute().query.version)
const editing = ref(false), inspectorOpen = ref(false), sourceId = ref<string | null>(null), discardOpen = ref(false), leaveOpen = ref(false)
const editSections = [
  { id: 'purpose', label: 'Цель и задачи' },
  { id: 'stages', label: 'Ход мероприятия' },
  { id: 'materials', label: 'Материалы' },
] as const
const editSection = ref<(typeof editSections)[number]['id']>('purpose')
const errorSummary = useTemplateRef<HTMLElement>('errorSummary')
const editorDocument = useTemplateRef<HTMLElement>('editorDocument')
const hasInlineError = ref(false)
const fieldErrors = computed(() => error.value instanceof ApiError ? error.value.details : [])
let leaveResolve: ((value: boolean) => void) | undefined
function beforeUnload(e: BeforeUnloadEvent) { if (dirty.value || busy.value) { e.preventDefault(); e.returnValue = '' } }
function visibility() { editor.setVisible(!document.hidden) }
function inspect(id: string) { sourceId.value = id; inspectorOpen.value = true }
watch(() => [auth.user?.id, auth.tenant?.school_id, props.id], () => { editing.value = false; inspectorOpen.value = false; sourceId.value = null; editor.reset() }, { flush: 'sync' })
watch(() => doc.value?.revision.id, (id, previous) => {
  if (id && !previous) editing.value = canEdit.value
  if (!canEdit.value) editing.value = false
})
onBeforeRouteLeave(() => { if (!dirty.value && !busy.value) return true; leaveOpen.value = true; return new Promise<boolean>(resolve => { leaveResolve = resolve }) })
watch(leaveOpen, value => { if (!value && leaveResolve) { leaveResolve(false); leaveResolve = undefined } })
function leave() { const resolve = leaveResolve; leaveResolve = undefined; leaveOpen.value = false; resolve?.(true) }
function accept() { editing.value = false; editor.acceptLatest(); discardOpen.value = false }
async function save(mode: 'new' | 'update') {
  saveOpen.value = false
  hasInlineError.value = false
  await editor.save(mode)
  if (savedVersion.value && !error.value && !dirty.value && !conflict.value) {
    await navigateTo('/scenarios/' + props.id + '?version=' + savedVersion.value, { replace: true })
    return
  }
  const field = fieldErrors.value[0]?.field
  if (field && canEdit.value) {
    const root = teacherPath(field).split('.')[0]
    editSection.value = root === 'stages' || root === 'materials' ? root : 'purpose'
    editing.value = true
  }
  if (error.value) {
    await nextTick()
    const input = editorDocument.value?.querySelector<HTMLElement>('input[aria-invalid="true"], textarea[aria-invalid="true"], select[aria-invalid="true"]')
    if (input) { hasInlineError.value = true; input.focus() }
    else errorSummary.value?.focus()
  }
}
onMounted(() => { window.addEventListener('beforeunload', beforeUnload); document.addEventListener('visibilitychange', visibility); visibility(); void editor.load(Number.isSafeInteger(initialVersion) && initialVersion > 0 ? initialVersion : undefined) })
onBeforeUnmount(() => { window.removeEventListener('beforeunload', beforeUnload); document.removeEventListener('visibilitychange', visibility); leaveResolve?.(false); editor.reset() })
</script>
<template>
  <div class="generation-page editor-workspace">
    <div v-if="error && !hasInlineError" ref="errorSummary" tabindex="-1">
      <UiAlert tone="error">{{ teacherText(error.message) }}</UiAlert>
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
        <UiButton variant="secondary" :disabled="!!busy" @click="editor.reconcile">Загрузить текущую версию</UiButton>
        <UiButton v-if="latest" variant="secondary" :disabled="!!busy" @click="discardOpen = true">Открыть сохранённую версию</UiButton>
      </div>
    </UiCard>

    <UiCard v-if="!doc && busy" class="scenario-loading"><UiState kind="loading" layout="form" title="Загружаем редактор" /></UiCard>
    <UiCard v-else-if="!doc">
      <NuxtLink :to="`/scenarios/${id}`" class="scenario-back">← К просмотру сценария</NuxtLink>
      <UiState kind="error" title="Редактор недоступен"><UiButton @click="editor.load()">Загрузить ещё раз</UiButton></UiState>
    </UiCard>
    <ScenarioResult
      v-else :scenario="doc.scenario" :school-name="auth.tenant?.school_name" :show-diagnostics="auth.systemRole === 'system_admin'" :switching-disabled="!!busy || dirty || conflict || !!uncertain"
      :switching="busy === 'history'" @inspect="inspect" @version="editor.history">
      <template #navigation>
        <div class="scenario-breadcrumb"><NuxtLink :to="`/scenarios/${id}?version=${doc.revision.version_number}`" class="scenario-back">← К просмотру сценария</NuxtLink><span>Редактор</span></div>
      </template>
      <template #actions>
        <div class="scenario-main-actions">
          <UiButton v-if="canEdit" :disabled="!dirty || !!busy || conflict || !!uncertain" :loading="busy === 'save'" @click="saveOpen = true">Сохранить</UiButton>
          <UiButton v-if="canEdit" variant="secondary" :disabled="!!busy" @click="editing = !editing">{{ editing ? 'Предпросмотр' : 'Редактировать' }}</UiButton>
        </div>
        <p v-if="dirty" class="text-warning" role="status">Есть несохранённые изменения</p>
        <p v-else-if="savedVersion === doc.revision.version_number" class="muted" role="status">Версия {{ savedVersion }} сохранена. Проверьте её перед подтверждением.</p>
      </template>
      <template v-if="editing && draft && canEdit" #editing>
        <section ref="editorDocument" class="ui-card editor-document" aria-labelledby="editor-section-title">
          <nav class="editor-section-nav" aria-label="Разделы редактора">
            <button v-for="section in editSections" :key="section.id" type="button" :aria-pressed="section.id === editSection" @click="editSection = section.id">{{ section.label }}</button>
          </nav>
          <h2 id="editor-section-title">{{ editSections.find(section => section.id === editSection)?.label }}</h2>
          <ScenarioEditFields v-model="draft" v-motion="`${editSection}:${doc.revision.id}`" :section="editSection" :disabled="!!busy || conflict || !!uncertain" :errors="fieldErrors" />
        </section>
      </template>
    </ScenarioResult>

    <VersionSaveDialog v-if="doc" v-model="saveOpen" :version="doc.revision.version_number" :confirmed="!!doc.signoff?.is_confirmed" @save="save" />
    <UiModal v-model="discardOpen" title="Заменить локальный черновик?">
      <p>Несохранённые изменения будут удалены из формы. Серверная версия откроется для дальнейшей работы.</p>
      <div class="actions"><UiButton variant="secondary" @click="discardOpen = false">Оставить черновик</UiButton><UiButton @click="accept">Открыть сохранённую версию</UiButton></div>
    </UiModal>
    <UiModal v-model="leaveOpen" title="Есть несохранённые изменения">
      <p>При уходе локальный черновик будет утрачен. Уже отправленная операция может завершиться на сервере.</p>
      <div class="actions"><UiButton variant="secondary" @click="leaveOpen = false">Остаться</UiButton><UiButton @click="leave">Уйти со страницы</UiButton></div>
    </UiModal>
    <SourceInspector v-model="inspectorOpen" :source-id="sourceId" />
  </div>
</template>
