<script setup lang="ts">
import { vMotion } from '~/utils/motion'
import { formatDate, monthDays, monthLabel, shiftMonth, today } from '~/utils/calendar'

const props = defineProps<{ label: string; min?: string }>()
const date = defineModel<string>({ required: true })
const id = useId()
const open = ref(false)
const month = ref('')
const days = computed(() => month.value ? monthDays(month.value) : [])

function showCalendar() {
  const current = props.min && date.value < props.min ? props.min : date.value
  month.value = (current || today()).slice(0, 7)
  open.value = true
}

function selectDay(day: string) {
  date.value = day
  open.value = false
}
</script>

<template>
  <div class="ui-field">
    <label :for="id">{{ label }}</label>
    <button :id="id" class="calendar-date-trigger" type="button" aria-haspopup="dialog" :aria-label="`${label}: ${formatDate(date)}`" @click="showCalendar">
      {{ formatDate(date) }}
      <img src="/icons/calendar.svg" width="18" height="18" alt="">
    </button>
    <Teleport to="body">
      <UiModal v-model="open" :title="label" class="calendar-date-picker">
        <div v-if="month" class="month-navigation">
          <button type="button" class="icon-button" aria-label="Предыдущий месяц" @click="month = shiftMonth(month, -1)"><img src="/icons/chevron-left.svg" width="18" height="18" alt=""></button>
          <strong aria-live="polite">{{ monthLabel(month) }}</strong>
          <button type="button" class="icon-button" aria-label="Следующий месяц" @click="month = shiftMonth(month, 1)"><img src="/icons/chevron-right.svg" width="18" height="18" alt=""></button>
        </div>
        <div v-if="month" v-motion="month">
          <div class="month-weekdays" aria-hidden="true"><span v-for="day in ['Пн', 'Вт', 'Ср', 'Чт', 'Пт', 'Сб', 'Вс']" :key="day">{{ day }}</span></div>
          <div class="calendar-date-days">
            <button
              v-for="day in days"
              :key="day.iso"
              type="button"
              :class="{ 'other-month': !day.inMonth }"
              :aria-label="formatDate(day.iso)"
              :aria-pressed="date === day.iso"
              :disabled="!!min && day.iso < min"
              @click="selectDay(day.iso)"
            >{{ day.day }}</button>
          </div>
        </div>
      </UiModal>
    </Teleport>
  </div>
</template>
