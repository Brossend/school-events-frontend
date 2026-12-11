<script setup lang="ts">
import { vStableLoading } from '~/utils/motion'
import { academicYear, calendarQuery, calendarEventDates, calendarDateLabel, formatDate, monthBounds, monthLabel, shiftMonth, eventCount, type CalendarState } from '~/utils/calendar'
definePageMeta({ access: { catalog: true } })
useHead({ title: 'Календарь событий · Школьные события' })
const api = useApi(), auth = useAuthStore()
const { filters, update } = useCalendarFilters()
const search = ref(filters.value.q)
const advancedOpen = ref(false)
const advancedFields = () => ({ from: filters.value.from, to: filters.value.to, region_code: filters.value.region_code, per_page: String(filters.value.per_page) })
const draft = reactive(advancedFields())
watch(() => filters.value.q, value => { search.value = value })
const invalidDraft = computed(() => draft.from > draft.to)
const period = computed(() => {
  const shortDate = (date: string) => formatDate(date, { day: 'numeric', month: 'short' })
  return `${shortDate(filters.value.from)} – ${shortDate(filters.value.to)}`
})
const validation = computed(() => filters.value.from > filters.value.to ? 'Дата начала не может быть позже даты окончания.' : '')
const queryKey = computed(() => JSON.stringify(calendarQuery(filters.value)))
const { data, pending, error, refresh } = useProvenanceResource(signal => api.request('get', '/calendar-events', { query: calendarQuery(filters.value), signal, reportError: false }), () => queryKey.value, () => !validation.value, { retainWhileLoading: true, snapshotList: 'calendar' })
const selectedId = ref('')
const resultFilters = shallowRef(filters.value)
watch(data, value => {
  if (!value) {
    selectedId.value = ''
    return
  }
  resultFilters.value = filters.value
  if (!value.data.some(event => event.id === selectedId.value)) selectedId.value = ''
})
const selected = computed(() => data.value?.data.find(e => e.id === selectedId.value) ?? data.value?.data[0] ?? null)
watch(data, value => {
  if (value && value.meta.total > 0 && value.meta.current_page > value.meta.last_page) void update({ page: value.meta.last_page }, false)
})
const pageSizes = computed(() => [...new Set([12, 24, 48, 100, filters.value.per_page])].sort((a, b) => a - b).map(value => ({ value: String(value), label: String(value) })))
function openFilters() { Object.assign(draft, advancedFields()); advancedOpen.value = true }
function apply() {
  if (invalidDraft.value) return
  advancedOpen.value = false
  void update({ ...draft, month: draft.from.slice(0, 7), region_code: draft.region_code.trim(), per_page: Number(draft.per_page) })
}
function changeMonth(delta: number) { const month = shiftMonth(filters.value.month, delta); void update({ month, ...monthBounds(month) }) }
function type(value: CalendarState['type']) { void update({ type: value }) }
function reset() { search.value = ''; void update({ q: '', type: '', region_code: '', page: 1, ...monthBounds(filters.value.month) }) }
</script>
<template>
  <div class="calendar-flow">
    <header class="calendar-heading">
      <div><p class="muted">{{ academicYear() }}</p><h1>Календарь событий</h1></div>
      <NuxtLink v-if="auth.tenant" class="ui-button ui-button--secondary" to="/constructor">Своё событие</NuxtLink>
    </header>
    <div class="calendar-toolbar"><div class="month-navigation"><button class="icon-button" aria-label="Предыдущий месяц" @click="changeMonth(-1)"><img src="/icons/chevron-left.svg" width="18" height="18" alt=""></button><h2>{{ monthLabel(filters.month) }}</h2><button class="icon-button" aria-label="Следующий месяц" @click="changeMonth(1)"><img src="/icons/chevron-right.svg" width="18" height="18" alt=""></button></div><div class="view-switch" role="group" aria-label="Представление календаря"><button :aria-pressed="filters.view === 'month'" @click="update({ view: 'month' }, false)">Месяц</button><button :aria-pressed="filters.view === 'list'" @click="update({ view: 'list' }, false)">Список</button></div></div>
    <div class="calendar-filter-form">
      <form class="calendar-search" @submit.prevent="update({ q: search.trim() })">
        <UiField v-model="search" label="Поиск событий" type="search" placeholder="Название или тема события" maxlength="100" /><UiButton type="submit" variant="secondary">Найти</UiButton>
      </form>
      <div class="calendar-options">
        <CalendarTypes :selected="filters.type" @change="type" />
        <UiButton variant="secondary" aria-haspopup="dialog" :aria-expanded="advancedOpen" @click="openFilters">Регион и период</UiButton>
      </div>
      <UiModal v-model="advancedOpen" title="Регион и период" class="calendar-filter-modal">
        <form class="calendar-fields" @submit.prevent="apply">
          <UiField v-model="draft.region_code" label="Код региона" placeholder="Например, 66" maxlength="10" />
          <CalendarDateField v-model="draft.from" label="С даты" />
          <CalendarDateField v-model="draft.to" label="По дату" :min="draft.from" />
          <UiSelect v-model="draft.per_page" label="Событий на странице" :options="pageSizes" />
          <UiAlert v-if="invalidDraft" tone="error">Дата начала должна быть раньше даты окончания или совпадать с ней.</UiAlert>
          <div class="actions"><UiButton variant="secondary" @click="advancedOpen = false">Отмена</UiButton><UiButton type="submit" :disabled="invalidDraft">Применить фильтры</UiButton></div>
        </form>
      </UiModal>
      <div class="filter-summary">
        <span>{{ filters.region_code ? `Регион ${filters.region_code}` : 'Все регионы' }} · {{ period }}</span>
        <button type="button" class="text-button" @click="reset">Сбросить фильтры</button>
      </div>
    </div>
    <UiAlert v-if="validation" tone="error">{{ validation }}</UiAlert>
    <div v-if="filters.view === 'month'" class="calendar-composition">
      <CalendarMonth :month="filters.month" :events="validation || error ? [] : data?.data" :selected-id="selected?.id" @select="selectedId = $event" />
      <CalendarPreview :event="validation || error || resultFilters.month !== filters.month ? null : selected" :date-label="selected ? calendarDateLabel(selected, resultFilters.from, resultFilters.to) : undefined" :loading="pending && !data" />
    </div>
    <section v-stable-loading="pending" aria-labelledby="results-heading" class="calendar-results ui-refresh-region"><UiRefreshStatus v-if="pending && data" /><div class="section-heading"><h2 id="results-heading">События выбранного периода</h2><span v-if="data" class="muted">{{ eventCount(data.meta.total) }}</span></div>
      <UiState v-if="pending && !data" class="calendar-event-loading" kind="loading" layout="cards" title="Загружаем события" />
      <UiCard v-else-if="error"><UiState kind="error" title="Не удалось загрузить календарь" :description="error.message"><UiButton @click="refresh">Повторить</UiButton></UiState></UiCard>
      <template v-else-if="data && !validation"><div v-if="data.data.length" class="calendar-event-list" :aria-busy="pending || undefined"><EventCard v-for="event in data.data" :key="event.id" :event="event" :date="calendarEventDates(event, resultFilters.from, resultFilters.to)[0]" :date-label="calendarDateLabel(event, resultFilters.from, resultFilters.to)" :selectable="filters.view === 'month'" :selected="selected?.id === event.id" @select="selectedId = $event" /></div><UiCard v-else class="calendar-empty"><UiState kind="empty" :title="filters.type === 'regional' ? 'Региональные события не найдены' : 'События не найдены'" /></UiCard><UiPagination :meta="data.meta" :disabled="pending" @change="update({ page: $event }, false)" /></template>
    </section>
  </div>
</template>
