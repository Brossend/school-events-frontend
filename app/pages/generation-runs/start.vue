<script setup lang="ts">
import type { SavedRequest } from '~/utils/scenario-constructor'

definePageMeta({ access: { tenant: true } })
useHead({ title: 'Генерация сценария · Школьные события' })
const route = useRoute(), auth = useAuthStore()
const requestId = typeof route.query.request === 'string' ? route.query.request : ''
const back = { path: '/constructor', query: requestId ? { request: requestId } : {} }
const intent = useState<{ context: string; request: SavedRequest } | null>('generation-start', () => null)
const context = computed(() => `${auth.user?.id ?? ''}:${auth.tenant?.school_id ?? ''}:${requestId}`)
const start = intent.value?.context === context.value ? intent.value : null
intent.value = null
if (!start) await navigateTo(back, { replace: true })
const request = computed(() => start?.context === context.value ? start?.request : undefined)
</script>

<template>
  <div v-if="request" class="generation-page">
    <header>
      <NuxtLink :to="back" class="muted">← Конструктор мероприятия</NuxtLink>
      <h1>Готовим проект мероприятия</h1>
    </header>
    <UiCard><GenerationLaunchPanel :request="request" auto-launch /></UiCard>
  </div>
</template>
