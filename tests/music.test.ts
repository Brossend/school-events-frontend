import { afterEach, describe, expect, it, vi } from 'vitest'
import { mount, flushPromises } from '@vue/test-utils'
import * as vue from 'vue'
import MusicWorkspace from '../app/components/features/music/MusicWorkspace.vue'
import UiButton from '../app/components/ui/UiButton.vue'
import { suggestTrack, durationLabel, variant, type Track } from '../app/utils/music'
import { createApiClient } from '../app/utils/api-client'

const stages = ['Приветствие', 'Игра', 'Финал'].map((title, i) => ({ id: 's'+i, title, duration_minutes: i ? 10 : 1, stage_type: 'main' }))
const version = { id: 'rev', title: 'Праздник', version: 1, scenario_id: 'event', stages }
const catalog = { versions: [version], purposes: ['Встреча','Игра','Финал'], styles: ['Акустика','Электроника','Классика'], moods: ['Радостное','Энергичное','Торжественное'], instruments: ['Гитара','Электропиано','Струнные'] }
afterEach(() => vi.unstubAllGlobals())

describe('Music', () => {
  it('prepares individual stage defaults and caps the duration', () => {
    const plan = stages.map(s => suggestTrack(version,s))
    expect(plan.map(t => t.purpose)).toEqual(['Встреча','Игра','Финал'])
    expect(plan.map(t => durationLabel(t.seconds))).toEqual(['1:00','5:00','5:00'])
    expect(plan.every(t => t.revision_id === 'rev')).toBe(true)
  })
  it('creates a new variant without changing its source or using a retired revision', () => {
    const t = { revision_id:'old', stage_id:'s0', title:'Встреча', settings:{ bpm: 80 } } as Track
    const copy = variant(t, [version])
    copy.bpm = 112
    expect(t.settings.bpm).toBe(80)
    expect(copy.revision_id).toBeNull()
    expect(copy.stage_id).toBeNull()
  })
  it('sends an edited stage plan together and only for the selected revision', async () => {
    for (const [name,fn] of Object.entries(vue)) vi.stubGlobal(name,fn)
    const request = vi.fn(async (method:string, path:string) => ({ data: method === 'post' ? { ids: ['1','2','3'] } : path === '/music/options' ? catalog : [] }))
    vi.stubGlobal('useAuthStore', () => ({tenant: {school_id:'school'}}))
    vi.stubGlobal('useApi', () => ({request}))
    const w = mount(MusicWorkspace, { props: { revisionId:'rev' }, global: { components: {UiButton}, stubs:{NuxtLink:true, UiModal:{template:'<div><slot /></div>'}} } })
    await flushPromises()
    expect(w.findAll('.music-stage')).toHaveLength(3)
    await w.get('.music-plan button').trigger('click')
    await w.get('form input[type=number]').setValue('25')
    await w.get('form').trigger('submit')
    await flushPromises()
    expect(request).toHaveBeenCalledWith('post','/music',expect.objectContaining({schoolId:'school',body:{tracks:stages.map((s,i)=>({...suggestTrack(version,s),seconds:i?300:25}))}}))
    w.unmount()
  })
  it('shows queue, progress, completion and failures at their stages without duplicate cards', async () => {
    vi.useFakeTimers({ toFake: ['setTimeout', 'clearTimeout'] })
    for (const [name,fn] of Object.entries(vue)) vi.stubGlobal(name,fn)
    const row = (i: number, status: Track['status'], id: string) => ({
      id, status, title: stages[i]!.title, settings: suggestTrack(version, stages[i]), revision_id: 'rev',
      stage_title: null, stage_id: stages[i]!.id, source: null, favorite: false, created_at: new Date().toISOString(),
    })
    let data = [row(0,'ready','old'), row(1,'queued','new'), row(2,'failed','bad'), { ...row(1,'ready','foreign'), revision_id: 'other' }]
    const request = vi.fn(async (_method:string, path:string) => ({ data: path === '/music/options' ? catalog : data }))
    vi.stubGlobal('useAuthStore', () => ({tenant: {school_id:'school'}}))
    vi.stubGlobal('useApi', () => ({request}))
    const w = mount(MusicWorkspace, { props: { revisionId:'rev' }, global: { components: {UiButton}, stubs:{NuxtLink:true, UiModal:true} } })
    try {
      await flushPromises()
      const stage = () => w.findAll('.music-stage')[1]!
      expect(w.findAll('.music-card')).toHaveLength(3)
      expect(stage().text()).toContain('В очереди')
      expect(stage().find('.add').exists()).toBe(false)
      expect(stage().find('.remove').exists()).toBe(true)
      expect(w.findAll('.music-stage')[2]!.text()).toContain('Повторить')
      data = [row(1,'composing','new'), row(1,'ready','old')]
      await vi.advanceTimersByTimeAsync(3100)
      expect(stage().text()).toContain('Генерируем музыку')
      expect(stage().text()).not.toContain('Новый вариант')
      data = [row(1,'ready','new'), row(1,'ready','old')]
      await vi.advanceTimersByTimeAsync(3100)
      expect(stage().findAll('.music-play')).toHaveLength(2)
      expect(stage().text()).toContain('Скачать MP3')
      expect(w.findAll('.music-stage')[0]!.text()).toContain('Настроить')
    } finally { w.unmount(); vi.useRealTimers() }
  })
  it.each([true, false])('confirms removal and separates unlinking from deletion (scenario %s)', async (scenario) => {
    for (const [name, fn] of Object.entries(vue)) vi.stubGlobal(name, fn)
    const track = { id: 'song', title: 'Вальс', status: 'ready', revision_id: 'rev', stage_id: 's0', settings: suggestTrack(version, stages[0]) }
    let removed = false
    const request = vi.fn(async (method: string, path: string) => {
      if (method !== 'get') removed = true
      return { data: path === '/music/options' ? catalog : removed ? [] : [track] }
    })
    vi.stubGlobal('useAuthStore', () => ({ tenant: { school_id: 'school' } }))
    vi.stubGlobal('useApi', () => ({ request }))
    const w = mount(MusicWorkspace, { props: scenario ? { revisionId: 'rev' } : {}, global: { components: { UiButton },
      stubs: { NuxtLink: true, UiModal: { props: ['modelValue'], template: '<div v-if="modelValue"><slot /></div>' } } } })
    await flushPromises()
    await w.get('.remove').trigger('click')
    expect(w.get('.removal').text()).toContain('Вальс')
    await w.get('.removal').findAll('button').at(-1)!.trigger('click')
    expect(removed).toBe(false)
    await w.get('.remove').trigger('click')
    expect(w.get('.removal').text().includes('Убрать только из сценария')).toBe(scenario)
    await w.get('.removal button').trigger('click')
    await flushPromises()
    expect(request).toHaveBeenCalledWith(scenario ? 'patch' : 'delete', '/music/{id}', expect.objectContaining({
      params: { id: 'song' }, schoolId: 'school', ...(scenario ? { body: { revision_id: null, stage_id: null } } : {}),
    }))
    expect(w.find('.music-card').exists()).toBe(false)
    w.unmount()
  })
  it('scopes MP3 and ZIP requests to the school and rejects JSON masquerading as audio', async () => {
    const fetch = vi.fn().mockResolvedValueOnce(new Response('bytes',{headers:{'Content-Type':'application/zip'}})).mockResolvedValueOnce(new Response('{}',{headers:{'Content-Type':'application/json'}}))
    const client = createApiClient({origin:'',getCookie:()=>'',getSchoolId:()=>'a',fetch})
    const signal = new AbortController().signal
    expect((await client.musicFile(['first','second'],true,'a',signal)).size).toBe(5)
    expect(fetch.mock.calls[0]![0]).toContain('ids%5B%5D=first&ids%5B%5D=second')
    expect(fetch.mock.calls[0]![1].headers['X-School-Id']).toBe('a')
    await expect(client.musicFile(['first'],false,'a',signal)).rejects.toThrow()
  })
})
