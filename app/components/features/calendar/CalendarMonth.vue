<script setup lang="ts">
import { vMotion } from '~/utils/motion'
import { computed } from 'vue'
import { formatDate, monthDays, calendarEventDates, type CalendarDates } from '~/utils/calendar'

type MonthEvent = { id: string; title: string; event_type: string } & CalendarDates
const props = defineProps<{ month: string; events?: MonthEvent[]; selectedId?: string }>()
const emit = defineEmits<{ select: [id: string] }>()
const days = computed(() => monthDays(props.month))
const byDay = computed(() => {
  const result: Record<string, MonthEvent[]> = {}
  for (const event of props.events ?? []) {
    for (const day of calendarEventDates(event, days.value[0]!.iso, days.value.at(-1)!.iso)) {
      (result[day] ??= []).push(event)
    }
  }
  return result
})
</script>

<template>
  <section class="month-grid" aria-label="События в календаре">
    <div class="month-weekdays"><span v-for="day in ['Пн', 'Вт', 'Ср', 'Чт', 'Пт', 'Сб', 'Вс']" :key="day">{{ day }}</span></div>
    <div v-motion="month" class="month-cells">
      <div v-for="day in days" :key="day.iso" class="month-cell" :data-date="day.iso" :class="{ 'other-month': !day.inMonth, weekend: day.weekend }">
        <span>{{ day.day }}</span>
        <div v-if="byDay[day.iso]?.length" class="calendar-day-events">
          <button
            v-for="event in byDay[day.iso]"
            :key="event.id"
            type="button"
            class="calendar-day-event"
            :class="`calendar-day-event--${event.event_type}`"
            :title="event.title"
            :aria-label="`${event.title}, ${formatDate(day.iso)}`"
            :aria-pressed="selectedId === event.id"
            @click="emit('select', event.id)"
          >{{ event.title }}</button>
        </div>
      </div>
    </div>
    <p class="month-caption">На сетке — события текущей страницы. Нажмите на название события, чтобы посмотреть его описание.</p>
  </section>
</template>
