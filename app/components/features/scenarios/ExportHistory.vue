<script setup lang="ts">
import type { ExportEntry } from '~/types/exports'
import { formatInfo, exportLabels, formatSize, unavailableReason } from '~/utils/export-data'

defineProps<{ entries: ExportEntry[]; busy?: boolean }>()
defineEmits<{ download: [id: string]; show: [id: string]; refresh: [] }>()
const dateFormat = new Intl.DateTimeFormat('ru-RU', { dateStyle: 'short', timeStyle: 'short' })
function date(value: string | null) {
  const time = value ? Date.parse(value) : NaN
  return Number.isNaN(time) ? '' : dateFormat.format(time)
}
</script>

<template>
  <details class="export-history">
    <summary>История файлов <span v-if="entries.length">{{ entries.length }}</span></summary>
    <div class="export-history-body">
      <button type="button" class="text-button export-history-refresh" :disabled="busy" @click="$emit('refresh')">Обновить список</button>
      <p v-if="!entries.length" class="muted">Файлов пока нет.</p>
      <ul v-else class="export-history-list">
        <li v-for="entry in entries" :key="entry.id" class="export-history-item">
          <div class="export-history-info">
            <strong>{{ entry.artifact?.file_name ?? formatInfo[entry.format].name }}</strong>
            <div class="export-meta">
              <span v-if="entry.created_at">{{ date(entry.created_at) }}</span>
              <span v-if="entry.artifact">{{ formatSize(entry.artifact.file_size_bytes) }}</span>
              <span v-if="entry.status !== 'ready'">{{ exportLabels[entry.status] }}</span>
            </div>
            <p v-if="entry.status === 'ready' && unavailableReason(entry)" class="text-warning">{{ unavailableReason(entry) }}</p>
          </div>
          <div class="export-actions">
            <UiButton v-if="entry.status === 'ready'" variant="secondary" :disabled="busy || !entry.is_downloadable || !entry.artifact" @click="$emit('download', entry.id)">Скачать</UiButton>
            <button v-else type="button" class="text-button" :disabled="busy" @click="$emit('show', entry.id)">Статус</button>
          </div>
        </li>
      </ul>
    </div>
  </details>
</template>
