<script setup lang="ts">
import type { ScenarioResult, ScenarioRevision, VersionEntry } from '~/types/generation'

const props = defineProps<{ scenario: ScenarioResult; revision: ScenarioRevision; manage?: boolean; disabled?: boolean }>()
const emit = defineEmits<{ version: [version: number]; managed: []; download: [version: number] }>()
const api = useApi()
const open = ref(false)
const removing = ref<VersionEntry>()
const replacement = ref<number>()
const busy = ref(false)
const error = ref('')
const expanded = ref<number>()
const versions = computed(() => props.scenario.versions ?? [])
const shown = computed(() => versions.value.find(v => v.id === props.revision.id))
const alternatives = computed(() => versions.value.filter(v => v.id !== removing.value?.id))
const formatter = new Intl.DateTimeFormat('ru-RU', { dateStyle: 'short', timeStyle: 'short' })
function show() {
  error.value = ''
  removing.value = undefined
  expanded.value = undefined
  open.value = true
}
function choose(n: number) {
  open.value = false
  if (n !== props.revision.version_number) emit('version', n)
}
async function change(item: VersionEntry, action: 'activate' | 'delete') {
  if (busy.value || !props.manage || props.disabled) return
  const { id, lock, school_id } = props.scenario
  busy.value = true
  error.value = ''
  try {
    await api.request('patch', '/scenarios/{id}/revisions/{version}', {
      params: { id, version: item.number }, schoolId: school_id, headers: { 'If-Match': String(lock) },
      body: { version_action: action, ...(action === 'delete' && item.number === props.scenario.currentVersion ? { replacement_version: replacement.value } : {}) },
      reportError: false,
    })
    open.value = false
    emit('managed')
  } catch {
    error.value = 'Не удалось изменить историю. Обновите сценарий и проверьте список версий.'
  } finally { busy.value = false }
}
</script>

<template>
  <button type="button" class="version-trigger" :disabled="disabled || busy" aria-haspopup="dialog" aria-label="История версий" @click="show">
    Версия {{ revision.version_number }}{{ revision.is_current ? ' · текущая' : '' }} ▾
  </button>
  <span v-if="shown?.parent" class="muted">На основе версии {{ shown.parent }}</span>
  <UiModal v-model="open" :title="removing ? 'Удалить версию ' + removing.number + '?' : 'История версий'">
    <UiAlert v-if="error" tone="error">{{ error }}</UiAlert>
    <template v-if="removing">
      <p>Версия исчезнет из списка. Остальные версии и их номера сохранятся.</p>
      <label v-if="removing.number === scenario.currentVersion" class="replacement">Какую версию сделать текущей?
        <select v-model="replacement" :disabled="busy">
          <option :value="undefined" disabled>Выберите версию</option>
          <option v-for="v in alternatives" :key="v.id" :value="v.number">Версия {{ v.number }} · {{ v.confirmed ? 'Подтверждена' : 'Черновик' }}</option>
        </select>
      </label>
      <div class="actions">
        <UiButton variant="secondary" :disabled="busy" @click="removing = undefined">Отмена</UiButton>
        <UiButton variant="danger" :loading="busy" :disabled="!alternatives.length || (removing.number === scenario.currentVersion && !replacement)" @click="change(removing, 'delete')">Удалить версию</UiButton>
      </div>
    </template>
    <template v-else>
      <article v-for="v in versions" :key="v.id" class="version-row" :class="{ viewed: v.id === revision.id }">
        <div class="version-line">
          <button class="version-link" :disabled="busy" @click="choose(v.number)">Версия {{ v.number }}{{ v.number === scenario.currentVersion ? ' · текущая' : '' }}</button>
          <UiBadge :tone="v.confirmed ? 'success' : 'neutral'">{{ v.confirmed ? 'Подтверждена' : 'Черновик' }}</UiBadge>
          <button v-if="manage" class="version-menu" :aria-label="'Действия версии ' + v.number" :aria-expanded="expanded === v.number" :disabled="busy" @click="expanded = expanded === v.number ? undefined : v.number">⋯</button>
        </div>
        <p class="muted">{{ v.parent ? 'На основе версии ' + v.parent : 'Исходная версия' }}<template v-if="v.updated_at"> · {{ formatter.format(new Date(v.updated_at)) }}</template></p>
        <div v-if="manage && expanded === v.number" class="version-line">
          <button class="text-button" :disabled="busy" @click="choose(v.number)">Открыть</button>
          <NuxtLink v-if="!busy" :to="'/scenarios/' + scenario.id + '/edit?version=' + v.number">Редактировать</NuxtLink>
          <button v-if="v.number !== scenario.currentVersion" class="text-button" :disabled="busy" @click="change(v, 'activate')">Сделать текущей</button>
          <button class="text-button" :disabled="busy" @click="open = false; emit('download', v.number)">Скачать материалы</button>
          <button v-if="versions.length > 1" class="text-button remove" :disabled="busy" @click="replacement = undefined; removing = v">Удалить</button>
        </div>
      </article>
    </template>
  </UiModal>
</template>

<style scoped>
.version-trigger, .version-link, .version-menu { color: #116348; font: inherit; font-weight: 600; border: 0; background: transparent; padding: 8px 0; cursor: pointer; }
.version-trigger, .version-menu { background: white; border: 1px solid #afcfc2; border-radius: 10px; padding: 9px 13px; }
.version-trigger:disabled { opacity: .6; cursor: default; }
.version-menu { margin-left: auto; font-size: 20px; line-height: 1; }
.version-row { border: 1px solid var(--color-border); padding: 12px 16px; border-radius: 14px; margin-top: 12px; }
.viewed { background: #edf8f3; border-color: #77b89f; }
.version-line { display: flex; flex-wrap: wrap; align-items: center; gap: 6px 12px; }
.version-line:last-child { margin-top: 12px; font-size: 14px; }
.version-line .remove { color: #a32929; }
.version-link:hover { text-decoration: underline; }
.replacement { display: grid; gap: 8px; margin: 18px 0; }
.replacement select { background: white; padding: 12px; border: 1px solid #aac2d0; border-radius: 10px; font: inherit; width: 100%; }
</style>
