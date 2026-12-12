<script setup lang="ts">
import { teacherText } from '~/utils/teacher-language'
import type { SavedRequest } from '~/utils/scenario-constructor'
import { createGenerationLauncher } from '~/utils/generation-launcher'
const props = defineProps<{ request: SavedRequest }>()
const auth = useAuthStore(), api = useGenerationApi(), route = useRoute()
const context = () => `${auth.user?.id ?? ''}:${auth.tenant?.school_id ?? ''}:${props.request.id}`
const launcher = createGenerationLauncher(context, { getItem: key => window.localStorage.getItem(key), setItem: (key, value) => window.localStorage.setItem(key, value) })
const { receipt, pending, error } = launcher, confirm = ref(false)
const canLaunch = computed(() => props.request.school_id === auth.tenant?.school_id && (props.request.user_id === auth.user?.id || auth.systemRole === 'system_admin'))
watch(context, () => { confirm.value = false; launcher.reset() }, { immediate: true, flush: 'sync' })
const previousId = computed(() => receipt.value?.runId ?? (typeof route.query.retry_run === 'string' ? route.query.retry_run : ''))
const previous = useSchoolResource(async signal => { const run = await api.run(previousId.value, auth.tenant!.school_id, signal); if (run.scenario_request_id !== props.request.id) throw new Error('Предыдущая попытка относится к другому запросу.'); return run }, () => [context(), previousId.value], () => !!previousId.value)
const canRetryNew = computed(() => previous.data.value && ['failed', 'timed_out'].includes(previous.data.value.status))

async function openLaunch() {
  if (!canLaunch.value || pending.value) return
  if (receipt.value || previousId.value) { confirm.value = true; return }
  await launch()
}

async function launch() {
  if (!canLaunch.value || pending.value) return
  confirm.value = false
  const activeContext = context(), id = props.request.id, schoolId = auth.tenant!.school_id
  await launcher.launch((key, signal) => api.launch(id, schoolId, key, signal), canRetryNew.value ? previous.data.value! : undefined)
  if (activeContext !== context()) return
  if (receipt.value?.runId) await navigateTo(`/generation-runs/${receipt.value.runId}`)
  else if (receipt.value?.scenarioId) await navigateTo(`/scenarios/${receipt.value.scenarioId}`)
}
function storageChanged(event: StorageEvent) { if (!pending.value && event.key?.startsWith('fe006:generation:')) launcher.reset() }
onMounted(() => {
  window.addEventListener('storage', storageChanged)
})
onBeforeUnmount(() => { window.removeEventListener('storage', storageChanged); launcher.reset() })
</script>
<template>
  <section class="generation-launch" aria-label="Действия с мероприятием">
    <UiAlert v-if="!canLaunch" tone="warning">Подготовить сценарий может автор или системный администратор.</UiAlert>
    <UiAlert v-if="error" tone="error">{{ teacherText(error.message) }}</UiAlert>
    <UiAlert v-if="receipt && !receipt.runId && !receipt.scenarioId && !pending" tone="warning">
      <strong>{{ receipt.phase === 'rejected' ? 'Запуск не принят' : 'Результат запуска неизвестен' }}</strong>
      <p>Сценарий мог уже создаться. Проверьте готовность.</p>
    </UiAlert>
    <UiAlert v-if="canRetryNew" tone="warning">Предыдущая попытка завершена сервером без результата. Для новой попытки нужно ваше подтверждение.</UiAlert>
    <div class="generation-actions">
      <UiButton v-if="canLaunch && ((!receipt?.runId && !receipt?.scenarioId) || canRetryNew)" :loading="pending" :disabled="error?.code === 'GENERATION_STORAGE' || previous.pending.value" @click="openLaunch">
        {{ pending ? 'Отправляем запрос' : canRetryNew ? 'Новая попытка после ошибки' : receipt ? 'Проверить готовность' : 'Подготовить сценарий' }}
      </UiButton>
      <NuxtLink v-if="receipt?.runId" :to="`/generation-runs/${receipt.runId}`" class="ui-button" :class="canRetryNew ? 'ui-button--secondary' : 'ui-button--primary'">Проверить готовность</NuxtLink>
      <NuxtLink v-else-if="receipt?.scenarioId" :to="`/scenarios/${receipt.scenarioId}`" class="ui-button ui-button--primary">Открыть существующий сценарий</NuxtLink>
      <slot />
    </div>
    <UiModal v-model="confirm" :title="canRetryNew ? 'Подтвердить новую попытку?' : 'Восстановить прежний запуск?'">
      <p>Подготовить сценарий по сохранённым условиям для школы {{ auth.tenant?.school_name }}?</p>
      <div class="actions">
        <UiButton variant="secondary" @click="confirm = false">Отмена</UiButton>
        <UiButton @click="launch">{{ canRetryNew ? 'Подтвердить запуск' : 'Восстановить запуск' }}</UiButton>
      </div>
    </UiModal>
  </section>
</template>
