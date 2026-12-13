<script setup lang="ts">
import MusicPlayer from './MusicPlayer.vue'
import MusicIcon from './MusicIcon.vue'
import { durationLabel, suggestTrack, variant, type MusicInput, type MusicOptions, type Track } from '~/utils/music'

const props = defineProps<{ revisionId?: string }>()
const api = useApi(), auth = useAuthStore()
const schoolId = auth.tenant!.school_id
const controller = new AbortController()
const { signal } = controller
const scope = { schoolId, signal, reportError: false }
const container = ref<HTMLElement>()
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
const playing = ref(''), audioUrl = ref(''), running = ref(false), volume = ref(0.8)
let player: InstanceType<typeof MusicPlayer> | null = null
let playbackRequest = 0
function setPlayer(el: unknown) { player = el as InstanceType<typeof MusicPlayer> | null }
const removing = shallowRef<Track>()
const confirmOpen = ref(false), removeError = ref('')
function confirmRemoval(track: Track) {
  removing.value = track
  removeError.value = ''
  confirmOpen.value = true
}
async function removeTrack(detach: boolean) {
  const track = removing.value
  if (!track || busy.value) return
  busy.value = true
  removeError.value = ''
  try {
    if (detach) {
      await api.request('patch', '/music/{id}', { ...scope, params: { id: track.id }, body: { revision_id: null, stage_id: null } })
    } else {
      await api.request('delete', '/music/{id}', { ...scope, params: { id: track.id } })
    }
    if (signal.aborted) return
    ++generation
    if (playing.value === track.id) release()
    chosen.value = chosen.value.filter(id => id !== track.id)
    if (!chosen.value.length) selecting.value = false
    tracks.value = tracks.value.filter(t => t.id !== track.id)
    message.value = detach ? 'Композиция осталась в фонотеке.' : 'Композиция удалена.'
    confirmOpen.value = false
    removing.value = undefined
    void refresh()
  } catch (e) {
    removeError.value = e instanceof Error ? e.message : 'Не удалось изменить композицию.'
  } finally { busy.value = false }
}
const chosen = ref<string[]>([])
const visible = computed(() => tracks.value.filter(track =>
  (!filterId.value || track.revision_id === filterId.value) && (!onlyStars.value || track.favorite)
  && [track.title, track.stage_title, track.settings.mood, track.settings.instrument, track.settings.style].join(' ').toLowerCase().includes(query.value.trim().toLowerCase())))
const selecting = ref(false)
const byId = computed(() => new Map(versions.value.map(v => [v.id, v])))
function versionLink(track: Track) {
  const version = byId.value.get(track.revision_id || '')
  return { path: '/scenarios/' + version?.scenario_id, query: { version: version?.version }, hash: '#scenario-music' }
}

const groups = computed(() => {
  const version = selected.value
  const stages = version?.stages ?? []
  const rows = stages.map((stage, i) => ({
    id: 'stage-' + stage.id, position: i + 1, stage, defaults: suggestTrack(version, stage),
    working: visible.value.some(t => t.stage_id === stage.id && (t.status === 'queued' || t.status === 'composing')),
    rows: visible.value.filter(track => track.stage_id === stage.id),
  }))
  const other = visible.value.filter(track => !stages.some(stage => stage.id === track.stage_id))
  const filtered = query.value.trim() || onlyStars.value
  return [
    ...rows.filter(group => !filtered || group.rows.length),
    ...(other.length ? [{ id: 'other', working: false, position: 0, stage: undefined, defaults: undefined, rows: other }] : []),
  ]
})
const readyIds = computed(() => groups.value.flatMap(g => g.rows.filter(t => t.status === 'ready').map(t => t.id)))
const stageBusy = computed(() => tracks.value.some(t => t.revision_id === selected.value?.id && t.stage_id && ['queued', 'composing'].includes(t.status)))
const pending = computed(() => tracks.value.some(t => ['queued', 'composing'].includes(t.status)))
let timer: ReturnType<typeof setTimeout> | undefined
let generation = 0

function release() {
  ++playbackRequest
  player?.stop()
  running.value = false
  if (audioUrl.value) URL.revokeObjectURL(audioUrl.value)
  audioUrl.value = ''
  playing.value = ''
}
watch([query, filterId, onlyStars], () => { chosen.value = []; selecting.value = false; release() })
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
    if (playing.value && !data.data.some(t => t.id === playing.value && (!filterId.value || filterId.value === t.revision_id) && (!onlyStars.value || t.favorite))) release()
    tracks.value = data.data
    loaded.value = true
    if (pending.value) timer = setTimeout(refresh, 3000)
  } catch (e) {
    if (turn !== generation || signal.aborted) return
    failed(e)
    if (pending.value) timer = setTimeout(refresh, 6000)
  }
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
  let firstId: string | undefined
  try {
    if (linking.value) {
      await update(linking.value, { revision_id: draft.value.revision_id, stage_id: draft.value.stage_id })
      message.value = 'Привязка сохранена.'
    } else {
      const result = await api.request('post', '/music', { ...scope, body: { tracks: items.value } })
      const submitted = items.value
      const now = new Date().toISOString()
      const queued = result.data.ids.map((id, i): Track => {
        const input = submitted[i]!
        return { id, title: input.title, revision_id: input.revision_id ?? null, stage_id: input.stage_id ?? null,
          stage_title: null, status: 'queued', settings: input, source: null, favorite: false, created_at: now }
      })
      tracks.value = [...queued, ...tracks.value]
      firstId = queued[0]?.id
      void refresh()
    }
    filterId.value = props.revisionId || draft.value.revision_id || ''
    query.value = ''
    onlyStars.value = false
    selecting.value = false
    chosen.value = []
    modal.value = false
    if (!linking.value) {
      await nextTick()
      const target = Array.from(container.value?.querySelectorAll<HTMLElement>('[data-track]') ?? []).find(el => el.dataset.track === firstId)
      target?.scrollIntoView?.({ block: 'nearest' })
    }
  } catch (e) { failed(e) } finally { busy.value = false }
}
async function play(track: Track) {
  if (playing.value === track.id) {
    if (player) await player.toggle()
    else release()
    return
  }
  release()
  const requestId = playbackRequest
  playing.value = track.id
  error.value = ''
  try {
    const file = await api.musicFile([track.id], false, schoolId, signal)
    if (requestId !== playbackRequest || signal.aborted) return
    audioUrl.value = URL.createObjectURL(file)
  } catch (e) {
    if (requestId !== playbackRequest) return
    release()
    failed(e)
  }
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
  const ids = readyIds.value
  chosen.value = chosen.value.length ? [] : ids.slice(0, 20)
}
</script>

<template>
  <div ref="container" class="music" :class="{ standalone: !revisionId }">
    <div class="music-head">
      <div>
        <component :is="revisionId ? 'h2' : 'h1'">Музыка</component>
        <p>{{ revisionId ? 'Сопровождение для этой версии сценария' : 'Инструментальные композиции для школьных мероприятий' }}</p>
      </div>
      <UiButton v-if="catalog && loaded" :disabled="!!revisionId && !selected" @click="configure()"><MusicIcon name="plus" /> {{ revisionId ? 'Для всего мероприятия' : 'Создать музыку' }}</UiButton>
    </div>
    <div v-if="error && !modal" role="alert" class="music-warning">{{ error }} <button class="text-button" @click="load">Обновить</button></div>
    <p v-if="!loaded && !error" role="status">Загружаем фонотеку…</p>
    <template v-if="loaded && catalog">
      <div v-if="!revisionId" class="music-tools">
        <label class="search"><MusicIcon name="search" /><input v-model="query" type="search" aria-label="Поиск музыки" placeholder="Название, жанр или настроение"></label>
        <select v-model="filterId" aria-label="Сценарий"><option value="">Все сценарии</option>
          <option v-for="v in versions" :key="v.id" :value="v.id">{{ v.title }} · версия {{ v.version }}</option>
        </select>
        <button class="action filter" :aria-pressed="onlyStars" @click="onlyStars = !onlyStars"><MusicIcon name="star" :filled="onlyStars" />Избранное</button>
      </div>
      <div v-if="selected?.stages.length" class="music-plan">
        <div class="music-row">
          <strong>Музыка по этапам</strong>
          <UiButton v-if="selected.stages.length <= 20" variant="secondary" :disabled="stageBusy" @click="open(selected.stages.map(s => suggestTrack(selected, s)), '', true)">Настроить весь комплект</UiButton>
        </div>
        <p>Проверьте настройки этапа и нажмите «Сгенерировать». Готовую музыку можно послушать здесь.</p>
      </div>
      <div v-if="revisionId || readyIds.length" class="music-row">
        <NuxtLink v-if="revisionId" class="action" to="/music">Вся фонотека <MusicIcon name="arrow" /></NuxtLink>
        <div v-if="readyIds.length" class="music-actions">
          <button v-if="selecting" class="action" @click="selectReady">{{ chosen.length ? 'Снять выделение' : 'Выбрать до 20' }}</button>
          <button class="action" @click="selecting = !selecting; chosen = []">{{ selecting ? 'Отмена' : 'Выбрать для ZIP' }}</button>
          <UiButton v-if="chosen.length" variant="secondary" :loading="busy" @click="download()"><MusicIcon name="download" /> Скачать ZIP · {{ chosen.length }}</UiButton>
        </div>
      </div>
      <p v-if="message" role="status">{{ message }}</p>
      <div v-if="!groups.length" class="music-empty">
        <img src="/icons/music.svg" alt="" width="34" height="34">
        <strong>{{ query || onlyStars ? 'Ничего не найдено' : 'Здесь появятся ваши композиции' }}</strong>
        <p v-if="!query && !onlyStars">Выберите настроение и инструменты. Готовую музыку можно послушать и скачать в MP3.</p>
        <button v-else class="text-button" @click="query = ''; onlyStars = false">Сбросить фильтры</button>
      </div>
      <div v-for="group in groups" :key="group.id" :class="{ 'music-stage': group.stage }" class="music-group">
        <div v-if="group.stage" class="stage-head">
          <span class="music-num">{{ group.position }}</span>
          <div>
            <strong>{{ group.stage.title }}</strong>
            <small v-if="!group.rows.length && group.defaults">{{ group.defaults.mood }} · {{ group.defaults.instrument }} · {{ durationLabel(group.defaults.seconds) }}</small>
          </div>
          <button v-if="!group.rows.length" class="action add" @click="configure(group.stage.id)"><MusicIcon name="plus" />Настроить</button>
        </div>
        <strong v-else-if="selected && group.rows.length" class="other-title">Другие композиции этой версии</strong>
        <article v-for="track in group.rows" :key="track.id" class="music-card" :data-track="track.id" :class="{ active: playing === track.id }">
          <div class="music-track">
            <input v-if="selecting && track.status === 'ready'" v-model="chosen" :value="track.id" :aria-label="'В ZIP — ' + track.title" type="checkbox" :disabled="chosen.length >= 20 && !chosen.includes(track.id)">
            <button v-if="track.status === 'ready'" class="music-play" :aria-label="(playing === track.id && !audioUrl ? 'Отменить загрузку ' : playing === track.id && running ? 'Пауза ' : 'Слушать ') + track.title" @click="play(track)">
              <MusicIcon v-if="playing === track.id && !audioUrl" name="spinner" />
              <MusicIcon v-else :name="playing === track.id && running ? 'pause' : 'play'" filled />
            </button>
            <div class="music-info">
              <strong v-if="track.title !== group.stage?.title">{{ track.title }}</strong>
              <span v-if="track.status !== 'ready'" role="status" class="state" :class="track.status">
                <MusicIcon :name="track.status === 'queued' ? 'clock' : track.status === 'failed' ? 'alert' : 'spinner'" />
                {{ track.status === 'queued' ? 'В очереди' : track.status === 'composing' ? 'Генерируем музыку…' : 'Не удалось создать музыку' }}
              </span>
              <span v-else-if="group.stage" class="state ready"><MusicIcon name="check" />Готово</span>
              <NuxtLink v-if="!selected && byId.get(track.revision_id || '')" :to="versionLink(track)">{{ byId.get(track.revision_id!)?.title }} · версия {{ byId.get(track.revision_id!)?.version }}</NuxtLink>
              <small v-if="!group.stage && track.stage_title && track.stage_title !== track.title">{{ track.stage_title }}</small>
              <small>{{ track.settings.instrument }} · {{ track.settings.mood }} · {{ track.settings.style }} · {{ track.settings.bpm }} уд/мин</small>
            </div>
            <span class="duration">{{ durationLabel(track.settings.seconds) }}</span>
            <button v-if="track.status === 'ready'" class="action music-star" :aria-label="track.favorite ? 'Убрать из избранного' : 'Добавить в избранное'" :aria-pressed="track.favorite" @click="star(track)"><MusicIcon name="star" :filled="track.favorite" /></button>
            <button type="button" class="action remove" :disabled="busy" title="Удалить композицию" :aria-label="'Удалить композицию «' + track.title + '»'" @click="confirmRemoval(track)"><MusicIcon name="trash" /></button>
            <button v-if="track.status === 'failed'" class="action" @click="open([variant(track, versions)])">Повторить</button>
          </div>
          <template v-if="track.status === 'ready'">
            <template v-if="playing === track.id">
              <MusicPlayer v-if="audioUrl" :ref="setPlayer" v-model:volume="volume" :src="audioUrl" :title="track.title" :seconds="track.settings.seconds" @running="running = $event" @close="release" />
              <p v-else>Загружаем аудио…</p>
            </template>
            <div class="track-bottom">
              <small>{{ track.source === 'ai' ? 'GigaChat + синтез' : 'Локальная аранжировка без ИИ' }} · {{ new Date(track.created_at).toLocaleString('ru-RU', { dateStyle: 'short', timeStyle: 'short' }) }}</small>
              <div class="music-actions">
                <button class="action add" :disabled="busy" @click="download(track)"><MusicIcon name="download" />Скачать MP3</button>
                <button v-if="!group.working" class="action" @click="open([variant(track, versions)])"><MusicIcon name="variant" />Новый вариант</button>
                <button class="action" @click="editTarget(track)"><MusicIcon name="link" />{{ track.revision_id ? 'Изменить привязку' : 'К сценарию' }}</button>
              </div>
            </div>
          </template>
        </article>
      </div>
    </template>
    <UiModal v-model="confirmOpen" title="Удалить композицию?">
      <div v-if="removing" class="removal">
        <strong>«{{ removing.title }}» · {{ durationLabel(removing.settings.seconds) }}</strong>
        <p v-if="revisionId">Можно убрать трек только из этого сценария. В фонотеке он останется.</p>
        <p v-if="removing.status === 'ready'">При полном удалении запись и MP3 исчезнут из фонотеки{{ removing.revision_id ? ' и сценария' : '' }}. Восстановить их нельзя.</p>
        <p v-else>При полном удалении запись исчезнет из фонотеки. Результат генерации не сохранится.</p>
        <p v-if="removeError" role="alert" class="music-warning">{{ removeError }}</p>
        <UiButton v-if="revisionId" variant="secondary" :disabled="busy" @click="removeTrack(true)">Убрать только из сценария</UiButton>
        <UiButton variant="danger" :disabled="busy" @click="removeTrack(false)">Удалить навсегда</UiButton>
        <UiButton variant="secondary" :disabled="busy" @click="confirmOpen = false">Отмена</UiButton>
      </div>
    </UiModal>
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
        <UiButton class="wide" type="submit" :loading="busy">{{ linking ? 'Сохранить привязку' : batch ? 'Сгенерировать комплект · ' + items.length : 'Сгенерировать' }}</UiButton>
      </form>
    </UiModal>
  </div>
</template>

<style scoped>
.music { display: grid; min-width: 0; grid-template-columns: minmax(0,1fr); gap: 16px; color: #172f42; container-type: inline-size; }
.music.standalone { max-width: 1120px; margin: 0 auto; }
.music h1,.music h2,.music p { margin: 0; }
.music p, .music small { line-height: 1.5; color: #516779; }
.music p { font-size: 14px; }
.music small { font-size: 13px; display: block; font-weight: 400; }
.music-head,.music-row,.music-actions,.track-bottom { display: flex; align-items: center; justify-content: space-between; gap: 10px 16px; flex-wrap: wrap; }
.music-head p,.music-plan p { margin-top: 6px; }
.music-head h1 { font-size: clamp(26px,3vw,34px); letter-spacing: -.03em; }
.music-tools { display: grid; grid-template-columns: 1.5fr 1fr auto; gap: 12px; }
.search { position: relative; min-width: 0; }
.search svg { position: absolute; top: 50%; left: 14px; transform: translateY(-50%); color: #516779; }
.music .search input { height: 100%; padding-left: 42px; }
.music :deep(.ui-button__label),.music .action,.state { display: inline-flex; align-items: center; justify-content: center; gap: 7px; }
.music .action { font: inherit; font-size: 14px; font-weight: 550; background: transparent; color: #38536a; border: 0; padding: 6px 0; cursor: pointer; min-height: 34px; text-decoration: none; }
.music .action:hover, .music .add,.music a { color: #066848; }
.music .action:hover { text-decoration: underline; }
.music .filter { border-radius: 10px; padding: 10px 16px; border: 1px solid #bfd2df; background: white; }
.music .filter[aria-pressed=true] { border-color: #08784f; background: #e8f7ed; color: #086146; }
.music-group,.music-card,.music-empty { display: grid; grid-template-columns: minmax(0,1fr); gap: 12px; min-width: 0; }
.music-card,.music-empty,.music-stage { border: 1px solid #d5e3eb; background: white; border-radius: 15px; padding: 16px 20px; }
.music-empty { justify-items: center; padding: 42px 18px; text-align: center; background: #f7fbfa; }
.music-stage { padding: 14px 18px; gap: 8px; }
.music-stage .music-card { border: 0; border-top: 1px solid #e1eaef; border-radius: 0; padding: 12px 0 0; gap: 6px; }
.stage-head,.music-track { display: flex; align-items: center; gap: 14px; overflow-wrap: anywhere; min-width: 0; }
.stage-head > div,.music-info { flex: 1; min-width: 0; }
.stage-head strong,.music-info strong { font-size: 16px; line-height: 1.4; }
.music-info { display: grid; gap: 4px; justify-items: start; }
.music-info a { font-size: 14px; }
.music-num,.music-play { display: grid; place-items: center; border-radius: 50%; width: 44px; height: 44px; flex: none; background: #08784f; color: white; border: 0; }
.music-num { background: #e6f5ee; color: #066344; width: 30px; height: 30px; font-weight: 600; font-size: 14px; }
.music-play { cursor: pointer; }
.music-play:hover { background: #055d3d; }
.music-play :deep(svg) { width: 20px; height: 20px; }
.duration { font-variant-numeric: tabular-nums; font-size: 14px; font-weight: 600; }
.music .music-star { min-width: 38px; height: 38px; border-radius: 50%; }
.music-star :deep(svg) { width: 21px; height: 21px; }
.music .music-star:hover { background: #f3f7fa; }
.music .music-star[aria-pressed=true] { color: #ad6d00; background: #fff5d8; }
.state { color: #285d93; font-size: 14px; font-weight: 600; }
.state.queued { color: #925b0a; }
.state.ready { color: #08784f; }
.music .failed,.music .music-warning { color: #9d271c; }
.track-bottom { padding-top: 10px; border-top: 1px solid #e2ebf0; }
.music-stage .track-bottom { border: none; padding-top: 2px; }
.music-actions { justify-content: flex-start; gap: 4px 18px; }
.music input { accent-color: #08784f; }
.music input[type=checkbox] { width: 18px; height: 18px; margin: 0; }
.music-card.active { border-color: #77b89f; }
.music .remove { min-width: 36px; height: 36px; border-radius: 50%; color: #647988; }
.music .remove:hover,.music .remove:focus-visible { color: #b3261e; background: #fff0ef; }
.music-star + .remove { margin-left: -10px; }
.removal { display: grid; gap: 12px; overflow-wrap: anywhere; }
.removal p { font-size: 15px; }
.music-form label { display: grid; min-width: 0; gap: 6px; }
@container (max-width: 690px) {
  .music-tools { grid-template-columns: minmax(0,1fr) auto; gap: 8px; }
  .search { grid-column: 1 / -1; }
  .music-track,.stage-head { gap: 8px; }
  .music-card,.music-stage { padding: 14px; }
  .music-info strong,.stage-head strong { font-size: 15px; }
  .music-play { width: 36px; height: 36px; }
  .music .action { font-size: 13px; }
  .music-actions { gap: 4px 13px; }
}
@container (max-width: 430px) {
  .stage-head { flex-wrap: wrap; }
  .stage-head > div { flex-basis: calc(100% - 40px); }
  .stage-head .add { margin-left: 38px; }
  .music-track { display: grid; grid-template-columns: auto auto minmax(0,1fr) auto auto; }
  .music-info { grid-row: 2; grid-column: 1 / -1; }
  .duration { grid-column: 3; justify-self: end; }
  .music-track:not(:has(.music-play)) { display: flex; flex-wrap: wrap; }
  .music-track:not(:has(.music-play)) .music-info { flex-basis: 60%; }
  .music .filter { padding: 8px; }
}
.music-form { display: grid; grid-template-columns: repeat(2,minmax(0,1fr)); gap: 16px; margin: 20px 0 0; }
.music .wide { grid-column: 1 / -1; }
.music-form label,.music-filter { font-size: 14px; font-weight: 600; }
.music select,.music-form input,.music textarea,.music-tools input { color: #193449; min-width: 0; width: 100%; border: 1px solid #bfd2df; border-radius: 10px; padding: 11px 12px; font-size: 15px; font-family: inherit; background: white; font-weight: 400; box-sizing: border-box; }
.music-form input[type=range] { height: 42px; margin: 0; padding: 0; }
@media(max-width: 620px) {
  .music-form { grid-template-columns: minmax(0,1fr); gap: 12px; }
}
</style>
