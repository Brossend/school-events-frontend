<script setup lang="ts">
import { teacherText } from '~/utils/teacher-language'
import type { EditorDocument } from '~/types/editor'
definePageMeta({ access: { tenant: true } })
useHead({ title: 'Просмотр сценария · Школьные события' })
const api = useGenerationApi(), route = useRoute(), router = useRouter(), auth = useAuthStore()
// Scope resource reads to identity; section navigation stays inside the result.
const selectedVersion = ref<number>()
watch(() => [route.params.id, auth.tenant?.school_id, auth.user?.id].join('/'), () => { selectedVersion.value = undefined }, { flush: 'sync' })
const resourceKey = computed(() => JSON.stringify([route.params.id, selectedVersion.value, route.query.run, auth.user?.id]))
const { data, error, pending, refresh } = useSchoolResource(signal => api.scenario(String(route.params.id), auth.tenant!.school_id, signal, typeof route.query.run === 'string' ? route.query.run : undefined, selectedVersion.value), () => resourceKey.value)
const sourceId = ref<string | null>(null), inspectorOpen = ref(false)
const reviewPanel = ref<{ reload: () => Promise<void> }>()
const reviewed = shallowRef<EditorDocument | null>(null)
const shown = computed(() => reviewed.value?.revision?.id === data.value?.revision?.id ? reviewed.value?.scenario ?? data.value : data.value)
watch(data, () => { reviewed.value = null })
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
      <UiState kind="error" title="Сценарий недоступен" :description="teacherText(error.message)"><UiButton @click="refresh">Загрузить ещё раз</UiButton><UiButton v-if="selectedVersion" variant="secondary" @click="selectedVersion = undefined">К текущей версии</UiButton></UiState>
    </UiCard>
    <ScenarioResult v-else-if="data && shown" :scenario="shown" :school-name="auth.tenant?.school_name" :show-diagnostics="auth.systemRole === 'system_admin'" @inspect="inspect" @version="selectedVersion = $event === data.currentVersion ? undefined : $event">
      <template #navigation><NuxtLink to="/events" class="scenario-back">← Мои сценарии</NuxtLink></template>
      <template v-if="data.revision?.is_current" #actions>
        <div class="scenario-main-actions">
          <NuxtLink v-if="['teacher', 'school_admin'].includes(auth.tenant?.role ?? '')" :to="`/scenarios/${data.id}/edit`" class="ui-button ui-button--primary">Редактировать</NuxtLink>
          <ExportPanel v-if="data.revision" :key="`${auth.user?.id}:${auth.tenant?.school_id}:${data.revision.id}`" :auto-open="route.query.export === '1'" :scenario-id="data.id" :revision-id="data.revision.id" :version="data.revision.version_number" />
          <ScenarioReviewActions v-if="data.revision && ['teacher', 'school_admin'].includes(auth.tenant?.role ?? '')" :id="data.id" ref="reviewPanel" :key="`review:${auth.user?.id}:${auth.tenant?.school_id}:${data.revision.id}`" :revision-id="data.revision.id" :auto-open="route.query.review === '1'" @updated="reviewed = $event" @auto-opened="clearReviewQuery" @stale="refresh" />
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
        <ScenarioAiActions :key="reviewed.revision.id" :doc="reviewed" @changed="refresh" @checked="reviewPanel?.reload()" />
      </template>
    </ScenarioResult>
    <SourceInspector v-model="inspectorOpen" :source-id="sourceId" />
  </div>
</template>
