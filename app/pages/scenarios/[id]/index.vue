<script setup lang="ts">
import { teacherText } from '~/utils/teacher-language'
import type { EditorDocument } from '~/types/editor'
definePageMeta({ access: { tenant: true } })
useHead({ title: 'Просмотр сценария · Школьные события' })
const api = useGenerationApi(), route = useRoute(), router = useRouter(), auth = useAuthStore()
// Scope resource reads to identity; section navigation stays inside the result.
const selectedVersion = computed(() => {
  const number = Number(route.query.version)
  return Number.isSafeInteger(number) && number > 0 ? number : undefined
})
function selectVersion(version?: number, download = false) {
  const query = { ...route.query }
  delete query.review
  delete query.export
  delete query.version
  if (version && version !== data.value?.currentVersion) query.version = String(version)
  if (download) query.export = '1'
  void router.replace({ query })
}
function showCurrent() {
  if (selectedVersion.value) selectVersion()
  else void refresh()
}
const resourceKey = computed(() => JSON.stringify([route.params.id, selectedVersion.value, route.query.run, auth.user?.id]))
const { data, error, pending, refresh } = useSchoolResource(signal => api.scenario(String(route.params.id), auth.tenant!.school_id, signal, typeof route.query.run === 'string' ? route.query.run : undefined, selectedVersion.value), () => resourceKey.value)
const sourceId = ref<string | null>(null), inspectorOpen = ref(false)
const reviewPanel = ref<{ reload: () => Promise<void> }>()
const reviewed = shallowRef<EditorDocument | null>(null)
const shown = computed(() => reviewed.value?.revision?.id === data.value?.revision?.id ? reviewed.value?.scenario ?? data.value : data.value)
const manageable = computed(() => !!shown.value && shown.value.lock != null && !shown.value.archived &&
  (auth.tenant?.role === 'school_admin' || (auth.tenant?.role === 'teacher' && shown.value.authorId === auth.user?.id)))
watch(data, () => { reviewed.value = null })
function clearExportQuery() {
  const query = { ...route.query }
  delete query.export
  void router.replace({ query })
}
function clearReviewQuery() {
  const query = { ...route.query }
  delete query.review
  void router.replace({ query })
}
function inspect(id: string) { sourceId.value = id; inspectorOpen.value = true }
watch(() => [route.params.id, auth.user?.id, auth.tenant?.school_id], () => { sourceId.value = null; inspectorOpen.value = false })
</script>
<template>
  <div class="generation-page scenario-reader">
    <UiCard v-if="pending" class="scenario-loading"><UiState kind="loading" layout="detail" title="Загружаем сценарий" /></UiCard>
    <UiCard v-else-if="error">
      <NuxtLink to="/events">← Мои сценарии</NuxtLink>
      <UiState kind="error" title="Сценарий недоступен" :description="teacherText(error.message)"><UiButton @click="refresh">Загрузить ещё раз</UiButton><UiButton v-if="selectedVersion" variant="secondary" @click="selectVersion()">К текущей версии</UiButton></UiState>
    </UiCard>
    <ScenarioResult v-else-if="data && shown" :scenario="shown" :school-name="auth.tenant?.school_name" :show-diagnostics="auth.systemRole === 'system_admin'" :manage="manageable" @inspect="inspect" @version="selectVersion" @managed="showCurrent" @download="selectVersion($event, true)">
      <template #navigation><NuxtLink to="/events" class="scenario-back">← Мои сценарии</NuxtLink></template>
      <template #actions>
        <div class="scenario-main-actions">
          <NuxtLink v-if="manageable && data.revision" :to="`/scenarios/${data.id}/edit?version=${data.revision.version_number}`" class="ui-button ui-button--primary">Редактировать</NuxtLink>
          <ExportPanel v-if="data.revision" :key="`${auth.user?.id}:${auth.tenant?.school_id}:${data.revision.id}`" :historical="!data.revision.is_current" :auto-open="route.query.export === '1'" :scenario-id="data.id" :revision-id="data.revision.id" :version="data.revision.version_number" @opened="clearExportQuery" />
          <ScenarioReviewActions v-if="data.revision?.is_current && ['teacher', 'school_admin'].includes(auth.tenant?.role ?? '')" :id="data.id" ref="reviewPanel" :key="`review:${auth.user?.id}:${auth.tenant?.school_id}:${data.revision.id}`" :revision-id="data.revision.id" :auto-open="route.query.review === '1'" @updated="reviewed = $event" @auto-opened="clearReviewQuery" @stale="refresh" />
        </div>
        <details class="scenario-more">
          <summary>Другие действия</summary>
          <div class="scenario-more-links">
            <NuxtLink :to="{ path: '/constructor', query: { request: data.scenario_request_id } }">Условия мероприятия</NuxtLink>
            <NuxtLink v-if="data.revision" :to="{ path: '/comparisons', query: { request: data.scenario_request_id } }">Сравнить варианты сценария</NuxtLink>
            <button type="button" class="text-button" @click="refresh">Обновить сценарий</button>
          </div>
        </details>
      </template>
      <template v-if="data.revision?.is_current && reviewed && !reviewed.archived && reviewed.revision.id === data.revision?.id && (reviewed.authorId === auth.user?.id || auth.tenant?.role === 'school_admin')" #after-actions>
        <ScenarioAiActions :key="reviewed.revision.id" :doc="reviewed" @changed="showCurrent" @checked="reviewPanel?.reload()" />
      </template>
      <template v-if="shown.revision && !shown.archived" #music>
        <MusicWorkspace :key="[auth.user?.id, auth.tenant?.school_id, shown.revision.id].join(':')" :revision-id="shown.revision.id" />
      </template>
    </ScenarioResult>
    <SourceInspector v-model="inspectorOpen" :source-id="sourceId" />
  </div>
</template>
