<script setup lang="ts">
import type { EditorDocument } from '~/types/editor'
import type { components } from '~/types/openapi'
import { teacherField } from '~/utils/teacher-language'
import { ApiError } from '~/utils/api-error'

type Report = components['schemas']['RevisionAiState']
type Action = 'review' | 'rewrite' | 'reject' | 'apply'
const props = defineProps<{ doc: EditorDocument }>()
const emit = defineEmits<{ changed: []; checked: [] }>()
const sections: Record<string, string> = {
  concept: 'Замысел и цели', preparation: 'Подготовка', stages: 'Этапы и задания',
  roles: 'Роли', materials: 'Материалы', teacher: 'Советы педагогу',
}
const api = useApi()
const url = '/scenarios/{id}/revisions/{version}/ai-review'
const controller = new AbortController()
let timer: ReturnType<typeof setTimeout> | undefined
const report = shallowRef<Report>()
const error = ref('')
const busy = ref(false)
const open = ref(false)
const rewrite = ref(false)
const wish = ref('')
const blocks = ref<string[]>([])
const selected = ref<number[]>([])
const saving = ref(false)
const proposed = ref<number[]>([])
function chooseSave(indexes: number[]) {
  proposed.value = [...indexes]
  saving.value = true
}
function apply(mode: 'new' | 'update') {
  saving.value = false
  void request('apply', proposed.value, mode)
}
const visible = computed(() => (report.value?.items ?? []).map((item, index) => ({ ...item, index })).filter(item => !item.dismissed))
const applicable = computed(() => visible.value.filter(item => item.replacement).map(item => item.index))
const groups = computed(() => [...new Set(visible.value.map(item => item.section ?? 'other'))])
const status = computed(() => {
  const r = report.value
  if (!r) return 'Загружаем сведения о проверке…'
  if (r.running) return r.running === 'review' ? 'Проверяем сценарий с помощью ИИ…' : 'Готовим предложения…'
  if (r.failed) return 'ИИ не ответил. Текст сохранён, можно проверить вручную.'
  if (r.empty) return 'Новых предложений по выбранным разделам нет'
  if (r.status === 'passed') return r.corrected ? 'ИИ проверил сценарий · исправлено фрагментов — ' + r.corrected : 'ИИ проверил сценарий'
  if (r.status === 'needs_revision') return 'У ИИ есть замечания'
  return r.status === 'edited' ? 'Версия изменена после проверки' : 'Проверка ИИ не завершена'
})
function groupItems(group: string) { return visible.value.filter(i => (i.section ?? 'other') === group) }
function chooseGroup(group: string) {
  const ids = groupItems(group).filter(i => i.replacement).map(i => i.index)
  selected.value = ids.every(id => selected.value.includes(id))
    ? selected.value.filter(id => !ids.includes(id)) : [...new Set([...selected.value, ...ids])]
}
async function request(action?: Action, indexes: number[] = [], mode?: 'new' | 'update') {
  if (busy.value) return
  clearTimeout(timer)
  busy.value = true
  error.value = ''
  const previous = report.value
  const { scenario, revision, lock } = props.doc
  const options = { params: { id: scenario.id, version: revision.version_number }, schoolId: scenario.school_id,
    signal: controller.signal, reportError: false, headers: { 'If-Match': String(lock) } }
  const selection = { proposal: previous?.proposal ?? '', indexes }
  try {
    if (action === 'apply') {
      await api.request('patch', '/scenarios/{id}/revisions/{version}', { ...options, body: { ai_selection: selection, save_mode: mode } })
      open.value = false
      emit('changed')
      return
    }
    const result = action
      ? await api.request('post', url, { ...options, body: { action, ...(action === 'reject' ? selection : action === 'rewrite' ? { sections: blocks.value, wish: wish.value } : {}) } })
      : await api.request('get', url, options)
    if (controller.signal.aborted) return
    report.value = result.data
    selected.value = action === 'reject' ? selected.value.filter(id => !indexes.includes(id)) : []
    if (result.data.running) {
      open.value = false
      timer = setTimeout(() => request(), 2500)
    } else if (previous?.running) {
      if (previous.running === 'review') emit('checked')
      if (previous.running === 'rewrite' && !document.querySelector('dialog[open]') && !result.data.failed && !result.data.empty && visible.value.length) show(false)
    }
  } catch (e) {
    error.value = e instanceof ApiError && e.status === 409 ? 'Версия или предложения изменились. Обновите сценарий.'
      : e instanceof ApiError && e.status === 422 ? 'Эти изменения нельзя сохранить. Попробуйте выбрать другой фрагмент.'
        : 'Не удалось получить результат. Обновите состояние перед повторной попыткой.'
  } finally { busy.value = false }
}
function show(edit: boolean) {
  rewrite.value = edit
  open.value = true
  selected.value = []
}
onMounted(() => request())
onBeforeUnmount(() => { clearTimeout(timer); controller.abort() })
</script>

<template>
  <section class="ai-tools" aria-label="Помощь ИИ">
    <strong v-if="report || !error" role="status">{{ status }}</strong>
    <div v-if="report && !report.running" class="ai-row">
      <UiButton v-if="visible.length" variant="secondary" @click="show(false)">Посмотреть предложения ({{ visible.length }})</UiButton>
      <button class="text-button" :disabled="busy" @click="request('review')">Проверить с ИИ ещё раз</button>
      <button class="text-button" :disabled="busy" @click="show(true)">Улучшить с ИИ</button>
    </div>
    <div v-if="error && !open" role="alert">{{ error }} <button class="text-button" @click="emit('changed')">Обновить</button></div>
  </section>
  <UiModal v-model="open" :title="rewrite ? 'Улучшить сценарий с ИИ' : 'Предложения ИИ'">
    <p class="muted">Версия {{ doc.revision.version_number }} · Текст изменится только после принятия правок. Сверьте факты с источниками.</p>
    <UiAlert v-if="error" tone="warning">{{ error }}</UiAlert>
    <template v-if="rewrite">
      <fieldset :disabled="busy">
        <legend>Какие разделы улучшить?</legend>
        <label><input type="checkbox" :checked="blocks.length === Object.keys(sections).length" @change="blocks = blocks.length === Object.keys(sections).length ? [] : Object.keys(sections)"> Все разделы</label>
        <label v-for="(label, key) in sections" :key="key"><input v-model="blocks" type="checkbox" :value="key"> {{ label }}</label>
      </fieldset>
      <UiTextarea v-model="wish" label="Что изменить (необязательно)" placeholder="Например, упростить задания для пятого класса" maxlength="800" rows="3" />
      <UiButton :disabled="!blocks.length || busy" @click="request('rewrite')">Предложить изменения</UiButton>
    </template>
    <template v-else>
      <p v-if="!visible.length">Предложений больше нет.</p>
      <div v-for="group in groups" :key="group">
        <div class="ai-row">
          <h3>{{ sections[group] ?? 'Другие замечания' }}</h3>
          <button v-if="groupItems(group).some(i => i.replacement)" class="text-button" @click="chooseGroup(group)">Выбрать / снять раздел</button>
        </div>
        <article v-for="item in groupItems(group)" :key="item.index">
          <label><input v-if="item.replacement" v-model="selected" type="checkbox" :value="item.index"> {{ teacherField(item.path) }}</label>
          <p>{{ item.message }}</p>
          <p v-if="item.text" class="before"><b>Сейчас</b> {{ item.text }}</p>
          <p v-if="item.replacement" class="after"><b>Предложение</b> {{ item.replacement }}</p>
          <p v-else>Проверьте этот фрагмент вручную.</p>
          <div class="ai-row">
            <UiButton v-if="item.replacement" variant="secondary" :disabled="busy" @click="chooseSave([item.index])">Принять</UiButton>
            <button class="text-button" :disabled="busy" @click="request('reject', [item.index])">Отклонить</button>
          </div>
        </article>
      </div>
      <div v-if="applicable.length" class="ai-row ai-footer">
        <UiButton :disabled="busy || !selected.length" @click="chooseSave(selected)">Принять выбранные ({{ selected.length }})</UiButton>
        <UiButton variant="secondary" :disabled="busy" @click="chooseSave(applicable)">Принять все</UiButton>
      </div>
    </template>
  </UiModal>
  <VersionSaveDialog v-model="saving" :version="doc.revision.version_number" :confirmed="!!doc.signoff?.is_confirmed" @save="apply" />
</template>

<style scoped>
.ai-tools, .ai-row { display: flex; flex-wrap: wrap; align-items: center; gap: 12px 18px; }
.ai-tools { background: #edf6f3; color: #15574b; padding: 12px 18px; border-radius: 14px; justify-content: space-between; font-size: 14px; }
fieldset, article { border: 1px solid var(--color-border); border-radius: 14px; padding: 16px; margin: 12px 0; min-width: 0; overflow-wrap: anywhere; }
label { display: block; padding: 6px 0; font-weight: 600; }
.before, .after { padding: 12px; border-radius: 10px; white-space: pre-wrap; background: #f3f5f8; }
.after { background: #e4f6ed; }
b { display: block; margin-bottom: 4px; }
.ai-footer { position: sticky; bottom: 0; padding: 12px 0; background: white; }
</style>
