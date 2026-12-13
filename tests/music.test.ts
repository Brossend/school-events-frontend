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
