<script setup lang="ts">
import type { ScenarioResult } from '~/types/generation'
import { createScenarioEditor } from '~/utils/scenario-editor'
import { teacherText } from '~/utils/teacher-language'

const props = defineProps<{ id: string; revisionId: string; autoOpen?: boolean }>()
const emit = defineEmits<{ updated: [scenario: ScenarioResult]; stale: []; autoOpened: [] }>()
const auth = useAuthStore()
const context = () => ({ scenario: props.id, school: auth.tenant?.school_id ?? '', user: auth.user?.id ?? '', role: auth.tenant?.role ?? '' })
const editor = createScenarioEditor(useScenarioEditorApi(props.id, context().school), context)
const { document: doc, checks, error, busy, uncertain, conflict, checklist, readyRun, pause, canEdit, block } = editor
const eligible = computed(() => canEdit.value && doc.value?.revision.id === props.revisionId)
const verified = computed(() => !!readyRun.value && readyRun.value === checks.value?.id && ['passed', 'passed_with_warnings'].includes(checks.value.status))
const open = ref(false)
const mode = ref<'verify' | 'confirm'>('verify')

function show(next: typeof mode.value) {
  mode.value = next
  open.value = true
}

function visibility() { editor.setVisible(open.value && !document.hidden) }

async function reconcile() {
  await editor.reconcile()
  if (!uncertain.value && editor.latest.value?.revision.id === props.revisionId) editor.acceptLatest()
}

watch([() => props.autoOpen, eligible], ([requested, allowed]) => {
  if (requested && allowed) {
    show('confirm')
    emit('autoOpened')
  }
})
watch(open, visibility)
watch(doc, value => {
  if (value?.revision.id === props.revisionId) emit('updated', value.scenario)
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
  <template v-if="eligible">
    <UiButton variant="secondary" @click="show('verify')">Проверить сценарий</UiButton>
    <UiButton variant="secondary" @click="show('confirm')">Подтвердить сценарий</UiButton>
  </template>
  <UiButton v-else-if="error && !doc" variant="secondary" @click="editor.load">Загрузить проверку повторно</UiButton>

  <UiModal v-model="open" class="scenario-review-dialog" :title="mode === 'verify' ? 'Автоматическая проверка' : 'Подтверждение сценария'">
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
    <template v-else-if="mode === 'confirm' && doc?.signoff?.is_confirmed">
      <UiAlert tone="info">Сценарий подтверждён для этой версии.</UiAlert>
      <p v-if="doc.signoff.user?.name">{{ doc.signoff.user.name }}</p>
      <p v-if="doc.signoff.teacher_notes">{{ doc.signoff.teacher_notes }}</p>
    </template>
    <template v-else>
      <p v-if="mode === 'confirm' && !verified && checks?.status !== 'running'">Перед подтверждением запустите автоматическую проверку этой версии.</p>
      <RevisionModeration :verification="checks" :pause="pause" />
      <div v-if="!verified || mode === 'verify'" class="generation-actions">
        <UiButton v-if="checks?.status !== 'running'" :loading="busy === 'verify'" :disabled="!!busy" @click="editor.verify">{{ verified ? 'Проверить повторно' : 'Запустить автоматическую проверку' }}</UiButton>
        <UiButton v-if="checks?.status === 'running' || pause" variant="secondary" :disabled="!!busy" @click="editor.refreshChecks">Обновить результат</UiButton>
        <UiButton v-if="verified && mode === 'verify'" variant="secondary" @click="mode = 'confirm'">К подтверждению</UiButton>
      </div>
      <TeacherSignoffForm v-if="verified && mode === 'confirm'" v-model="checklist" :block="block" :warnings="!!checks && (checks.p1 > 0 || checks.status === 'passed_with_warnings')" :busy="!!busy" @confirm="editor.signoff" />
    </template>
  </UiModal>
</template>
