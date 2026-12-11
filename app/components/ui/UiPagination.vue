<script setup lang="ts">
import type { components } from '~/types/openapi'
const props = defineProps<{ meta: components['schemas']['PaginationMeta']; disabled?: boolean }>()
const emit = defineEmits<{ change: [page: number] }>()

function change(page: number) {
  if (!props.disabled && page >= 1 && page <= props.meta.last_page) emit('change', page)
}
</script>
<template>
  <nav class="pagination" aria-label="Страницы событий">
    <UiButton variant="secondary" :disabled="meta.current_page <= 1" :aria-disabled="disabled || undefined" aria-label="Предыдущая страница" @click="change(meta.current_page - 1)">Назад</UiButton>
    <span role="status">Страница {{ meta.current_page }} из {{ Math.max(1, meta.last_page) }} · Всего {{ meta.total }}</span>
    <UiButton variant="secondary" :disabled="meta.current_page >= meta.last_page" :aria-disabled="disabled || undefined" aria-label="Следующая страница" @click="change(meta.current_page + 1)">Далее</UiButton>
  </nav>
</template>
