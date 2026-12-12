<script setup lang="ts">
import type { EditorDocument } from '~/types/editor'
import { createScenarioEditor } from '~/utils/scenario-editor'
import { teacherText } from '~/utils/teacher-language'

const props = defineProps<{ id: string; revisionId: string; autoOpen?: boolean }>()
const emit = defineEmits<{ updated: [doc: EditorDocument]; stale: []; autoOpened: [] }>()
const auth = useAuthStore()
const context = () => ({ scenario: props.id, school: auth.tenant?.school_id ?? '', user: auth.user?.id ?? '', role: auth.tenant?.role ?? '' })
const editor = createScenarioEditor(useScenarioEditorApi(props.id, context().school), context, { autoReady: true })
const { document: doc, checks, error, busy, uncertain, conflict, checklist, readyRun, pause, canEdit, block } = editor
const eligible = computed(() => canEdit.value && doc.value?.revision.id === props.revisionId)
const verified = computed(() => !!readyRun.value && readyRun.value === checks.value?.id && ['passed', 'passed_with_warnings'].includes(checks.value.status))
const open = ref(false)
const refreshPending = ref(false)
function reload() {
  if (open.value || busy.value) refreshPending.value = true
  else {
    refreshPending.value = false
    void editor.load()
  }
}
watch([open, busy], () => { if (refreshPending.value) reload() })
defineExpose({ reload })

function visibility() { editor.setVisible(open.value && !document.hidden) }

async function reconcile() {
  await editor.reconcile()
  if (!uncertain.value && editor.latest.value?.revision.id === props.revisionId) editor.acceptLatest()
}

watch([() => props.autoOpen, eligible], ([requested, allowed]) => {
  if (requested && allowed) {
    open.value = true
    emit('autoOpened')
  }
})
watch(open, visibility)
watch(doc, value => {
  if (value?.revision.id === props.revisionId) emit('updated', value)
  else if (value && open.value) emit('stale')
})
onMounted(() => {
  document.addEventListener('visibilitychange', visibility)
  visibility()
  void editor.load()
})
onBeforeUnmount(() => {
  document.removeEventListener('visibilitychange', visibility)
  editor.reset()
})
</script>

<template>
  <UiButton v-if="eligible" variant="secondary" @click="open = true">{{ doc?.signoff?.is_confirmed ? 'Подтверждено' : 'Подтвердить сценарий' }}</UiButton>
  <UiButton v-else-if="error && !doc" variant="secondary" @click="editor.load">Загрузить проверку повторно</UiButton>

  <UiModal v-model="open" class="scenario-review-dialog" title="Подтверждение сценария">
    <p class="muted">Версия {{ doc?.revision.version_number }}</p>
    <UiAlert v-if="error" tone="error">{{ teacherText(error.message) }}</UiAlert>
    <template v-if="uncertain">
      <UiAlert tone="warning">Результат действия неизвестен. Сначала обновите состояние.</UiAlert>
      <UiButton variant="secondary" :loading="!!busy" @click="reconcile">Обновить состояние</UiButton>
    </template>
    <UiAlert v-else-if="conflict || !eligible" tone="warning">
      Версия сценария изменилась или стала недоступна.
      <UiButton variant="secondary" @click="emit('stale')">Обновить сценарий</UiButton>
    </UiAlert>
    <template v-else-if="doc?.signoff?.is_confirmed">
      <UiAlert tone="info">Сценарий подтверждён для этой версии.</UiAlert>
      <p v-if="doc.signoff.user?.name">{{ doc.signoff.user.name }}</p>
      <p v-if="doc.signoff.teacher_notes">{{ doc.signoff.teacher_notes }}</p>
    </template>
    <template v-else>
      <RevisionModeration v-if="checks?.findings.length" :verification="checks" :pause="pause" />
      <UiAlert v-if="doc?.revision.quality_review?.status === 'blocked'" tone="warning">Перед подтверждением исправьте критические замечания в сценарии.</UiAlert>
      <template v-else-if="!verified">
        <p v-if="checks?.status === 'running'">Готовим версию к подтверждению…</p>
        <UiButton v-if="pause || checks?.status !== 'running'" variant="secondary" :disabled="!!busy" @click="editor.verify">Повторить подготовку</UiButton>
      </template>
      <TeacherSignoffForm v-else v-model="checklist" class="motion-reveal" :block="block" :warnings="!!checks && (checks.p1 > 0 || checks.status === 'passed_with_warnings')" :busy="!!busy" @confirm="editor.signoff" />
    </template>
  </UiModal>
</template>
