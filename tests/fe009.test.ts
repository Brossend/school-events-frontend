import { afterEach, describe, expect, it, vi } from 'vitest'
import { mount } from '@vue/test-utils'
import type { RegistryServices } from '../app/types/registry'
import { createRegistryController, registryMarkerKey } from '../app/utils/registry-controller'
import { registryDefaults, parseRegistryPage, parseRegistryDetail, registryQuery, registryStatus } from '../app/utils/registry'
import { registryContext, registryDetail, registryEntry, registryIds, registryPage } from './fixtures/fe009'
import { ApiError } from '../app/utils/api-error'
import { createApiClient } from '../app/utils/api-client'
import { createExportController } from '../app/utils/export-controller'
import { exportContext, exportJob, exportSnapshot, exportIds } from './fixtures/fe008'
import type { ExportServices } from '../app/types/exports'
import RegistryCard from '../app/components/features/registry/RegistryCard.vue'
import RegistryFilters from '../app/components/features/registry/RegistryFilters.vue'
import RegistryWorkspace from '../app/components/features/registry/RegistryWorkspace.vue'
import RegistryActionDialog from '../app/components/features/registry/RegistryActionDialog.vue'
import UiButton from '../app/components/ui/UiButton.vue'
import UiAlert from '../app/components/ui/UiAlert.vue'
import UiBadge from '../app/components/ui/UiBadge.vue'
import UiState from '../app/components/ui/UiState.vue'
import UiCard from '../app/components/ui/UiCard.vue'
import UiPagination from '../app/components/ui/UiPagination.vue'
function storage(){const map=new Map<string,string>();return {map,getItem:(k:string)=>map.get(k)??null,setItem:(k:string,v:string)=>{map.set(k,v)},removeItem:(k:string)=>{map.delete(k)}}}
function setup(){const ctx=registryContext(),store=storage(),detail=registryDetail();let page=registryPage();const service:RegistryServices={list:vi.fn(async()=>structuredClone(page)),detail:vi.fn(async()=>structuredClone(detail)),mutate:vi.fn(async(_id,action)=>{if(action!=='delete')detail.is_archived=action==='archive'})};const c=createRegistryController(service,()=>ctx,store,200);return {c,ctx,store,detail,service,setPage:(v:ReturnType<typeof registryPage>)=>{page=v}}}
const global={components:{UiButton,UiAlert,UiBadge,UiState,UiCard,UiPagination,RegistryCard,RegistryFilters,RegistryActionDialog},stubs:{NuxtLink:{props:['to'],template:'<a :href="to"><slot/></a>'},UiModal:{props:['modelValue','title'],template:'<section v-if="modelValue" role="dialog"><h2>{{title}}</h2><slot/></section>'}}}
afterEach(()=>{vi.useRealTimers();vi.unstubAllGlobals()})
describe('FE009 registry data and transport',()=>{
 it('parses current revision and server pagination without inventing signoff validity',()=>{const page=registryPage();page.data[0]!.status='completed';expect(parseRegistryPage(page)).toEqual(page);expect(registryStatus(page.data[0]!)).toBe('Есть запись подтверждения');expect(registryStatus(page.data[0]!)).not.toContain('допущен')})
 it('accepts an empty list',()=>{const p=registryPage();p.data=[];p.meta={current_page:1,last_page:1,total:0,per_page:6};expect(parseRegistryPage(p).data).toEqual([])})
 it.each(['revision','status','meta','duplicates'] as const)('rejects invalid %s',kind=>{const p=registryPage();if(kind==='revision')p.data[0]!.current_revision!.id=registryIds.two;if(kind==='status')p.data[0]!.status='archived';if(kind==='meta')p.meta.per_page=0;if(kind==='duplicates')p.data.push(p.data[0]!);expect(()=>parseRegistryPage(p)).toThrow()})
 it('rejects another school or scenario in detail',()=>{expect(()=>parseRegistryDetail({data:{...registryDetail(),current_revision:null}},registryIds.two,registryIds.one)).toThrow()})
 it('uses confirmed server filters and never filters just the loaded page',async()=>{const fetch=vi.fn(async()=>new Response(JSON.stringify(registryPage()),{headers:{'Content-Type':'application/json'}})),api=createApiClient({origin:'http://localhost:8001',getSchoolId:()=>registryIds.school,getCookie:()=>'',fetch});const q=registryQuery({...registryDefaults(),q:'Мастерская',view:'archived',page:2});await api.request('get','/scenarios',{query:q});const url=new URL(String(fetch.mock.calls[0]![0]));expect(url.searchParams.get('q')).toBe('Мастерская');expect(url.searchParams.get('is_archived')).toBe('true');expect([...url.searchParams.keys()].sort()).toEqual(['is_archived','page','per_page','q','sort']);expect(new Headers((fetch.mock.calls[0]![1] as RequestInit).headers).get('X-School-Id')).toBe(registryIds.school)})
 it('paginates through server and resets page on filters',async()=>{const{c,service}=setup();await c.setQuery({page:2});expect(service.list).toHaveBeenLastCalledWith(expect.objectContaining({page:2}),expect.any(AbortSignal));await c.setQuery({q:'Новый поиск'});expect(c.query.value.page).toBe(1);expect(service.list).toHaveBeenLastCalledWith(expect.objectContaining({page:1,q:'Новый поиск'}),expect.any(AbortSignal));c.reset()})
 it('clamps a now-empty last page after mutation using another GET',async()=>{const{c,service}=setup();vi.mocked(service.list).mockResolvedValueOnce({data:[],meta:{current_page:2,last_page:1,total:1,per_page:6}}).mockResolvedValueOnce(registryPage());await c.setQuery({page:2});expect(service.list).toHaveBeenCalledTimes(2);expect(c.query.value.page).toBe(1);c.reset()})
 it('retains the current list during a refresh and discards late reads from another school', async () => {
  const { c, service, ctx } = setup()
  await c.refresh()
  const current = c.page.value
  let release!: (value: ReturnType<typeof registryPage>) => void
  let signal!: AbortSignal
  vi.mocked(service.list).mockImplementationOnce((_query, active) => {
   signal = active
   return new Promise(resolve => { release = resolve })
  })

  const pending = c.refresh()
  expect(c.page.value).toBe(current)
  ctx.school = registryIds.two
  const anotherSchool = c.refresh()
  expect(c.page.value).toBeNull()

  release(registryPage())
  await pending
  expect(signal.aborted).toBe(true)
  await anotherSchool
  expect(c.page.value).not.toBe(current)
  c.reset()
 })
})
describe('FE009 safe mutations',()=>{
 it.each(['archive','restore','delete'] as const)('requires explicit confirmation for %s and rereads before send',async action=>{const{c,service,detail,store}=setup();detail.is_archived=action==='restore';await c.prepare(registryEntry(),action);expect(service.mutate).not.toHaveBeenCalled();expect(c.dialog.value?.phase).toBe('confirm');await c.confirm();expect(service.detail).toHaveBeenCalledTimes(2);expect(service.mutate).toHaveBeenCalledWith(registryIds.one,action,expect.any(AbortSignal));expect(c.dialog.value?.phase).toBe('done');expect(store.map.size).toBe(0);expect(service.list).toHaveBeenCalledTimes(1);c.reset()})
 it('restore keeps blocked provenance status and does not invoke verification/signoff',async()=>{const{c,service,detail}=setup();detail.is_archived=true;await c.prepare(registryEntry(),'restore');await c.confirm();expect(c.page.value?.data[0]?.moderation_status).toBe('verification_blocked');expect(service.mutate).toHaveBeenCalledTimes(1);expect(c.dialog.value?.message).toContain('автоматически не обновлялись');c.reset()})
 it('blocks obvious signoff before DELETE',async()=>{const{c,detail,service}=setup();detail.hasCurrentSignoff=true;await c.prepare(registryEntry(),'delete');await c.confirm();expect(c.dialog.value?.phase).toBe('blocked');expect(service.mutate).not.toHaveBeenCalled();c.reset()})
 it('uses final server 409 for a signed historical revision that GET does not expose',async()=>{const{c,service}=setup();vi.mocked(service.mutate).mockRejectedValue(new ApiError(409,'CANNOT_DELETE_SIGNED_OFF_SCENARIO','Удаление запрещено: есть подтверждение другой ревизии.'));await c.prepare(registryEntry(),'delete');await c.confirm();expect(c.dialog.value?.phase).toBe('blocked');expect(c.dialog.value?.error).toMatchObject({status:409});c.reset()})
 it.each([403,404,409])('shows confirmed mutation refusal %s without automatic retry',async status=>{const{c,service,store}=setup();vi.mocked(service.mutate).mockRejectedValue(new ApiError(status,'REFUSED','Действие запрещено'));await c.prepare(registryEntry(),'archive');await c.confirm();await c.confirm();expect(service.mutate).toHaveBeenCalledTimes(1);expect(c.dialog.value?.phase).toBe('blocked');expect(store.map.size).toBe(0);c.reset()})
 it('does not mutate a foreign scenario when preflight is forbidden',async()=>{const{c,service}=setup();vi.mocked(service.detail).mockRejectedValue(new ApiError(403,'FORBIDDEN_AUTHOR_ACCESS','Чужой сценарий'));await c.prepare(registryEntry(),'delete');await c.confirm();expect(service.mutate).not.toHaveBeenCalled();c.reset()})
 it('denies a system role without selected school membership locally',async()=>{const{c,ctx,service}=setup();ctx.role='';ctx.school='';await c.prepare(registryEntry(),'archive');await c.confirm();expect(service.mutate).not.toHaveBeenCalled();expect(c.dialog.value?.phase).toBe('blocked');c.reset()})
 it('refreshes a stale card when the requested archive already happened',async()=>{const{c,detail,service}=setup();detail.is_archived=true;await c.prepare(registryEntry(),'archive');expect(c.dialog.value?.phase).toBe('done');expect(service.mutate).not.toHaveBeenCalled();expect(service.list).toHaveBeenCalledTimes(1);c.reset()})
 it('rechecks signoff immediately before DELETE',async()=>{const{c,detail,service}=setup();await c.prepare(registryEntry(),'delete');detail.hasCurrentSignoff=true;await c.confirm();expect(c.dialog.value?.phase).toBe('blocked');expect(service.mutate).not.toHaveBeenCalled();c.reset()})
 it('blocks double submit',async()=>{const{c,service}=setup();await c.prepare(registryEntry(),'archive');let resolve!:()=>void;vi.mocked(service.mutate).mockImplementation(()=>new Promise(r=>{resolve=r}));const p=c.confirm();for(let i=0;i<5;i++)await Promise.resolve();await c.confirm();expect(service.mutate).toHaveBeenCalledTimes(1);resolve();await p;c.reset()})
 it.each([0,408,500])('keeps unknown HTTP %s and requires safe read before another confirmation',async status=>{const{c,service,store,ctx}=setup();vi.mocked(service.mutate).mockRejectedValueOnce(new ApiError(status,'UNKNOWN','Потерян ответ'));await c.prepare(registryEntry(),'archive');await c.confirm();expect(c.dialog.value?.phase).toBe('uncertain');const receipt=JSON.parse(store.getItem(registryMarkerKey(ctx,registryIds.one))!);expect(Object.keys(receipt).sort()).toEqual(['action','id','school','sentAt','user']);c.close();await c.prepare(registryEntry(),'delete');expect(c.dialog.value?.action).toBe('archive');expect(c.dialog.value?.phase).toBe('uncertain');await c.confirm();expect(service.mutate).toHaveBeenCalledTimes(1);await c.reconcile();expect(c.dialog.value?.phase).toBe('reconciled');await c.confirm();expect(service.mutate).toHaveBeenCalledTimes(1);await c.prepareAgain();expect(c.dialog.value?.phase).toBe('confirm');c.reset()})
 it('recovers unknown delete through 404 without claiming physical deletion',async()=>{const{c,service}=setup();vi.mocked(service.mutate).mockRejectedValue(new ApiError(0,'NETWORK','Нет ответа'));await c.prepare(registryEntry(),'delete');await c.confirm();vi.mocked(service.detail).mockRejectedValue(new ApiError(404,'SCENARIO_NOT_FOUND','Не найден'));await c.reconcile();expect(c.dialog.value?.phase).toBe('done');expect(c.dialog.value?.message).toContain('Физическое удаление');expect(service.mutate).toHaveBeenCalledTimes(1);c.reset()})
 it('keeps unknown result when reconciliation is denied',async()=>{const{c,service}=setup();vi.mocked(service.mutate).mockRejectedValue(new ApiError(500,'SERVER','Ошибка'));await c.prepare(registryEntry(),'delete');await c.confirm();vi.mocked(service.detail).mockRejectedValue(new ApiError(403,'ACCESS','Нет доступа'));await c.reconcile();await c.prepareAgain();expect(c.dialog.value?.phase).toBe('uncertain');expect(service.mutate).toHaveBeenCalledTimes(1);c.reset()})
 it('resolves completed archive by GET without another POST',async()=>{const{c,detail,service}=setup();vi.mocked(service.mutate).mockRejectedValue(new ApiError(0,'LOST','Нет ответа'));await c.prepare(registryEntry(),'archive');await c.confirm();detail.is_archived=true;await c.reconcile();expect(c.dialog.value?.phase).toBe('done');expect(service.mutate).toHaveBeenCalledTimes(1);c.reset()})
 it.each(['school','user','role','authenticated'] as const)('cancels and excludes mutation response after %s changes',async field=>{const{c,ctx,service,store}=setup();await c.prepare(registryEntry(),'delete');let resolve!:()=>void;let signal!:AbortSignal;vi.mocked(service.mutate).mockImplementation((_id,_action,s)=>{signal=s;return new Promise(r=>{resolve=r})});const p=c.confirm();for(let i=0;i<5;i++)await Promise.resolve();if(field==='authenticated')ctx.authenticated=false;else ctx[field]=registryIds.two;c.reset();resolve();await p;expect(signal.aborted).toBe(true);expect(c.dialog.value).toBeNull();expect(c.page.value).toBeNull();expect(store.map.size).toBe(1)})
 it('does not clobber a reopened dialog from a late failure in a reset epoch',async()=>{const{c,service}=setup();await c.prepare(registryEntry(),'delete');let reject!:(e:Error)=>void;vi.mocked(service.mutate).mockImplementation(()=>new Promise((_,r)=>{reject=r}));const p=c.confirm();for(let i=0;i<5;i++)await Promise.resolve();c.reset();await c.prepare(registryEntry(),'delete');const before=c.dialog.value;reject(new Error('late'));await p;expect(c.dialog.value).toBe(before);expect(c.dialog.value?.phase).toBe('uncertain');c.reset()})
 it('does not send when school changes during final preflight',async()=>{const{c,ctx,service}=setup();await c.prepare(registryEntry(),'delete');let resolve!:(v:ReturnType<typeof registryDetail>)=>void;vi.mocked(service.detail).mockImplementation(()=>new Promise(r=>{resolve=r}));const p=c.confirm();ctx.school=registryIds.two;c.reset();resolve(registryDetail());await p;expect(service.mutate).not.toHaveBeenCalled()})
 it('retains marker after operation timeout once POST was attempted',async()=>{vi.useFakeTimers();const{c,service}=setup();await c.prepare(registryEntry(),'archive');vi.mocked(service.mutate).mockImplementation((_id,_a,s)=>new Promise((_,r)=>s.addEventListener('abort',()=>r(new DOMException('Aborted','AbortError')))));const p=c.confirm();await vi.advanceTimersByTimeAsync(201);await p;expect(c.dialog.value?.phase).toBe('uncertain');c.reset()})
 it('blocks storage failure before sending and still allows list reads',async()=>{const{ctx,service}=setup();const c=createRegistryController(service,()=>ctx,{getItem:()=>null,setItem:()=>{throw new Error('blocked')},removeItem:()=>{}});await c.refresh();await c.prepare(registryEntry(),'archive');await c.confirm();expect(service.mutate).not.toHaveBeenCalled();expect(c.page.value).not.toBeNull();c.reset()})
})
describe('FE009 UI',()=>{
 it('closes the scenario menu only on an outside click', async () => {
   const w = mount(RegistryCard, { props: { entry: registryEntry() }, global, attachTo: document.body })
   const menu = w.get('details')
   const element = menu.element as HTMLDetailsElement
   element.open = true
   await menu.trigger('toggle')
   await w.get('nav').trigger('click')
   expect(element.open).toBe(true)
   await w.get('h2').trigger('click')
   expect(element.open).toBe(false)
   w.unmount()
 })
 it('links to view, editor, and existing export dialog',()=>{const w=mount(RegistryCard,{props:{entry:registryEntry(),mutations:true},global});const links=w.findAll('a').map(a=>a.attributes('href'));expect(links).toContain(`/scenarios/${registryIds.one}`);expect(links).toContain(`/scenarios/${registryIds.one}/edit`);expect(links).toContain(`/scenarios/${registryIds.one}?export=1`);w.unmount()})
 it('shows archive restore, never a deleted-item restoration',()=>{const item=registryEntry();item.is_archived=true;item.status='archived';const w=mount(RegistryCard,{props:{entry:item,mutations:true},global});expect(w.text()).toContain('Восстановить');expect(w.text()).not.toContain('Восстановить удалённый');w.unmount()})
 it('renders empty, loading and error lists',()=>{for(const state of['empty','loading','error']){const p=registryPage();p.data=[];const w=mount(RegistryWorkspace,{props:{query:registryDefaults(),page:state==='loading'?null:p,dialog:null,loading:state==='loading',error:state==='error'?new Error('Недоступно'):null},global});expect(w.text()).toContain(state==='empty'?'Сценариев пока нет':state==='loading'?'Загружаем сценарии':'Список недоступен');w.unmount()}})
 it('emits the search query and omits the scope notice and invented tab totals',async()=>{
  const w=mount(RegistryFilters,{props:{query:registryDefaults()},global})
  await w.get('input[type="search"]').setValue('Выставка')
  await w.get('form').trigger('submit')
  expect(w.emitted('change')).toEqual([[{q:'Выставка'}]])
  expect(w.text()).not.toContain('применяются сервером')
  expect(w.text()).not.toContain('Все · 6')
  w.unmount()
 })
 it('distinguishes deletion from archive and blocks denied action',()=>{const w=mount(RegistryActionDialog,{props:{dialog:{id:registryIds.one,title:registryEntry().title,action:'delete',phase:'blocked',message:'Есть подтверждение педагога. Удаление запрещено.'}},global});expect(w.text()).toContain('не архивирование');expect(w.findAll('button').some(b=>b.text()==='Удалить сценарий')).toBe(false);w.unmount()})
})
describe('FE009 P2 export download classification',()=>{
 function exportSetup(){const snapshot=exportSnapshot(),save=vi.fn(),service:ExportServices={snapshot:async()=>snapshot,history:async()=>snapshot.history,job:async()=>exportJob('ready'),create:async()=>exportIds.pdf,download:vi.fn()};const c=createExportController(service,exportContext,{getItem:()=>null,setItem:()=>{}},save);return {c,service,snapshot,save}}
 it.each([0,408,500])('does not call a temporary HTTP %s refusal a revoked artifact',async status=>{const{c,service}=exportSetup();vi.mocked(service.download).mockRejectedValue(new ApiError(status,'DOWNLOAD_ERROR','Нет ответа'));await c.open();await c.download(exportIds.pdf);expect(c.history.value[0]!.is_downloadable).toBe(true);c.reset()})
 it.each([new DOMException('Aborted','AbortError'),new Error('Контрольная сумма не совпала'),new ApiError(500,'CHECKSUM_MISMATCH','Повреждён файл')])('preserves availability for abort/integrity errors (%s)',async error=>{const{c,service,save}=exportSetup();vi.mocked(service.download).mockRejectedValue(error);await c.open();await c.download(exportIds.pdf);expect(c.history.value[0]!.is_downloadable).toBe(true);expect(save).not.toHaveBeenCalled();c.reset()})
 it.each([401,403,404,409,410])('disables download on confirmed server refusal %s',async status=>{const{c,service}=exportSetup();vi.mocked(service.download).mockRejectedValue(new ApiError(status,'REFUSED','Сервер запретил скачивание'));await c.open();await c.download(exportIds.pdf);expect(c.history.value[0]!.is_downloadable).toBe(false);c.reset()})
 it('still honors real is_downloadable=false on history refresh',async()=>{const{c,snapshot,service}=exportSetup();await c.open();snapshot.history[0]!.is_downloadable=false;await c.download(exportIds.pdf);expect(service.download).not.toHaveBeenCalled();expect(c.history.value[0]!.is_downloadable).toBe(false);c.reset()})
})
