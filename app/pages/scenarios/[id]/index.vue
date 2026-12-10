<script setup lang="ts">
import { teacherText } from '~/utils/teacher-language'
definePageMeta({ access: { tenant: true } })
useHead({ title: 'Просмотр сценария · Школьные события' })
const api = useGenerationApi(), route = useRoute(), auth = useAuthStore()
// Scope resource reads to identity; section navigation stays inside the result.
const resourceKey = computed(() => JSON.stringify([route.params.id, route.query.run, auth.user?.id]))
const { data, error, pending, refresh } = useSchoolResource(signal => api.scenario(String(route.params.id), auth.tenant!.school_id, signal, typeof route.query.run === 'string' ? route.query.run : undefined), () => resourceKey.value)
const sourceId = ref<string | null>(null), inspectorOpen = ref(false)
function inspect(id: string) { sourceId.value = id; inspectorOpen.value = true }
watch(() => [route.params.id, auth.user?.id, auth.tenant?.school_id], () => { sourceId.value = null; inspectorOpen.value = false })
</script>
<template>
  <div class="generation-page scenario-reader">
    <UiCard v-if="pending" class="scenario-loading"><UiState kind="loading" title="Загружаем сценарий" /></UiCard>
    <UiCard v-else-if="error">
      <NuxtLink to="/events">← Мои мероприятия</NuxtLink>
      <UiState kind="error" title="Сценарий недоступен" :description="teacherText(error.message)"><UiButton @click="refresh">Повторить чтение</UiButton></UiState>
    </UiCard>
    <ScenarioResult v-else-if="data" :scenario="data" :school-name="auth.tenant?.school_name" :show-diagnostics="auth.systemRole === 'system_admin'" @inspect="inspect">
      <template #navigation><NuxtLink to="/events" class="scenario-back">← Мои мероприятия</NuxtLink></template>
      <template #actions>
        <div class="scenario-main-actions">
          <NuxtLink v-if="['teacher', 'school_admin'].includes(auth.tenant?.role ?? '')" :to="`/scenarios/${data.id}/edit`" class="ui-button ui-button--primary">Редактировать</NuxtLink>
          <ExportPanel v-if="data.revision" :key="`${auth.user?.id}:${auth.tenant?.school_id}:${data.revision.id}`" :auto-open="route.query.export === '1'" :scenario-id="data.id" :revision-id="data.revision.id" :version="data.revision.version_number" />
        </div>
        <details class="scenario-more">
          <summary>Другие действия</summary>
          <div class="scenario-more-links">
            <NuxtLink :to="{ path: '/constructor', query: { request: data.scenario_request_id } }">Условия мероприятия</NuxtLink>
            <NuxtLink v-if="data.revision" :to="{ path: '/comparisons', query: { request: data.scenario_request_id } }">Сравнить подходы</NuxtLink>
            <button type="button" class="text-button" @click="refresh">Обновить сценарий</button>
          </div>
        </details>
      </template>
    </ScenarioResult>
    <SourceInspector v-model="inspectorOpen" :source-id="sourceId" />
  </div>
</template>
