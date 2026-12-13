<script setup lang="ts">
import { computed, onBeforeUnmount, onMounted, ref, watch } from 'vue'
import MusicIcon from './MusicIcon.vue'
import { durationLabel } from '~/utils/music'

const props = defineProps<{ src: string, title: string, seconds: number }>()
const emit = defineEmits<{ close: [], running: [value: boolean] }>()
const volume = defineModel<number>('volume', { required: true })
const audio = ref<HTMLAudioElement>()
const elapsed = ref(0), length = ref(props.seconds), loop = ref(false), hint = ref('')
const previousVolume = ref(0.8)
const time = (value: number) => durationLabel(Math.floor(value))
const progress = computed(() => Math.min(100, 100 * elapsed.value / length.value))
function seek(seconds: number) {
  if (audio.value && audio.value.readyState > 0) {
    audio.value.currentTime = Math.min(length.value, Math.max(0, seconds))
    elapsed.value = audio.value.currentTime
  }
}
function metadata() {
  const duration = audio.value?.duration
  if (duration && Number.isFinite(duration)) length.value = duration
}
function applyVolume() {
  if (!audio.value) return
  audio.value.volume = volume.value
  audio.value.muted = volume.value === 0
  if (volume.value) previousVolume.value = volume.value
}
async function toggle() {
  const el = audio.value
  if (!el) return
  if (!el.paused) { el.pause(); return }
  hint.value = ''
  if (el.ended) seek(0)
  try { await el.play() } catch (e) {
    if (e instanceof Error && e.name === 'AbortError') return
    hint.value = e instanceof Error && e.name === 'NotAllowedError' ? 'Нажмите кнопку воспроизведения.' : 'Не удалось воспроизвести запись. Попробуйте скачать MP3.'
  }
}
watch(volume, applyVolume)
onMounted(() => { applyVolume(); void toggle() })
onBeforeUnmount(() => audio.value?.pause())
defineExpose({ toggle, stop: () => audio.value?.pause() })
</script>

<template>
  <div class="deck" role="group" :aria-label="'Плеер — ' + title">
    <audio
ref="audio" :src="src" :loop="loop" preload="auto" @loadedmetadata="metadata" @durationchange="metadata"
      @playing="emit('running', true)" @pause="emit('running', false)" @ended="emit('running', false)"
      @timeupdate="elapsed = audio?.currentTime ?? 0" />
    <div class="timeline">
      <span>{{ time(elapsed) }}</span>
      <input
type="range" min="0" :max="length" step="0.1" :value="elapsed" aria-label="Позиция воспроизведения"
        :aria-valuetext="time(elapsed) + ' из ' + time(length)" :style="{ '--fill': progress + '%' }"
        @input="seek(($event.target as HTMLInputElement).valueAsNumber)">
      <span>{{ time(length) }}</span>
    </div>
    <div class="controls">
      <button type="button" aria-label="Назад на 10 секунд" title="Назад на 10 секунд" @click="seek(elapsed - 10)">−10</button>
      <button type="button" aria-label="Вперёд на 10 секунд" title="Вперёд на 10 секунд" @click="seek(elapsed + 10)">+10</button>
      <button type="button" aria-label="Повторять композицию" title="Повторять композицию" :aria-pressed="loop" @click="loop = !loop"><MusicIcon name="repeat" /></button>
      <button type="button" :aria-label="volume ? 'Выключить звук' : 'Включить звук'" @click="volume = volume ? 0 : previousVolume"><MusicIcon :name="volume ? 'volume' : 'muted'" /></button>
      <input v-model.number="volume" class="volume" type="range" min="0" max="1" step="0.01" aria-label="Громкость" :aria-valuetext="Math.round(volume * 100) + '%'" :style="{ '--fill': volume * 100 + '%' }">
      <button type="button" aria-label="Закрыть плеер" title="Закрыть плеер" @click="emit('close')"><MusicIcon name="close" /></button>
    </div>
    <span v-if="hint" role="status">{{ hint }}</span>
  </div>
</template>

<style scoped>
.deck { display: flex; align-items: center; flex-wrap: wrap; gap: 2px 14px; padding: 8px 12px; background: #eff8f5; color: #1d4d40; border-radius: 12px; font-size: 13px; font-weight: 550; font-variant-numeric: tabular-nums; }
audio { display: none; }
.timeline, .controls { display: flex; align-items: center; }
.timeline { flex: 1 1 240px; min-width: 0; gap: 10px; }
.controls { flex: 0 1 auto; gap: 2px; min-width: 0; }
button { display: inline-grid; place-items: center; min-width: 34px; min-height: 34px; padding: 0; background: transparent; color: inherit; border: 0; border-radius: 9px; font: inherit; cursor: pointer; }
button:hover { background: #dcefe7; }
button[aria-pressed=true] { color: white; background: #08784f; }
input[type=range] { --fill: 0%; min-width: 0; flex: 1; appearance: none; height: 32px; border: 0; padding: 0; margin: 0; cursor: pointer; background: linear-gradient(to right,#08784f var(--fill),#c5dfd6 var(--fill)) center / 100% 5px no-repeat; }
input.volume { width: 76px; flex: 0 1 76px; margin: 0 6px; }
input::-webkit-slider-thumb { appearance: none; width: 14px; height: 14px; border-radius: 50%; background: #08784f; box-shadow: 0 0 0 2px white; }
input::-moz-range-thumb { background: #08784f; border: 2px solid white; border-radius: 50%; }
@container (max-width: 610px) {
  .timeline,.controls { flex-basis: 100%; justify-content: space-between; }
  .deck { padding: 6px 8px; }
  input.volume { flex: 1; width: 30px; }
}
</style>
