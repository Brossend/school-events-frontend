<script setup lang="ts">
import { durationLabel, suggestTrack, variant, type MusicInput, type MusicOptions, type Track } from '~/utils/music'

const props = defineProps<{ revisionId?: string }>()
const api = useApi(), auth = useAuthStore()
const schoolId = auth.tenant!.school_id
const controller = new AbortController()
const { signal } = controller
const scope = { schoolId, signal, reportError: false }
const catalog = shallowRef<MusicOptions>()
const tracks = shallowRef<Track[]>([])
const query = ref(''), onlyStars = ref(false), filterId = ref(props.revisionId || '')
const loaded = ref(false), error = ref(''), message = ref(''), busy = ref(false)
const modal = ref(false), linking = ref(''), batch = ref(false)
const items = ref<MusicInput[]>([]), index = ref(0)
const draft = computed(() => items.value[index.value])
const versions = computed(() => catalog.value?.versions ?? [])
const selected = computed(() => versions.value.find(v => v.id === filterId.value))
const editingVersion = computed(() => versions.value.find(v => v.id === draft.value?.revision_id))
const playing = ref(''), audioUrl = ref(''), player = ref<HTMLAudioElement>()
function setPlayer(el: unknown) { player.value = el instanceof HTMLAudioElement ? el : undefined }
const chosen = ref<string[]>([])
const visible = computed(() => tracks.value.filter(track =>
  (!filterId.value || track.revision_id === filterId.value) && (!onlyStars.value || track.favorite)
  && [track.title, track.stage_title, track.settings.mood, track.settings.instrument, track.settings.style].join(' ').toLowerCase().includes(query.value.trim().toLowerCase())))
const pending = computed(() => tracks.value.some(t => ['queued', 'composing'].includes(t.status)))
let timer: ReturnType<typeof setTimeout> | undefined
let generation = 0

function release() {
  player.value?.pause()
  if (audioUrl.value) URL.revokeObjectURL(audioUrl.value)
  audioUrl.value = ''
  playing.value = ''
}
watch([query, filterId, onlyStars], () => { chosen.value = []; release() })
onBeforeUnmount(() => { controller.abort(); clearTimeout(timer); release() })

function failed(e: unknown) {
  if (!signal.aborted) error.value = e instanceof Error ? e.message : 'Не удалось выполнить действие.'
}
async function refresh() {
  if (signal.aborted) return
  const turn = ++generation
  clearTimeout(timer)
  try {
    const data = await api.request('get', '/music', scope)
    if (turn !== generation || signal.aborted) return
    tracks.value = data.data
    loaded.value = true
    if (pending.value) timer = setTimeout(refresh, 4000)
  } catch (e) { failed(e) }
}
async function load() {
  error.value = ''
  try {
    catalog.value = (await api.request('get', '/music/options', scope)).data
    await refresh()
  } catch (e) { failed(e) }
}
onMounted(load)

function open(list: MusicInput[], link = '', all = false) {
  items.value = list
  index.value = 0
  batch.value = all
  linking.value = link
  message.value = ''
  error.value = ''
  modal.value = true
}
function configure(id?: string) {
  const version = selected.value
  open([suggestTrack(version, version?.stages.find(s => s.id === id))])
}
function changeTarget(versionId: string, stageId = '') {
  const version = versions.value.find(v => v.id === versionId)
  const next = suggestTrack(version, version?.stages.find(s => s.id === stageId))
  if (linking.value) Object.assign(items.value[0]!, { revision_id: next.revision_id, stage_id: next.stage_id })
  else items.value = [{ ...next, title: next.title || draft.value?.title || '', wish: draft.value?.wish }]
}
function editTarget(track: Track) {
  open([variant(track, versions.value)], track.id)
}
async function update(id: string, body: { favorite?: boolean, revision_id?: string | null, stage_id?: string | null }) {
  await api.request('patch', '/music/{id}', { ...scope, body, params: { id } })
  await refresh()
}
async function star(track: Track) {
  try { await update(track.id, { favorite: !track.favorite }) } catch (e) { failed(e) }
}
async function submit() {
  if (!draft.value || busy.value || signal.aborted) return
  const invalid = items.value.findIndex(t => !t.title.trim() || !Number.isInteger(t.seconds) || t.seconds < 15 || t.seconds > 300)
  if (invalid >= 0 && !linking.value) {
    index.value = invalid
    error.value = 'Укажите название и длительность от 15 до 300 секунд.'
    return
  }
  busy.value = true
  error.value = ''
  try {
    if (linking.value) {
      await update(linking.value, { revision_id: draft.value.revision_id, stage_id: draft.value.stage_id })
      message.value = 'Привязка сохранена.'
    } else {
      const result = await api.request('post', '/music', { ...scope, body: { tracks: items.value } })
      message.value = 'Принято в работу — ' + result.data.ids.length + '. Можно закрыть страницу и вернуться позже.'
      await refresh()
    }
    filterId.value = props.revisionId || draft.value.revision_id || ''
    query.value = ''
    onlyStars.value = false
    modal.value = false
  } catch (e) { failed(e) } finally { busy.value = false }
}
async function play(track: Track) {
  const close = playing.value === track.id
  release()
  if (close) return
  playing.value = track.id
  error.value = ''
  try {
    const file = await api.musicFile([track.id], false, schoolId, signal)
    if (playing.value !== track.id || signal.aborted) return
    audioUrl.value = URL.createObjectURL(file)
    await nextTick()
    await player.value?.play().catch(() => { /* Some browsers require a second tap on the native controls. */ })
  } catch (e) { if (playing.value === track.id) release(); failed(e) }
}
async function download(track?: Track) {
  if (busy.value) return
  busy.value = true
  error.value = ''
  try {
    const blob = await api.musicFile(track ? [track.id] : chosen.value, !track, schoolId, signal)
    const a = document.createElement('a')
    a.href = URL.createObjectURL(blob)
    a.download = track ? track.title.replace(/[^\p{L}\p{N} _-]/gu, '').slice(0, 85) + '.mp3' : 'Музыка для мероприятия.zip'
    a.click()
    setTimeout(() => URL.revokeObjectURL(a.href), 15000)
  } catch (e) { failed(e) } finally { busy.value = false }
}
function selectReady() {
  const ids = visible.value.filter(t => t.status === 'ready').map(t => t.id)
  chosen.value = chosen.value.length ? [] : ids.slice(0, 20)
}
</script>

<template>
  <div class="music" :class="{ standalone: !revisionId }">
    <div class="music-head">
      <div>
        <component :is="revisionId ? 'h2' : 'h1'">Музыка</component>
        <p>{{ revisionId ? 'Сопровождение для этой версии сценария' : 'Инструментальные композиции для школьных мероприятий' }}</p>
      </div>
      <UiButton v-if="catalog" :disabled="!!revisionId && !selected" @click="configure()">＋ Создать музыку</UiButton>
    </div>
    <div v-if="error && !modal" role="alert" class="music-warning">{{ error }} <button class="text-button" @click="load">Обновить</button></div>
    <p v-if="!loaded && !error" role="status">Загружаем фонотеку…</p>
    <template v-if="loaded && catalog">
      <label v-if="!revisionId" class="music-filter">Сценарий
        <select v-model="filterId"><option value="">Все композиции</option>
          <option v-for="v in versions" :key="v.id" :value="v.id">{{ v.title }} · версия {{ v.version }}</option>
        </select>
      </label>
      <div v-if="selected?.stages.length" class="music-plan">
        <div class="music-row">
          <strong>Музыка по этапам</strong>
          <UiButton v-if="selected.stages.length <= 20" variant="secondary" @click="open(selected.stages.map(s => suggestTrack(selected, s)), '', true)">Настроить весь комплект</UiButton>
        </div>
        <p>Параметры подобраны по типу и длительности этапа. Можно изменить их до генерации.</p>
        <button v-for="(stage, pos) in selected.stages" :key="stage.id" type="button" class="music-stage" @click="configure(stage.id)">
          <span class="music-num">{{ pos + 1 }}</span>
          <span>{{ stage.title }}<small>{{ suggestTrack(selected, stage).mood }} · {{ suggestTrack(selected, stage).instrument }} · {{ durationLabel(suggestTrack(selected, stage).seconds) }}</small></span>
          <span class="music-add">＋ Создать</span>
        </button>
      </div>
      <div v-if="revisionId" class="music-row">
        <strong>Композиции этой версии</strong><NuxtLink to="/music">Вся фонотека →</NuxtLink>
      </div>
      <div v-if="tracks.length" class="music-tools">
        <input v-model="query" type="search" aria-label="Поиск музыки" placeholder="Название, жанр или настроение">
        <button class="music-star-filter" :aria-pressed="onlyStars" @click="onlyStars = !onlyStars">{{ onlyStars ? '★' : '☆' }} Избранное</button>
      </div>
      <p v-if="message" role="status">{{ message }}</p>
      <div v-if="visible.some(t => t.status === 'ready')" class="music-row">
        <button class="text-button" @click="selectReady">{{ chosen.length ? 'Снять выделение' : 'Выбрать для ZIP' }}</button>
        <UiButton v-if="chosen.length" variant="secondary" :loading="busy" @click="download()">Скачать ZIP · {{ chosen.length }} из 20</UiButton>
      </div>
      <div v-if="!visible.length" class="music-empty">
        <img src="/icons/music.svg" alt="" width="34" height="34">
        <strong>{{ query || onlyStars ? 'Ничего не найдено' : 'Здесь появятся ваши композиции' }}</strong>
        <p v-if="!query && !onlyStars">Выберите настроение и инструменты. Готовую музыку можно послушать и скачать в MP3.</p>
        <button v-else class="text-button" @click="query = ''; onlyStars = false">Сбросить фильтры</button>
      </div>
      <article v-for="track in visible" :key="track.id" class="music-card">
        <div class="music-track">
          <button v-if="track.status === 'ready'" class="music-play" :aria-label="(playing === track.id ? 'Закрыть плеер ' : 'Слушать ') + track.title" @click="play(track)">{{ playing === track.id ? '■' : '▶' }}</button>
          <span v-else class="music-play" aria-hidden="true">{{ track.status === 'failed' ? '!' : '♫' }}</span>
          <div class="music-info">
            <strong>{{ track.title }}</strong>
            <template v-for="v in versions.filter(v => v.id === track.revision_id)" :key="v.id">
              <NuxtLink v-if="!revisionId" :to="{ path: '/scenarios/' + v.scenario_id, query: { version: v.version }, hash: '#scenario-music' }">{{ v.title }} · версия {{ v.version }}</NuxtLink>
            </template>
            <small v-if="track.stage_title && track.stage_title !== track.title">{{ track.stage_title }}</small>
            <small>{{ track.settings.instrument }} · {{ track.settings.mood }} · {{ track.settings.style }} · {{ track.settings.bpm }} уд/мин</small>
          </div>
          <span>{{ durationLabel(track.settings.seconds) }}</span>
          <button class="music-star" :aria-label="track.favorite ? 'Убрать из избранного' : 'Добавить в избранное'" :aria-pressed="track.favorite" @click="star(track)">{{ track.favorite ? '★' : '☆' }}</button>
        </div>
        <template v-if="track.status === 'ready'">
          <template v-if="playing === track.id">
            <audio v-if="audioUrl" :ref="setPlayer" :src="audioUrl" controls preload="auto" :aria-label="track.title" />
            <p v-else>Загружаем аудио…</p>
          </template>
          <small>{{ track.source === 'ai' ? 'GigaChat и программный синтез' : 'Локальная аранжировка без ИИ' }} · {{ new Date(track.created_at).toLocaleString('ru-RU', { dateStyle: 'short', timeStyle: 'short' }) }}</small>
          <div class="music-actions">
            <label><input v-model="chosen" :value="track.id" type="checkbox" :disabled="chosen.length >= 20 && !chosen.includes(track.id)"> В ZIP</label>
            <button class="text-button" :disabled="busy" @click="download(track)">Скачать MP3</button>
            <button class="text-button" @click="open([variant(track, versions)])">Новый вариант</button>
            <button class="text-button" @click="editTarget(track)">{{ track.revision_id ? 'Изменить привязку' : 'К сценарию' }}</button>
          </div>
        </template>
        <p v-else-if="track.status === 'failed'" role="alert">Не удалось создать музыку. <button class="text-button" @click="open([variant(track, versions)])">Повторить</button></p>
        <p v-else role="status">{{ track.status === 'queued' ? 'В очереди' : 'Создаём мелодию и записываем MP3…' }}</p>
      </article>
    </template>
    <UiModal v-model="modal" :title="linking ? 'Привязка к сценарию' : batch ? 'Музыка для всех этапов' : 'Создать музыку'">
      <form v-if="draft && catalog" class="music-form" @submit.prevent="submit">
        <template v-if="batch">
          <label class="wide">Настройки этапа
            <select v-model="index"><option v-for="(item, i) in items" :key="i" :value="i">{{ i+1 }}. {{ item.title }} · {{ durationLabel(item.seconds) }}</option></select>
          </label>
        </template>
        <template v-else>
          <label v-if="!revisionId || linking" class="wide">Сценарий
            <select :value="draft.revision_id || ''" @change="changeTarget(($event.target as HTMLSelectElement).value)">
              <option value="">Без привязки</option>
              <option v-for="v in versions" :key="v.id" :value="v.id">{{ v.title }} · версия {{ v.version }}</option>
            </select>
          </label>
          <label v-if="editingVersion" class="wide">Этап
            <select :value="draft.stage_id || ''" @change="changeTarget(editingVersion!.id, ($event.target as HTMLSelectElement).value)">
              <option value="">Всё мероприятие</option>
              <option v-for="s in editingVersion.stages" :key="s.id" :value="s.id">{{ s.title }}</option>
            </select>
          </label>
        </template>
        <template v-if="!linking">
          <label class="wide">Название<input v-model.trim="draft.title" required maxlength="150" placeholder="Например, Зимняя мастерская"></label>
          <label>Назначение<select v-model="draft.purpose"><option v-for="p in catalog.purposes" :key="p">{{ p }}</option></select></label>
          <label>Настроение<select v-model="draft.mood"><option v-for="m in catalog.moods" :key="m">{{ m }}</option></select></label>
          <label>Жанр<select v-model="draft.style"><option v-for="s in catalog.styles" :key="s">{{ s }}</option></select></label>
          <label>Ведущий инструмент<select v-model="draft.instrument"><option v-for="i in catalog.instruments" :key="i">{{ i }}</option></select></label>
          <label>Длительность, сек.<input v-model.number="draft.seconds" type="number" required min="15" max="300"><small>От 15 секунд до 5 минут</small></label>
          <label>Темп · {{ draft.bpm }} уд/мин<input v-model.number="draft.bpm" type="range" min="64" max="152" step="1"><small>{{ draft.bpm < 88 ? 'Медленный' : draft.bpm < 116 ? 'Умеренный' : 'Быстрый' }}</small></label>
          <label class="wide">Пожелания для ИИ<textarea v-model="draft.wish" maxlength="400" rows="2" placeholder="Например, плавная мелодия с ярким финалом" /></label>
          <small class="wide">Инструментальная музыка без вокала. Если ИИ недоступен, будет создана локальная аранжировка без учёта пожеланий. Народная стилизация не является этнографическим источником.</small>
        </template>
        <p v-if="error" class="wide music-warning" role="alert">{{ error }}</p>
        <UiButton class="wide" type="submit" :loading="busy">{{ linking ? 'Сохранить привязку' : batch ? 'Создать комплект · ' + items.length : 'Создать композицию' }}</UiButton>
      </form>
    </UiModal>
  </div>
</template>

<style scoped>
.music { display: grid; min-width: 0; gap: 18px; color: #172f42; }
.music.standalone { max-width: 1120px; margin: 0 auto; }
.music h1,.music h2,.music p { margin: 0; }
.music p, .music small { line-height: 1.5; color: #516779; }
.music p { font-size: 14px; }
.music small { font-size: 13px; display: block; font-weight: 400; }
.music-head,.music-row,.music-tools,.music-actions { display: flex; align-items: center; justify-content: space-between; gap: 12px; flex-wrap: wrap; }
.music-head p { margin-top: 6px; }
.music-head h1 { font-size: clamp(26px,3vw,34px); letter-spacing: -.03em; }
.music-card,.music-plan,.music-empty { display: grid; gap: 14px; padding: 20px; border: 1px solid #d5e3eb; background: white; border-radius: 16px; min-width: 0; }
.music-empty { justify-items: center; padding: 42px 18px; text-align: center; background: #f7fbfa; }
.music-plan { gap: 9px; }
.music-track,.music-stage { display: grid; grid-template-columns: auto minmax(0,1fr) auto auto; align-items: center; gap: 14px; overflow-wrap: anywhere; }
.music-track strong { font-size: 17px; }
.music-stage { grid-template-columns: auto minmax(0,1fr) auto; border: none; border-top: 1px solid #dde7eb; padding: 12px 0 4px; background: transparent; color: inherit; text-align: left; cursor: pointer; font: inherit; font-size: 14px; }
.music-stage:hover,.music a,.music-add { color: #076645; }
.music-num,.music-play { display: grid; place-items: center; border-radius: 50%; width: 44px; height: 44px; background: #08784f; color: white; border: 0; }
.music-num { background: #e6f5ee; color: #066344; width: 30px; height: 30px; }
.music-play,.music-star,.music-star-filter { cursor: pointer; }
.music-play:hover { background: #055d3d; }
.music-star { font-size: 26px; background: transparent; border: none; color: #536979; }
.music-star[aria-pressed=true] { color: #9c6904; }
.music-star-filter { background: white; color: #26465a; border-radius: 12px; padding: 12px 16px; border: 1px solid #c8d8e2; font: inherit; }
.music-star-filter[aria-pressed=true] { border-color: #08784f; background: #e8f7ed; }
.music-info,.music-filter,.music-form label { display: grid; min-width: 0; gap: 6px; }
.music-info a { font-size: 14px; }
.music-actions { justify-content: flex-start; gap: 12px 20px; font-size: 14px; padding-top: 12px; border-top: 1px solid #e0eaef; }
.music-actions label { display: flex; gap: 6px; align-items: center; }
.music input { accent-color: #08784f; }
.music audio { width: 100%; height: 44px; }
.music-form { display: grid; grid-template-columns: repeat(2,minmax(0,1fr)); gap: 16px; margin: 20px 0 0; }
.music .wide { grid-column: 1 / -1; }
.music-form label,.music-filter { font-size: 14px; font-weight: 600; }
.music select,.music-form input,.music textarea,.music-tools input { color: #193449; min-width: 0; width: 100%; border: 1px solid #bfd2df; border-radius: 10px; padding: 11px 12px; font-size: 15px; font-family: inherit; background: white; font-weight: 400; box-sizing: border-box; }
.music-form input[type=range] { height: 42px; margin: 0; padding: 0; }
.music-tools input { flex: 1 1 220px; }
.music .music-warning { color: #9d271c; }
@media(max-width: 620px) {
  .music-form { grid-template-columns: minmax(0,1fr); gap: 12px; }
  .music-card,.music-plan { padding: 14px; }
  .music-track,.music-stage { gap: 8px; }
  .music-play { width: 36px; height: 36px; }
  .music-add { grid-column: 2; }
  .music-track strong { font-size: 15px; }
}
</style>
