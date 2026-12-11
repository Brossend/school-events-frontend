<script setup lang="ts">
import type { ComparisonType, VariantKey } from '~/types/comparisons'
import { comparisonStatus, comparisonText, comparisonTypes, comparisonsTestBackend } from '~/utils/comparisons'
import { createComparisonsController } from '~/utils/comparisons-controller'
import type { RegistryEntry } from '~/types/registry'
import { createLatestResource } from '~/utils/latest-resource'
import { registryDefaults } from '~/utils/registry'
import { displayDate } from '~/utils/provenance'

definePageMeta({ access: { tenant: true } })
useHead({ title: 'Сравнение сценариев · Школьные события' })
const api = useComparisonsApi(), route = useRoute(), config = useRuntimeConfig()
const testBackend = comparisonsTestBackend(config.public.apiOrigin)
const c = createComparisonsController({ request: (...args) => api.forContext().request(...args), list: (...args) => api.forContext().list(...args), show: (...args) => api.forContext().show(...args), variants: (...args) => api.forContext().variants(...args), create: (...args) => api.forContext().create(...args), select: (...args) => api.forContext().select(...args) }, api.context)
const { history, comparison, variantData, request, pending, error, confirmation, uncertain } = c
const requestId = ref(''), type = ref<ComparisonType>('universal_vs_personalized'), selected = ref<VariantKey | null>(null)
const activeVariant = ref<VariantKey>('A')
const choosing = ref(false)
const variantOptions = computed(() => variantData.value?.variants ?? comparison.value?.variants ?? [])
watch(variantOptions, options => {
  if (options.length && !options.some(variant => variant.variant_key === activeVariant.value)) activeVariant.value = options[0]!.variant_key
})
const canMutate = computed(() => ['teacher', 'school_admin'].includes(api.context().role))
const typeOptions = Object.entries(comparisonTypes).map(([value, label]) => ({ value, label }))
const differences = computed(() => comparison.value ? Object.entries(comparison.value.differences_summary).filter(([, value]) => value && typeof value === 'object' && !Array.isArray(value) && 'variant_a' in value && 'variant_b' in value) : [])
const differenceLabels: Record<string, string> = { pedagogical_approach: 'Педагогический подход', resource_adaptation: 'Ресурсы и оснащение', roles_differentiation: 'Роли участников', age_customization: 'Возрастная адаптация', regional_component: 'Региональный компонент' }
const screen = ref<'list' | 'create' | 'detail'>('list')
const activeId = ref('')
const selectionToCheck = ref('')
const contextKey = () => JSON.stringify(api.context())
const registry = useRegistryApi()
const search = ref('')
const scenarioQuery = ref(registryDefaults())
const scenarios = createLatestResource(signal => registry.list(scenarioQuery.value, signal), contextKey, { retainWhileLoading: true })
const { data: scenarioPage, pending: scenariosLoading, error: scenariosError } = scenarios
const readyScenarios = computed(() => scenarioPage.value?.data.filter(entry => entry.current_revision_id) ?? [])
const sourceTitle = ref('')
const sourceError = ref('')
const sourceLoading = ref(false)
let sourceAbort: AbortController | undefined

function searchScenarios(page = 1) {
  scenarioQuery.value = { ...registryDefaults(), q: search.value, page }
  void scenarios.refresh()
}

async function pickScenario(entry: RegistryEntry) {
  if (pending.value || sourceLoading.value) return
  const controller = new AbortController()
  sourceAbort = controller
  sourceLoading.value = true
  sourceError.value = ''
  try {
    const source = await registry.detail(entry.id, controller.signal)
    if (controller.signal.aborted) return
    if (!source.scenario_request_id || source.is_archived) throw new Error('Не удалось найти условия для этого сценария.')
    await c.loadRequest(source.scenario_request_id)
    if (!controller.signal.aborted && request.value) sourceTitle.value = entry.title
  } catch (cause) {
    if (!controller.signal.aborted) sourceError.value = cause instanceof Error ? cause.message : 'Сценарий недоступен.'
  } finally {
    if (sourceAbort === controller) sourceLoading.value = false
  }
}

function cancelSource() {
  sourceAbort?.abort()
  sourceAbort = undefined
  sourceLoading.value = false
  sourceError.value = ''
  scenarios.reset()
}

function start() {
  error.value = null
  screen.value = 'create'
  request.value = null
  sourceTitle.value = ''
  search.value = ''
  searchScenarios()
}

function showList() {
  if (pending.value) return
  cancelSource()
  confirmation.value = null
  screen.value = 'list'
  void c.refresh()
}

function openComparison(id: string) {
  screen.value = 'detail'
  activeId.value = id
  selected.value = null
  activeVariant.value = 'A'
  choosing.value = false
  if (uncertain.value === 'selection' && selectionToCheck.value === id) return c.reconcile()
  return c.show(id)
}

async function createComparison() {
  if (!request.value || pending.value || uncertain.value) return
  const previous = comparison.value?.id
  const key = contextKey()
  await c.create(request.value.id, type.value)
  if (key !== contextKey() || screen.value !== 'create' || !comparison.value || comparison.value.id === previous) return
  activeId.value = comparison.value.id
  selected.value = null
  activeVariant.value = 'A'
  screen.value = 'detail'
}

watch([contextKey, () => route.query.request], async ([, id], _, onCleanup) => {
  let current = true
  onCleanup(() => { current = false })
  cancelSource()
  c.reset()
  activeId.value = ''
  selectionToCheck.value = ''
  selected.value = null
  activeVariant.value = 'A'
  choosing.value = false
  sourceTitle.value = ''
  search.value = ''
  requestId.value = typeof id === 'string' ? id : ''
  screen.value = requestId.value && canMutate.value ? 'create' : 'list'
  if (screen.value === 'list') {
    await c.refresh()
  } else {
    await c.loadRequest(requestId.value)
    if (current && !request.value) searchScenarios()
  }
}, { immediate: true, flush: 'sync' })
let pollTimer: ReturnType<typeof setInterval> | undefined
onMounted(() => { pollTimer = setInterval(() => { if (screen.value === 'detail' && comparison.value?.status === 'pending' && !pending.value && !error.value) void c.reconcile() }, 3000) })
onBeforeUnmount(() => { if (pollTimer) clearInterval(pollTimer); cancelSource(); c.reset() })
async function confirmSelection() {
  selectionToCheck.value = comparison.value?.id ?? ''
  choosing.value = false
  await c.confirm()
}
function choose(key: VariantKey) {
  selected.value = key
  choosing.value = true
}
</script>
<template>
  <div class="comparisons-page fe010 fe010-page">
    <ResearchNavigation />
    <header class="research-heading">
      <div class="fe010-heading">
        <h1>{{ screen === 'create' ? 'Новое сравнение' : screen === 'detail' && comparison ? comparisonTypes[comparison.comparison_type] : 'Сравнение сценариев' }}</h1>
        <p v-if="screen === 'list'">Сравните два варианта одного мероприятия.</p>
      </div>
      <UiButton v-if="screen === 'list' && canMutate" :disabled="!!pending || uncertain === 'selection'" @click="start">Новое сравнение</UiButton>
      <div v-if="screen !== 'list'" class="comparison-actions">
        <UiButton v-if="screen === 'detail' && comparison" variant="secondary" :disabled="!!pending" @click="c.reconcile">Обновить сравнение</UiButton>
        <UiButton variant="secondary" :disabled="!!pending" @click="showList">К списку сравнений</UiButton>
      </div>
    </header>

    <UiAlert v-if="testBackend" tone="warning">Тестовый контур. Новые сравнения помечаются как синтетические.</UiAlert>
    <UiAlert v-if="error" tone="error">
      {{ error.message }}
      <UiButton v-if="screen === 'detail' && activeId && !comparison" variant="secondary" :disabled="!!pending" @click="uncertain === 'selection' ? c.reconcile() : openComparison(activeId)">Обновить сравнение</UiButton>
      <UiButton v-if="screen === 'list'" variant="secondary" :disabled="!!pending" @click="c.refresh">Обновить список</UiButton>
    </UiAlert>
    <UiAlert v-if="uncertain === 'selection' && screen === 'list'" tone="warning">
      Сервер не подтвердил сохранение выбора.
      <UiButton variant="secondary" :disabled="!!pending" @click="openComparison(selectionToCheck)">Проверить выбор</UiButton>
    </UiAlert>
    <UiAlert v-if="uncertain === 'create'" tone="warning">
      Сервер не подтвердил создание. Проверьте список сравнений перед повторной попыткой.
      <div class="comparison-actions">
        <UiButton v-if="screen === 'create'" variant="secondary" :disabled="!!pending" @click="showList">Проверить список</UiButton>
        <UiButton v-else-if="history.length" variant="secondary" :disabled="!!pending" @click="c.acknowledgeNewCreate">Список проверен</UiButton>
      </div>
    </UiAlert>

    <div v-if="screen === 'list'" class="motion-stack ui-refresh-region">
      <UiRefreshStatus v-if="pending === 'history' && history.length" />
      <UiState v-if="pending === 'history' && !history.length" kind="loading" layout="list" title="Загружаем сравнения" />
      <UiState v-else-if="!history.length && !error" kind="empty" title="Сравнений пока нет" :description="canMutate ? 'Начните с выбора готового сценария.' : undefined" />
      <ul v-else-if="history.length" class="comparison-history__list" :aria-busy="pending === 'history' || undefined">
        <li v-for="item in history" :key="item.id" class="fe010-panel research-list-row">
          <div class="research-item-text">
            <h2>{{ comparisonTypes[item.comparison_type] }}</h2>
            <p class="muted">{{ displayDate(item.created_at) }}<span v-if="item.selected_variant"> · Выбран вариант {{ item.selected_variant }}</span></p>
          </div>
          <UiBadge>{{ comparisonStatus(item.status) }}</UiBadge>
          <UiButton variant="secondary" :disabled="!!pending || (uncertain === 'selection' && item.id !== selectionToCheck)" @click="openComparison(item.id)">Открыть сравнение</UiButton>
        </li>
      </ul>
    </div>

    <div v-else-if="screen === 'create'" class="motion-stack">
      <section v-if="!request" class="fe010-panel fe010-form ui-refresh-region">
        <UiRefreshStatus v-if="pending === 'request'" />
        <h2>Выберите готовый сценарий</h2>
        <form class="research-search" @submit.prevent="searchScenarios()">
          <UiField v-model="search" label="Название сценария" type="search" />
          <UiButton type="submit" variant="secondary" :disabled="sourceLoading">Найти</UiButton>
        </form>
        <UiAlert v-if="sourceError" tone="error">{{ sourceError }}</UiAlert>
        <UiState v-if="scenariosLoading && !scenarioPage" kind="loading" layout="list" title="Загружаем сценарии" />
        <UiState v-else-if="scenariosError" kind="error" title="Список сценариев недоступен" :description="scenariosError.message" />
        <div v-else-if="scenarioPage" class="motion-stack ui-refresh-region">
          <UiRefreshStatus v-if="scenariosLoading" />
          <ul class="comparison-history__list" :aria-busy="scenariosLoading || undefined">
            <li v-for="entry in readyScenarios" :key="entry.id" class="research-list-row research-scenario-row">
              <strong>{{ entry.title }}</strong>
              <UiButton variant="secondary" :disabled="sourceLoading || !!pending" @click="pickScenario(entry)">Выбрать</UiButton>
            </li>
          </ul>
          <p v-if="!readyScenarios.length">На этой странице нет готовых сценариев.</p>
          <div v-if="scenarioPage.meta.last_page > 1" class="comparison-actions">
            <UiButton variant="secondary" :disabled="scenarioPage.meta.current_page <= 1 || sourceLoading" @click="searchScenarios(scenarioPage.meta.current_page - 1)">Назад</UiButton>
            <span>Страница {{ scenarioPage.meta.current_page }} из {{ scenarioPage.meta.last_page }}</span>
            <UiButton variant="secondary" :disabled="scenarioPage.meta.current_page >= scenarioPage.meta.last_page || sourceLoading" @click="searchScenarios(scenarioPage.meta.current_page + 1)">Далее</UiButton>
          </div>
        </div>
        <details v-if="api.context().role === 'school_admin'" class="research-disclosure">
          <summary>Загрузить условия по коду запроса</summary>
          <form class="research-search" @submit.prevent="c.loadRequest(requestId.trim())">
            <UiField v-model="requestId" label="Код запроса сценария" autocomplete="off" required />
            <UiButton type="submit" variant="secondary" :disabled="sourceLoading || !!pending">Загрузить условия</UiButton>
          </form>
        </details>
      </section>
      <section v-else class="fe010-panel fe010-form motion-reveal">
        <h2>{{ sourceTitle || 'Условия мероприятия' }}</h2>
        <details class="research-disclosure">
          <summary>Посмотреть условия</summary>
          <ScenarioRequestDetails :request="request" />
        </details>
        <UiSelect v-model="type" label="Что сравнить" :options="typeOptions" :disabled="!!pending" />
        <p class="muted">{{ type === 'cultural_context' ? 'Сценарий без культурного контекста и вариант с локальным культурным материалом.' : 'Универсальный сценарий и вариант, адаптированный под условия класса.' }}</p>
        <div class="comparison-actions">
          <UiButton :loading="pending === 'create'" :disabled="!!pending || !!uncertain || !canMutate" @click="createComparison">Создать сравнение</UiButton>
          <UiButton variant="secondary" :disabled="!!pending" @click="request = null; sourceTitle = ''; searchScenarios()">Выбрать другой сценарий</UiButton>
        </div>
      </section>
    </div>

    <div v-else class="motion-stack">
      <UiState v-if="pending === 'comparison' && !comparison" kind="loading" layout="detail" title="Загружаем сравнение" />
      <template v-if="comparison">
        <div class="comparison-actions">
          <UiBadge>{{ comparisonStatus(comparison.status) }}</UiBadge>
          <UiBadge v-if="comparison.is_synthetic">Синтетические данные</UiBadge>
        </div>
        <UiState v-if="comparison.status === 'pending'" kind="loading" title="Готовим два варианта" description="Статус обновится автоматически." />
        <UiState v-else-if="comparison.status === 'failed'" kind="error" title="Сравнение не создано" description="Можно вернуться к списку и запустить новое сравнение." />
        <template v-else>
          <section v-if="differences.length" class="comparison-differences ui-card">
            <h2>Чем отличаются варианты</h2>
            <UiAlert v-if="comparison.comparison_type === 'cultural_context' && !comparison.is_cultural_available" tone="warning">
              Описание варианта B сохранено для просмотра. Выбор недоступен, пока источники не подтверждены.
            </UiAlert>
            <dl>
              <template v-for="[key, value] in differences" :key="key">
                <dt>{{ differenceLabels[key] ?? key }}</dt>
                <dd v-if="value && typeof value === 'object' && !Array.isArray(value)">
                  <p><strong>A</strong> {{ comparisonText(value.variant_a) }}</p>
                  <p><strong>B</strong> {{ comparisonText(value.variant_b) }}</p>
                </dd>
              </template>
            </dl>
          </section>
          <ScenarioQualityNotice :review="comparison.quality_review?.B" />
          <div v-if="variantOptions.length > 1" class="view-switch comparison-variant-switch" role="group" aria-label="Какой вариант показать">
            <button v-for="variant in variantOptions" :key="variant.variant_key" type="button" :aria-pressed="activeVariant === variant.variant_key" @click="activeVariant = variant.variant_key">Вариант {{ variant.variant_key }}</button>
          </div>
          <div class="comparison-grid" :data-active-variant="activeVariant">
            <ComparisonVariantCard
              v-for="variant in variantOptions"
              :key="`${comparison.id}:${variant.variant_key}`"
              :data-variant="variant.variant_key" :variant="variant" :type="comparison.comparison_type"
              :selected="(comparison.selected_variant ?? (choosing ? selected : null)) === variant.variant_key"
              :selectable="canMutate && !comparison.selected_variant && !uncertain && (variant.variant_key === 'A' || comparison.is_cultural_available)"
              :pending="!!pending"
              @choose="choose(variant.variant_key)"
            />
          </div>
          <ComparisonSelection
            v-if="comparison.selected_variant || canMutate"
            :key="comparison.id"
            v-model:open="choosing" :selected="selected" :comparison="comparison" :pending="!!pending"
            :confirmation="confirmation" :uncertain="uncertain === 'selection'"
            @prepare="c.prepare" @confirm="confirmSelection" @cancel="confirmation = null" @reconcile="c.reconcile"
          />
        </template>
      </template>
    </div>
  </div>
</template>
