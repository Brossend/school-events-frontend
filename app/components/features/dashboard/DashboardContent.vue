<script setup lang="ts">
import type { Dashboard } from '~/types/events'
import { academicYear, annualDate, formatDate, scenarioPath } from '~/utils/calendar'
defineProps<{ dashboard: Dashboard | null; name: string; pending?: boolean; error?: Error | null }>()
defineEmits<{ refresh: [] }>()
const statuses = { draft: 'Черновик', completed: 'Проверен педагогом', archived: 'В архиве' }
</script>
<template>
  <div class="dashboard-flow">
    <div class="page-heading"><h1>{{ name.trim() ? `Здравствуйте, ${name.trim().split(/\s+/)[0]}!` : 'Главная' }}</h1><UiBadge class="academic-badge">{{ academicYear() }}</UiBadge></div>
    <section class="dashboard-hero" aria-label="Подготовка мероприятия">
      <div class="dashboard-hero__copy"><h2>Подготовьте сценарий для класса</h2><NuxtLink to="/constructor" class="ui-button hero-action"><img src="/icons/plus.svg" width="17" height="17" alt="">Создать мероприятие</NuxtLink></div>
    </section>
    <div class="dashboard-overview">
      <section class="dashboard-events">
        <div class="section-heading"><h2>Ближайшие события</h2><NuxtLink to="/calendar">Календарь →</NuxtLink></div>
        <div class="ui-refresh-region">
          <UiRefreshStatus v-if="pending && dashboard" />
          <UiState v-if="pending && !dashboard" class="dashboard-event-loading" kind="loading" layout="cards" :count="2" title="Загружаем ближайшие события" />
          <UiCard v-else-if="error"><UiState kind="error" title="Не удалось загрузить данные школы" :description="error.message"><UiButton @click="$emit('refresh')">Повторить</UiButton></UiState></UiCard>
          <div v-else-if="dashboard?.upcoming_events.length" class="upcoming-grid"><EventCard v-for="event in dashboard.upcoming_events" :key="event.id" :event="event" :date="(event.next_date ?? annualDate(event.fixed_month, event.fixed_day))" /></div>
          <UiCard v-else><UiState kind="empty" title="Ближайших событий пока нет" /></UiCard>
        </div>
      </section>
      <UiCard class="recent-projects"><div class="section-heading"><h2>Продолжить работу</h2><NuxtLink to="/events">Все сценарии →</NuxtLink></div>
        <UiState v-if="pending && !dashboard" kind="loading" layout="inline" :count="2" title="Загружаем сценарии школы" />
        <p v-else-if="error" class="dashboard-school muted">Пока не удалось загрузить список.</p>
        <template v-else-if="dashboard">
          <p class="dashboard-school muted">{{ dashboard.school.name }}</p>
          <dl class="dashboard-counts" aria-label="Сводные показатели"><div><dt>Активные</dt><dd>{{ dashboard.counts.total_scenarios }}</dd></div><div><dt>Черновики</dt><dd>{{ dashboard.counts.draft_scenarios }}</dd></div><div><dt>Проверены</dt><dd>{{ dashboard.counts.completed_scenarios }}</dd></div><div><dt>В архиве</dt><dd>{{ dashboard.counts.archived_scenarios }}</dd></div><div><dt>Традиции</dt><dd>{{ dashboard.counts.traditions_count }}</dd></div></dl>
          <div v-if="dashboard.recent_scenarios.length" class="scenario-list"><article v-for="scenario in dashboard.recent_scenarios" :key="scenario.id"><h3><NuxtLink :to="scenarioPath(scenario.id)">{{ scenario.title }}</NuxtLink></h3><div class="row"><UiBadge :tone="scenario.status === 'completed' ? 'success' : 'neutral'">{{ statuses[scenario.status] }}</UiBadge><time v-if="scenario.updated_at" :datetime="scenario.updated_at">{{ formatDate(scenario.updated_at, { hour: '2-digit', minute: '2-digit' }) }}</time></div></article></div>
          <UiState v-else kind="empty" title="Вы ещё не создавали мероприятия" description="Выберите событие в календаре, чтобы начать подготовку." />
        </template>
      </UiCard>
    </div>
  </div>
</template>
