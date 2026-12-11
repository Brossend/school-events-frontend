<script setup lang="ts">
import { vMotion } from '~/utils/motion'
import type { EventSummary } from '~/types/events'
import { eventPath, eventTypeLabel } from '~/utils/calendar'
defineProps<{ event: EventSummary | null; dateLabel?: string }>()
const auth = useAuthStore()
</script>
<template>
  <UiCard v-motion="event?.id" class="calendar-preview">
    <template v-if="event"><p class="muted">{{ eventTypeLabel(event.event_type) }}</p><p v-if="dateLabel" class="muted">{{ dateLabel }}</p><h2>{{ event.title }}</h2><p>{{ event.description }}</p><NuxtLink :to="eventPath(event.id)" class="text-button">Открыть событие →</NuxtLink><NuxtLink v-if="auth.tenant" :to="{ path: '/constructor', query: { school: auth.tenant?.school_id, calendar_event_id: event.id } }" class="ui-button ui-button--primary"><img src="/icons/plus-light.svg" width="17" height="17" alt="">Создать мероприятие</NuxtLink></template>
    <UiState v-else kind="empty" title="Событие не выбрано" description="Выберите событие из списка найденных результатов." />
  </UiCard>
</template>
