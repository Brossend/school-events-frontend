<script setup lang="ts">
import { teacherText } from '~/utils/teacher-language'
import { createExportController } from '~/utils/export-controller'
import { createExportBlobSaver } from '~/utils/export-download'
const emit = defineEmits<{ opened: [] }>()
const props=defineProps<{ scenarioId:string; revisionId:string; version:number; historical?:boolean; disabled?:boolean; autoOpen?:boolean }>(),auth=useAuthStore(),open=ref(false)
const context=()=>({user:auth.user?.id??'',school:auth.tenant?.school_id??'',scenario:props.scenarioId,revision:props.revisionId,version:props.version,...(props.historical ? {historical:true} : {})})
const saver=createExportBlobSaver(),ctrl=createExportController(useExportApi({...context()}),context,{getItem:key=>localStorage.getItem(key),setItem:(key,value)=>localStorage.setItem(key,value)},saver.save)
const {format,receipt,snapshot,history,job,error,pending,pause,gate,activeEntry,storageBlocked,downloaded}=ctrl
const jobPanel = useTemplateRef<HTMLElement>('jobPanel')
const newAllowed = computed(() => !!receipt.value?.jobId && history.value.some(entry => entry.id === receipt.value?.jobId && ['ready', 'failed'].includes(entry.status)))
const previousFiles = computed(() => history.value.filter(entry => entry.id !== job.value?.id))
const accepted = computed(() => receipt.value?.phase === 'accepted' && !!receipt.value.jobId)
const showingAccepted = computed(() => accepted.value && receipt.value?.jobId === job.value?.id)
const createBlocked = computed(() => props.disabled || !!gate.value || storageBlocked.value)
const needsReview = computed(() => {
  const document = snapshot.value?.document
  return !!document && !!gate.value && document.revision.is_current && !document.archived
})
async function showHistoryJob(id: string) {
  await ctrl.show(id)
  if (job.value?.id === id) await focusJob()
}
async function focusJob() {
  await nextTick()
  jobPanel.value?.focus()
}
async function createFile(newAttempt: boolean) {
  await ctrl.create(newAttempt)
  if (open.value && job.value) await focusJob()
}
function visibility(){ctrl.setVisible(!document.hidden&&open.value)}
watch(open, value => {
  if (value) {
    if (props.autoOpen) emit('opened')
    ctrl.reset()
    visibility()
    void ctrl.open()
  } else {
    // Cancel work immediately and keep the last rendered state for the exit.
    ctrl.suspend()
    saver.clear()
  }
})
watch(()=>[auth.user?.id,auth.tenant?.school_id,props.revisionId,props.version],()=>{open.value=false;ctrl.reset();saver.clear()},{flush:'sync'})
onMounted(()=>{document.addEventListener('visibilitychange',visibility);if(props.autoOpen)open.value=true})
watch(()=>props.autoOpen,value=>{if(value)open.value=true})
onBeforeUnmount(()=>{document.removeEventListener('visibilitychange',visibility);ctrl.reset();saver.clear()})
</script>
<template>
  <div class="export-entry">
    <UiButton variant="secondary" @click="open = true"><img src="/icons/fe008/download.svg" width="17" height="17" alt="">Скачать материалы</UiButton>
    <UiModal v-model="open" class="export-modal" title="Экспорт сценария">
      <div class="export-workspace">
        <p class="export-version">Версия {{ version }}</p>
        <UiAlert v-if="error" tone="error">{{ teacherText(error.message) }}</UiAlert>
        <div v-if="!snapshot && pending" role="status">
          <span class="sr-only">Загружаем форматы и файлы</span>
          <p aria-hidden="true" class="export-format-caption">Формат файла</p>
          <div class="export-formats" aria-hidden="true">
            <div v-for="slot in 4" :key="slot" class="export-format export-format-placeholder">
              <span class="ui-skeleton__heading" />
              <span class="ui-skeleton__line" />
            </div>
          </div>
        </div>
        <template v-else-if="snapshot">
          <ExportFormatPicker :model-value="format" :disabled="!!pending" @update:model-value="ctrl.select" />
          <div v-if="gate || disabled" class="export-block">
            <UiAlert tone="warning">{{ disabled ? 'Сначала сохраните изменения.' : gate }}</UiAlert>
            <NuxtLink v-if="needsReview && !disabled" :to="{ path: `/scenarios/${scenarioId}`, query: { review: '1' } }" @click="open = false">К проверке и подтверждению</NuxtLink>
          </div>
          <UiAlert v-if="receipt?.phase === 'uncertain'" tone="warning">Файл мог уже создаться. Проверьте его готовность.</UiAlert>
          <div v-if="job" ref="jobPanel" class="motion-reveal" tabindex="-1">
            <ExportJobState :job="job" :entry="activeEntry" :busy="!!pending || disabled" :pause="pause" @download="ctrl.download" @refresh="ctrl.resume" />
          </div>
          <p v-if="downloaded" class="export-downloaded motion-reveal" role="status">Скачивание началось.</p>
          <button v-if="!showingAccepted && newAllowed && !createBlocked" type="button" class="text-button" :disabled="!!pending" @click="createFile(true)">Сформировать заново</button>
          <ExportHistory :entries="previousFiles" :busy="!!pending || disabled" @refresh="ctrl.refresh" @show="showHistoryJob" @download="ctrl.download" />
        </template>
      </div>
      <div class="export-actions export-create">
        <UiButton v-if="!snapshot && pending" disabled>Сформировать файл</UiButton>
        <UiButton v-else-if="!snapshot" variant="secondary" @click="ctrl.open">Повторить загрузку</UiButton>
        <UiButton v-else-if="!showingAccepted" :loading="pending === 'create'" :disabled="!!pending || (!accepted && createBlocked)" @click="createFile(false)">
          {{ accepted ? 'Показать статус' : receipt?.phase === 'uncertain' ? 'Проверить готовность' : 'Сформировать файл' }}
        </UiButton>
        <UiButton v-else-if="newAllowed && !createBlocked" variant="secondary" :disabled="!!pending" @click="createFile(true)">Сформировать заново</UiButton>
      </div>
    </UiModal>
  </div>
</template>
