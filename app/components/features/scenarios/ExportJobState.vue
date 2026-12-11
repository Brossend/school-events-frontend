<script setup lang="ts">
import { vMotion } from '~/utils/motion'
import { teacherText } from '~/utils/teacher-language'
import type { ExportEntry, ExportJobState } from '~/types/exports'
import { exportLabels, formatSize, unavailableReason } from '~/utils/export-data'

defineProps<{ job: ExportJobState; entry?: ExportEntry | null; busy?: boolean; pause?: string }>()
defineEmits<{ download: [id: string]; refresh: [] }>()
</script>

<template>
  <section v-motion="`${job.id}:${job.status}`" class="export-job" :class="`export-job--${job.status}`" aria-label="Состояние файла">
    <div class="export-job-body">
      <div class="export-history-info" aria-live="polite">
        <strong>{{ exportLabels[job.status] }}</strong>
        <p v-if="job.status === 'failed' && job.error_message">{{ teacherText(job.error_message) }}</p>
        <template v-if="job.status === 'ready'">
          <p v-if="job.file_name">{{ job.file_name }}</p>
          <p v-if="job.file_size_bytes != null" class="export-meta">{{ formatSize(job.file_size_bytes) }}</p>
          <p v-if="entry?.status !== 'ready' || !entry.is_downloadable || !entry.artifact" class="text-warning">{{ (entry && unavailableReason(entry)) || 'Скачивание недоступно.' }}</p>
        </template>
      </div>
      <UiButton v-if="job.status === 'ready'" :disabled="busy || entry?.status !== 'ready' || !entry.is_downloadable || !entry.artifact" @click="$emit('download', job.id)">Скачать</UiButton>
      <button v-else type="button" class="text-button" :disabled="busy" @click="$emit('refresh')">Обновить статус</button>
    </div>
    <div v-if="job.status === 'processing'" class="export-indeterminate" role="progressbar" aria-label="Подготовка файла"><span /></div>
    <p v-if="pause" class="muted" role="status">{{ pause }}</p>
  </section>
</template>
