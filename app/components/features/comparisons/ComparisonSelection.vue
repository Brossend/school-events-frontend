<script setup lang="ts">
import { useTemplateRef } from 'vue'
import type { Comparison, ComparisonSelection, VariantKey } from '~/types/comparisons'
import { selectionBlock } from '~/utils/comparisons'
const props = defineProps<{ comparison: Comparison; selected?: VariantKey | null; pending: boolean; confirmation: ComparisonSelection | null; uncertain: boolean }>()
const emit = defineEmits<{ prepare: [body: ComparisonSelection]; confirm: []; cancel: []; reconcile: [] }>()
const open = defineModel<boolean>('open', { default: false })
const reason = ref(''), usefulness = ref('')
const review = useTemplateRef('review')
const form = useTemplateRef('form')
const body = computed<ComparisonSelection | null>(() => props.selected ? ({ selected_variant: props.selected, selection_reason: reason.value, ...(props.comparison.comparison_type === 'cultural_context' && usefulness.value ? { cultural_usefulness_rating: Number(usefulness.value) } : {}) }) : null)
const blocked = computed(() => body.value ? selectionBlock(props.comparison, body.value) : '')
watch(() => props.selected, () => { reason.value = ''; usefulness.value = '' })
watch(open, value => { if (!value && props.confirmation) emit('cancel') })
watch(() => props.confirmation, value => {
  if (!open.value) return
  if (value) review.value?.focus()
  else form.value?.querySelector('textarea')?.focus()
}, { flush: 'post' })
</script>
<template>
  <section v-if="comparison.selected_variant" class="comparison-selection ui-card" role="status">
    <h2>Выбор зафиксирован: вариант {{ comparison.selected_variant }}</h2><p>{{ comparison.selection_reason }}</p>
    <p class="muted">{{ comparison.selection_recorded_at }}<span v-if="comparison.cultural_usefulness_rating != null"> · Полезность: {{ comparison.cultural_usefulness_rating }}/5</span></p>
  </section>
  <UiAlert v-if="uncertain" tone="warning">Выбор мог уже сохраниться.<UiButton variant="secondary" :disabled="pending" @click="emit('reconcile')">Проверить выбор</UiButton></UiAlert>
  <UiModal v-model="open" class="comparison-selection-modal" :title="confirmation ? 'Сохранить выбор?' : `Выбор варианта ${selected ?? ''}`">
    <div v-if="confirmation" class="comparison-form">
      <p ref="review" tabindex="-1">Вы выбираете вариант {{ confirmation.selected_variant }}. После сохранения изменить выбор нельзя.</p>
      <blockquote>{{ confirmation.selection_reason }}</blockquote>
      <p v-if="confirmation.cultural_usefulness_rating != null">Полезность: {{ confirmation.cultural_usefulness_rating }}/5</p>
      <div class="comparison-actions">
        <UiButton variant="secondary" :disabled="pending" @click="emit('cancel')">Вернуться к обоснованию</UiButton>
        <UiButton :disabled="pending" @click="emit('confirm')">Зафиксировать вариант {{ confirmation.selected_variant }}</UiButton>
      </div>
    </div>
    <form v-else-if="body" ref="form" class="comparison-form" @submit.prevent="emit('prepare', body)">
      <UiTextarea v-model="reason" label="Почему вы выбрали этот вариант?" hint="Не менее 10 символов. Не указывайте персональные данные учеников." :disabled="pending || uncertain" required minlength="10" autofocus />
      <UiSelect v-if="comparison.comparison_type === 'cultural_context'" v-model="usefulness" label="Полезность культурного контекста (необязательно)" :options="[{ value: '', label: 'Без оценки' }, ...[1, 2, 3, 4, 5].map(n => ({ value: String(n), label: `${n} из 5` }))]" :disabled="pending || uncertain" />
      <p v-if="blocked && reason.length >= 10" class="muted">{{ blocked }}</p>
      <div class="comparison-actions"><UiButton variant="secondary" @click="open = false">К вариантам</UiButton><UiButton type="submit" :disabled="!!blocked || pending || uncertain">Продолжить</UiButton></div>
    </form>
  </UiModal>
</template>
