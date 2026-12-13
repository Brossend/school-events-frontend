<script setup lang="ts">
import type { SaveMode } from '~/types/editor'
defineProps<{ version: number; confirmed: boolean }>()
defineEmits<{ save: [mode: SaveMode] }>()
const open = defineModel<boolean>({ default: false })
</script>
<template>
  <UiModal v-model="open" title="Как сохранить изменения?">
    <p v-if="confirmed">Версия {{ version }} подтверждена. Изменения можно сохранить только в новой версии.</p>
    <p v-else>Обновите черновик № {{ version }} или сохраните его без изменений и создайте отдельную версию.</p>
    <p class="muted">Сохранённая версия станет текущей. Её нужно будет проверить заново.</p>
    <div class="actions">
      <UiButton v-if="!confirmed" @click="$emit('save', 'update')">Обновить версию {{ version }}</UiButton>
      <UiButton :variant="confirmed ? 'primary' : 'secondary'" @click="$emit('save', 'new')">Создать новую версию</UiButton>
      <button class="text-button" @click="open = false">Отмена</button>
    </div>
  </UiModal>
</template>
