import { afterEach, describe, expect, it, vi } from 'vitest'
import { mount } from '@vue/test-utils'
import { ref } from 'vue'
import { editorDoc, verification, authorId } from './fixtures/fe007'
import { ids } from './fixtures/fe006'
import type { EditorContext, EditorServices, TeacherChecklist } from '../app/types/editor'
import { blankChecklist, clone, createScenarioEditor, editable, mayEdit, parseVerification, signoffBlock } from '../app/utils/scenario-editor'
import { ApiError, toApiError } from '../app/utils/api-error'
import { useScenarioEditorApi } from '../app/composables/useScenarioEditorApi'
import TeacherSignoffForm from '../app/components/features/scenarios/TeacherSignoffForm.vue'
import ScenarioEditFields from '../app/components/features/scenarios/ScenarioEditFields.vue'
import RevisionFields from '../app/components/features/scenarios/RevisionFields.vue'
import RevisionModeration from '../app/components/features/scenarios/RevisionModeration.vue'
import UiField from '../app/components/ui/UiField.vue'
import UiTextarea from '../app/components/ui/UiTextarea.vue'
import UiSelect from '../app/components/ui/UiSelect.vue'
import UiButton from '../app/components/ui/UiButton.vue'
import UiAlert from '../app/components/ui/UiAlert.vue'
import UiCard from '../app/components/ui/UiCard.vue'
import UiBadge from '../app/components/ui/UiBadge.vue'
const global={components:{UiField,UiTextarea,UiSelect,UiButton,UiAlert,UiCard,UiBadge,RevisionFields}}
const checked=():TeacherChecklist=>({...blankChecklist(),safety_checked:true,timing_fit:true,cultural_context_approved:true})
function setup(){let server=editorDoc();const ctx:EditorContext={user:authorId,school:ids.school,scenario:ids.scenario,role:'teacher'};const v=ref(verification());const service:EditorServices={load:vi.fn(async()=>clone(server)),revision:vi.fn(async()=>{const d=editorDoc();d.revision.is_current=false;return d}),checks:vi.fn(async()=>clone(v.value)),patch:vi.fn(async(doc,body)=>{server=clone(doc);server.lock++;server.revision={...server.revision,id:ids.nextKey,version_number:2,concept:body.concept,pedagogical_goal:body.pedagogical_goal,content_payload:{...server.revision.content_payload,...body}};server.scenario={...server.scenario,current_revision_id:ids.nextKey,revision:server.revision};server.signoff=null;return {}}),verify:vi.fn(async()=>v.value.id!),signoff:vi.fn(async()=>{server.signoff={id:ids.key,confirmed_at:'2026-10-26',teacher_notes:'',is_confirmed:true,user:{id:authorId,name:'Педагог'}};return {}})};const e=createScenarioEditor(service,()=>ctx,{interval:100,maxWait:1000,requestTimeout:200});return {e,service,ctx,v,change:()=>{server.lock++;server.revision.id=ids.nextKey;server.scenario.current_revision_id=ids.nextKey}}}
afterEach(()=>{vi.useRealTimers();vi.unstubAllGlobals()})
describe('FE007 immutable editor and context',()=>{
 it('loads current revision and copies only supported fields',async()=>{const {e}=setup();await e.load();expect(e.document.value?.lock).toBe(7);expect(Object.keys(e.draft.value!)).toEqual(['concept','pedagogical_goal','pedagogical_tasks','stages','materials']);e.reset()})
 it('saves all fields as N+1 using a distinct optimistic lock',async()=>{const {e,service}=setup();await e.load();const original=clone(e.document.value!);e.draft.value!.concept+=' Изменённый замысел.';e.draft.value!.pedagogical_goal+=' Новая цель.';e.draft.value!.pedagogical_tasks.personal=['Уточнённая личностная задача'];e.draft.value!.stages[0]!.teacher_actions='Новая инструкция педагога для начала.';e.draft.value!.materials.handouts=[];await e.save();expect(service.patch).toHaveBeenCalledTimes(1);expect(vi.mocked(service.patch).mock.calls[0]![0].lock).toBe(7);expect(e.document.value?.revision.version_number).toBe(2);expect(original.revision.version_number).toBe(1);expect(e.dirty.value).toBe(false);expect(e.readyRun.value).toBeNull();expect(e.document.value?.signoff).toBeNull();e.reset()})
 it.each([409,422])('keeps draft on HTTP %s without retry',async(status)=>{const{e,service}=setup();await e.load();e.draft.value!.concept+=' Моя редакция';vi.mocked(service.patch).mockRejectedValue(new ApiError(status,'TEST','Ошибка'));await e.save();expect(e.draft.value?.concept).toContain('Моя редакция');expect(e.dirty.value).toBe(true);expect(service.patch).toHaveBeenCalledTimes(1);expect(e.conflict.value).toBe(status===409);e.reset()})
 it('preflights a competing revision and offers comparison without PATCH',async()=>{const{e,service,change}=setup();await e.load();e.draft.value!.concept+=' Моя правка';change();await e.save();expect(service.patch).not.toHaveBeenCalled();expect(e.latest.value?.lock).toBe(8);expect(e.draft.value!.concept).toContain('Моя правка');e.acceptLatest();expect(e.dirty.value).toBe(false);e.reset()})
 it('blocks duplicate mutation while the first is pending',async()=>{const{e,service}=setup();await e.load();e.draft.value!.concept+=' Правка';let resolve!:()=>void;vi.mocked(service.patch).mockImplementation(()=>new Promise(r=>{resolve=()=>r({})}));const first=e.save();await Promise.resolve();await Promise.resolve();await e.save();expect(service.patch).toHaveBeenCalledTimes(1);resolve();await first;e.reset()})
 it.each([0,408,500])('unknown PATCH %s blocks subsequent mutation',async(status)=>{const{e,service}=setup();await e.load();e.draft.value!.concept+=' Правка';vi.mocked(service.patch).mockRejectedValue(new ApiError(status,'UNKNOWN','Неизвестно'));await e.save();await e.save();expect(service.patch).toHaveBeenCalledTimes(1);expect(e.uncertain.value).toBe('save');e.reset()})
 it('retains the unknown mutation guard after its own abort deadline',async()=>{vi.useFakeTimers();const{e,service}=setup();await e.load();e.draft.value!.concept+=' Правка';vi.mocked(service.patch).mockImplementation((_doc,_body,signal)=>new Promise((_,reject)=>signal.addEventListener('abort',()=>reject(new DOMException('Aborted','AbortError')))));const pending=e.save();await vi.advanceTimersByTimeAsync(201);await pending;expect(e.uncertain.value).toBe('save');await e.save();expect(service.patch).toHaveBeenCalledTimes(1);expect(e.draft.value?.concept).toContain('Правка');e.reset()})
 it.each(['school','user','scenario'] as const)('clears and ignores a late response after %s changes',async(field)=>{const{e,service,ctx}=setup();let resolve!:(d:ReturnType<typeof editorDoc>)=>void;let signal!:AbortSignal;vi.mocked(service.load).mockImplementation(s=>{signal=s;return new Promise(r=>{resolve=r})});const p=e.load();ctx[field]='other';e.reset();resolve(editorDoc());await p;expect(signal.aborted).toBe(true);expect(e.document.value).toBeNull();expect(e.draft.value).toBeNull();expect(e.confirmed.value).toBe(false)})
 it('saves an explicitly selected earlier version after checking its identity and lock',async()=>{
   const {e,service}=setup()
   const source=editorDoc()
   source.revision.is_current=false
   source.scenario.current_revision_id=ids.nextKey
   source.scenario.versions=[{id:source.revision.id,number:1,parent:null,confirmed:false,updated_at:null}]
   vi.mocked(service.revision).mockResolvedValue(source)
   await e.load(1)
   expect(e.canEdit.value).toBe(true)
   e.draft.value!.concept+=' Изменения'
   await e.save('new')
   expect(service.patch).toHaveBeenCalledWith(expect.objectContaining({lock:source.lock}),expect.objectContaining({save_mode:'new'}),expect.any(AbortSignal))
   expect(e.savedVersion.value).toBe(2)
   e.reset()
 })
 it('keeps unlisted historical snapshots read-only',async()=>{const{e,service}=setup();const current=editorDoc();current.revision.version_number=2;vi.mocked(service.load).mockResolvedValue(current);await e.load();await e.history(1);expect(service.revision).toHaveBeenCalledWith(1,expect.any(AbortSignal));expect(e.canEdit.value).toBe(false);await e.save();expect(service.patch).not.toHaveBeenCalled();expect(e.document.value!.revision.version_number).toBe(1);e.reset()})
 it('requires school role even when system role could read',()=>{const d=editorDoc();expect(mayEdit(d,{user:authorId,school:ids.school,scenario:ids.scenario,role:'none'})).toBe(false);expect(mayEdit(d,{user:'other',school:ids.school,scenario:ids.scenario,role:'teacher'})).toBe(false);expect(mayEdit(d,{user:authorId,school:'foreign',scenario:ids.scenario,role:'school_admin'})).toBe(false)})
})
describe('FE007 moderation and provenance gate',()=>{
 it('updates displayed moderation after polling without using the previous revision status',async()=>{const{e,v}=setup();v.value=verification('running');await e.load();expect(e.document.value?.revision.moderation_status).toBe('running');v.value=verification('passed');await e.refreshChecks();await Promise.resolve();await Promise.resolve();expect(e.document.value?.revision.moderation_status).toBe('verification_passed');e.reset()})
 it.each(['pending_verification','running','passed','passed_with_warnings','blocked','failed_engine'] as const)('parses real %s',status=>{const v=verification(status);expect(parseVerification({data:{verification_run_id:v.id,status,p0_violations_count:v.p0,p1_violations_count:v.p1,findings:v.findings}}).status).toBe(status)})
 it('allows teacher confirmation with existing checks and no AI response', async () => {
  const { service, ctx } = setup()
  const e = createScenarioEditor(service, () => ctx, { autoReady: true })
  await e.load()
  expect(e.block.value).toContain('три пункта')
  e.checklist.value = checked()
  await e.signoff()
  expect(service.verify).not.toHaveBeenCalled()
  expect(service.signoff).toHaveBeenCalledOnce()
  e.reset()
 })
 it('requires explicit reverification and three manually checked flags',async()=>{const{e,service}=setup();await e.load();e.checklist.value=checked();expect(e.block.value).toContain('Обновите состояние');await e.signoff();expect(service.signoff).not.toHaveBeenCalled();await e.verify();expect(e.checklist.value.safety_checked).toBe(false);e.checklist.value=checked();await e.signoff();expect(service.signoff).toHaveBeenCalledTimes(1);expect(e.confirmed.value).toBe(true);e.reset()})
 it.each(['safety_checked','timing_fit','cultural_context_approved'] as const)('blocks sign-off missing %s',field=>{const c=checked();c[field]=false;expect(signoffBlock(editorDoc(),verification(),ids.run,false,c)).toContain('три')})
 it('requires P1 acknowledgment',()=>{expect(signoffBlock(editorDoc(),verification('passed_with_warnings'),ids.run,false,checked())).toContain('предупреждениями');expect(signoffBlock(editorDoc(),verification('passed_with_warnings'),ids.run,false,{...checked(),warnings_acknowledged:true})).toBe('')})
 it.each(['blocked','failed_engine','running','pending_verification'] as const)('blocks signoff for %s',status=>{expect(signoffBlock(editorDoc(),verification(status),ids.run,false,checked())).not.toBe('')})
 it.each(['MODERATION_REVERIFICATION_REQUIRED','MODERATION_BLOCKED_P0'])('handles %s after evidence changed without claiming validity',async code=>{const{e,service}=setup();await e.load();await e.verify();e.checklist.value=checked();vi.mocked(service.signoff).mockRejectedValue(new ApiError(422,code,'Доказательства изменились'));await e.signoff();expect(e.readyRun.value).toBeNull();expect(e.confirmed.value).toBe(false);expect(e.error.value).toMatchObject({code});e.reset()})
 it('never retries unknown verify POST; GET recovery stays separate',async()=>{const{e,service}=setup();await e.load();vi.mocked(service.verify).mockRejectedValue(new ApiError(408,'UNKNOWN','Неизвестно'));await e.verify();await e.verify();expect(service.verify).toHaveBeenCalledTimes(1);await e.refreshChecks();expect(service.checks).toHaveBeenCalled();expect(service.verify).toHaveBeenCalledTimes(1);e.reset()})
 it('polls running sequentially and stops at terminal',async()=>{vi.useFakeTimers();const{e,service,v}=setup();v.value=verification('running');await e.load();await vi.advanceTimersByTimeAsync(100);expect(service.checks).toHaveBeenCalledTimes(2);v.value=verification('passed');await vi.advanceTimersByTimeAsync(100);const n=vi.mocked(service.checks).mock.calls.length;await vi.advanceTimersByTimeAsync(800);expect(service.checks).toHaveBeenCalledTimes(n);e.reset()})
 it('pauses hidden tabs and resumes GET without POST',async()=>{vi.useFakeTimers();const{e,service,v}=setup();v.value=verification('running');await e.load();e.setVisible(false);await vi.advanceTimersByTimeAsync(500);expect(service.checks).toHaveBeenCalledTimes(1);e.setVisible(true);await Promise.resolve();expect(service.checks).toHaveBeenCalledTimes(2);expect(service.verify).not.toHaveBeenCalled();e.reset()})
})
describe('FE007 API and UI',()=>{
 it('uses If-Match lock rather than version_number and sends P1 extension',async()=>{const request=vi.fn().mockResolvedValue({data:{}});vi.stubGlobal('useApi',()=>({request}));vi.stubGlobal('useAuthStore',()=>({authenticated:true,user:{id:authorId},tenant:{school_id:ids.school,role:'teacher'}}));const api=useScenarioEditorApi(ids.scenario,ids.school),doc=editorDoc(),signal=new AbortController().signal;await api.patch(doc,editable(doc),signal);expect(request.mock.calls[0]![2].headers).toEqual({'If-Match':'7'});await api.signoff(doc,{...checked(),warnings_acknowledged:true},signal);expect(request.mock.calls[1]![2].body.warnings_acknowledged).toBe(true)})
 it('preserves Laravel object validation fields',()=>{expect(toApiError(422,{error:{details:{'stages.0.title':['Нужно название']}}}).field('stages.0.title')).toBe('Нужно название')})
 it('renders an unchecked teacher form with disabled submit',()=>{vi.stubGlobal('useId',()=> 'test');const w=mount(TeacherSignoffForm,{props:{modelValue:blankChecklist(),block:'Лично подтвердите все три пункта.',warnings:false},global});expect(w.findAll('input:checked')).toHaveLength(0);expect(w.get('button[type=submit]').attributes('disabled')).toBeDefined();w.unmount()})
 it.each(['purpose','stages','materials'] as const)('edits supported %s fields without raw JSON editing',section=>{vi.stubGlobal('useId',()=> 'test');const w=mount(ScenarioEditFields,{props:{modelValue:editable(editorDoc()),section},global});expect(w.findAll('textarea').length).toBeGreaterThan(0);expect(w.text()).not.toContain('content_payload');w.unmount()})
 it.each(['blocked','passed_with_warnings'] as const)('renders %s findings with path and suggested fix',status=>{const w=mount(RevisionModeration,{props:{verification:verification(status)},global});expect(w.text()).not.toContain('FIXTURE_RULE');expect(w.text()).not.toContain('materials.printable_cards.0.front_text');expect(w.text()).toContain('Карточка задания № 1');expect(w.text()).toContain('Перечитайте первоисточник.');w.unmount()})
})
