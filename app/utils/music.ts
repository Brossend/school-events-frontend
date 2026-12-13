import type { components } from '../types/openapi'

export type Track = components['schemas']['MusicTrack']
export type MusicInput = components['schemas']['MusicInput']
export type MusicOptions = components['schemas']['MusicOptions']
export type MusicVersion = MusicOptions['versions'][number]
export type MusicStage = MusicVersion['stages'][number]

export function durationLabel(seconds: number) {
  return Math.floor(seconds / 60) + ':' + String(seconds % 60).padStart(2, '0')
}

export function suggestTrack(version?: MusicVersion, stage?: MusicStage): MusicInput {
  const match = (pattern: RegExp) => pattern.test(stage?.title ?? '')
  const last = stage && (version?.stages.at(-1)?.id === stage.id || match(/итог|закрыти|рефлекси|финал/i))
  const first = stage && version?.stages[0]?.id === stage.id
  const game = stage && match(/игр|эстафет|викторин|разминк|квест|соревнов/i)
  const show = stage && match(/презентаци|выступлен|концерт|награжден/i)
  const purpose = last ? 'Финал' : game ? 'Игра' : show ? 'Выступление' : first ? 'Встреча' : 'Фон'
  return {
    revision_id: version?.id ?? null, stage_id: stage?.id ?? null,
    title: (stage?.title || version?.title || '').slice(0, 150),
    purpose, seconds: Math.max(15, Math.min(300, (stage?.duration_minutes ?? 1) * 60)),
    mood: last || show ? 'Торжественное' : game ? 'Энергичное' : first ? 'Радостное' : 'Спокойное',
    bpm: game ? 126 : first ? 104 : last || show ? 96 : 80,
    style: game ? 'Электроника' : first ? 'Акустика' : 'Классика',
    instrument: last || show ? 'Струнные' : game ? 'Электропиано' : first ? 'Гитара' : 'Фортепиано',
    wish: '',
  }
}

export function variant(track: Track, versions: MusicVersion[]): MusicInput {
  const version = versions.find(v => v.id === track.revision_id)
  return { ...track.settings, title: track.title, revision_id: version?.id ?? null, stage_id: version ? track.stage_id : null }
}
