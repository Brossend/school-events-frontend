<script setup lang="ts">
import { ref, shallowRef, computed, watch, nextTick, onMounted, onBeforeUnmount, useTemplateRef } from 'vue'
import type { PilotInvite, PilotParticipant, PilotResponse, PilotReview, PilotReviewInput } from '~/types/pilot'
import { createLatestResource } from '~/utils/latest-resource'
import { createPilotMutation } from '~/utils/pilot-mutation'
const auth = useAuthStore(), api = usePilotApi(), route = useRoute()
const tab = ref('results'), synthetic = ref(false), globalScope = ref(false)
const globalAllowed = ref(false), globalChecking = ref(false), globalError = ref('')
const privileged = computed(() => auth.tenant?.role === 'school_admin' || ['system_admin','catalog_curator'].includes(auth.systemRole))
// AuthController omits curator_scope; an existing scoped GET must confirm access.
const canGlobal = computed(() => auth.systemRole === 'system_admin' || auth.systemRole === 'catalog_curator' && globalAllowed.value)
const canSchoolAdmin = computed(() => privileged.value && !!auth.tenant)
const scopeKey = () => `${api.context()}:${synthetic.value}:${globalScope.value}`
const metricsResource = createLatestResource(signal => api.metrics(signal, synthetic.value, globalScope.value), scopeKey, { retainWhileLoading: true })
const { data: metrics, pending: metricsLoading, error: metricsError } = metricsResource
const participantResource = createLatestResource(signal => api.participants(signal), api.context, { retainWhileLoading: true })
const { data: participants, pending: participantsLoading, error: participantsError } = participantResource
const mutation = createPilotMutation(api.context), { pending, uncertain, error } = mutation
const subject = ref(''), experience = ref(''), code = ref(''), validDays = ref('30')
const creatingInvite = ref(false)
const invite = shallowRef<PilotInvite | null>(null), copied = ref('')
const inviteResult = useTemplateRef<HTMLElement>('inviteResult')
const action = shallowRef<{ kind: 'create' | 'reissue' | 'revoke'; participant?: PilotParticipant } | null>(null)
const confirmation = ref(false), responseId = ref(''), response = shallowRef<PilotResponse | null>(null), finding = shallowRef<PilotReview | null>(null), reviewVersions = shallowRef<PilotReview[]>([]), reviewReadError = ref('')
const responseLoading = ref(false), responseError = ref(''), reviewStatus = ref('pending_audit'), critical = ref(''), remarks = ref('')
let responseEpoch = 0, responseAbort: AbortController | undefined
const uuid = (id: string) => /^[a-f\d]{8}-(?:[a-f\d]{4}-){3}[a-f\d]{12}$/i.test(id)
const validInvite = computed(() => subject.value.trim().length > 0 && subject.value.length <= 100 && /^\d+$/.test(experience.value) && Number(experience.value) <= 60 && /^\d+$/.test(validDays.value) && Number(validDays.value) >= 1 && Number(validDays.value) <= 90 && code.value.length <= 64)
const validReview = computed(() => response.value && /^\d+$/.test(critical.value) && ['pending_audit','audited','rejected'].includes(reviewStatus.value))
async function refreshMetrics() { if (auth.tenant || globalScope.value && canGlobal.value) await metricsResource.refresh() }
let globalAbort: AbortController | undefined
async function checkGlobal() {
  if (globalChecking.value || auth.systemRole !== 'catalog_curator') return
  const key = api.context(), controller = new AbortController(); globalAbort = controller; globalChecking.value = true; globalError.value = ''
  try { await api.metrics(controller.signal, false, true); if (key === api.context() && !controller.signal.aborted) { globalAllowed.value = true; globalScope.value = true } }
  catch (cause) { if (key === api.context() && !controller.signal.aborted) globalError.value = cause instanceof Error ? cause.message : 'Глобальный доступ не подтверждён.' }
  finally { if (key === api.context()) globalChecking.value = false }
}
async function refreshParticipants() { if (canSchoolAdmin.value) await participantResource.refresh() }
function clearSecret() { invite.value = null; copied.value = '' }
function prepare(kind: 'create' | 'reissue' | 'revoke', participant?: PilotParticipant) { if (pending.value || uncertain.value) return; clearSecret(); action.value = { kind, participant }; confirmation.value = true }
async function execute() {
  const target = action.value
  if (!target || !canSchoolAdmin.value || target.kind === 'create' && !validInvite.value) return
  confirmation.value = false; action.value = null; clearSecret()
  const value = await mutation.run(async signal => {
    if (target.kind === 'create') return api.create({ subject_area: subject.value.trim(), teaching_experience_years: Number(experience.value), ...(code.value.trim() ? { anonymous_code: code.value.trim() } : {}), valid_days: Number(validDays.value) }, signal)
    if (target.kind === 'reissue') return api.reissue(target.participant!.id, signal)
    await api.revoke(target.participant!.id, signal)
    return null
  }, async signal => { participantResource.data.value = await api.participants(signal) }, async signal => {
    if (target.kind === 'create') return
    const current = await api.participants(signal), row = current.find(p => p.id === target.participant?.id)
    if (!row || row.is_submitted || row.is_revoked) throw new Error('Приглашение изменилось. Перечитайте список.')
  })
  if (value) {
    invite.value = value
    creatingInvite.value = false
    await nextTick()
    inviteResult.value?.focus()
  }
  if (uncertain.value) creatingInvite.value = false
  await refreshParticipants()
}
async function copyToken() {
  const value = invite.value?.invite_token
  if (!value) return
  try { await navigator.clipboard.writeText(value); copied.value = 'Код скопирован.' } catch { copied.value = 'Копирование недоступно. Выделите токен вручную.' }
}
async function loadResponse() {
  if (pending.value) return
  reviewStatus.value = 'pending_audit'; critical.value = ''; remarks.value = ''; reviewConfirm.value = false; reviewDraft.value = null
  responseAbort?.abort(); const epoch = ++responseEpoch, key = api.context(), controller = new AbortController(); responseAbort = controller
  response.value = null; finding.value = null; reviewVersions.value = []; reviewReadError.value = ''; responseError.value = ''; responseLoading.value = true
  try { if (!privileged.value || !uuid(responseId.value.trim())) throw new Error('Укажите корректный ID анкеты и выберите доступную школу.'); const value = await api.response(responseId.value.trim(), controller.signal); if (epoch === responseEpoch && key === api.context()) { response.value = value; await loadReviews(value.id, controller.signal, epoch, key) } }
  catch (cause) { if (epoch === responseEpoch && !controller.signal.aborted) responseError.value = cause instanceof Error ? cause.message : 'Анкета недоступна.' }
  finally { if (epoch === responseEpoch) responseLoading.value = false }
}
async function loadReviews(id: string, signal: AbortSignal, epoch = responseEpoch, key = api.context()) {
  reviewReadError.value = ''; finding.value = null; reviewVersions.value = []
  try {
    const history = await api.reviews(id, signal)
    if (!signal.aborted && epoch === responseEpoch && key === api.context() && response.value?.id === id) {
      if (history.pilot_response_id !== id) throw new Error('История не соответствует выбранной анкете.')
      finding.value = history.effective_review; reviewVersions.value = history.versions
    }
  } catch (cause) { if (!signal.aborted && epoch === responseEpoch && key === api.context()) reviewReadError.value = cause instanceof Error ? cause.message : 'История недоступна.' }
}
async function openParticipantResponse(id: string) { responseId.value = id; tab.value = 'review'; await loadResponse() }
const reviewConfirm = ref(false)
const reviewDraft = shallowRef<{ id: string; version: number; body: PilotReviewInput } | null>(null)
function prepareReview() {
  if (!validReview.value || !response.value || pending.value || uncertain.value) return
  reviewDraft.value = { id: response.value.id, version: responseEpoch, body: { expert_audit_status: reviewStatus.value as PilotReviewInput['expert_audit_status'], critical_cultural_errors: Number(critical.value), methodological_remarks: remarks.value.trim() || null } }
  reviewConfirm.value = true
}
async function saveReview() {
  const draft = reviewDraft.value
  if (!draft || draft.version !== responseEpoch || draft.id !== response.value?.id || !privileged.value) return
  const id = draft.id, responseVersion = draft.version; reviewConfirm.value = false; reviewDraft.value = null; finding.value = null
  const value = await mutation.run(signal => api.review(id, draft.body, signal), signal => loadReviews(id, signal, responseVersion), signal => api.response(id, signal))
  if (value && responseVersion === responseEpoch && response.value?.id === id && value.pilot_response_id === id) { await loadReviews(id, new AbortController().signal, responseVersion); await refreshMetrics() }
}
const exporting = ref(false), exportError = ref(''); let exportAbort: AbortController | undefined
async function download() {
  if (exporting.value || !privileged.value) return
  exporting.value = true; exportError.value = ''; const key = scopeKey(), controller = new AbortController(); exportAbort = controller
  try { const data = await api.export(controller.signal, synthetic.value, globalScope.value); if (controller.signal.aborted || key !== scopeKey()) return; const blob = new Blob([JSON.stringify(data, null, 2)], { type: 'application/json' }); const url = URL.createObjectURL(blob), link = document.createElement('a'); link.href = url; link.download = `pilot-${synthetic.value ? 'synthetic-test-' : ''}aggregates.json`; link.click(); URL.revokeObjectURL(url) }
  catch (cause) { if (!controller.signal.aborted && key === scopeKey()) exportError.value = cause instanceof Error ? cause.message : 'Экспорт недоступен.' }
  finally { if (key === scopeKey()) exporting.value = false }
}
function reset() { creatingInvite.value = false; metricsResource.reset(); participantResource.reset(); mutation.reset(); clearSecret(); globalAbort?.abort(); globalChecking.value = false; globalAllowed.value = false; globalError.value = ''; responseEpoch++; responseAbort?.abort(); exportAbort?.abort(); exporting.value = false; exportError.value = ''; responseLoading.value = false; response.value = null; finding.value = null; reviewVersions.value = []; reviewReadError.value = ''; responseError.value = ''; responseId.value = ''; remarks.value = ''; critical.value = ''; action.value = null; confirmation.value = false; reviewConfirm.value = false; reviewDraft.value = null }
watch(() => api.context(), () => { reset(); subject.value = ''; experience.value = ''; code.value = ''; validDays.value = '30'; globalScope.value = !auth.tenant && canGlobal.value; void refreshMetrics(); void refreshParticipants() })
watch([synthetic, globalScope], () => { metricsResource.reset(); exportAbort?.abort(); exporting.value = false; void refreshMetrics() })
watch(tab, () => { clearSecret(); creatingInvite.value = false })
watch(privileged, allowed => { if (!allowed) tab.value = 'results' })
const reviewLabels: Record<string, string> = {
  pending_audit: 'На проверке',
  audited: 'Проверено',
  rejected: 'Отклонено',
}
const reviewOptions = Object.entries(reviewLabels).map(([value, label]) => ({ value, label }))
const submittedParticipants = computed(() => participants.value?.flatMap(participant =>
  participant.response_id ? [{ ...participant, response_id: participant.response_id }] : []) ?? [])
onMounted(() => { globalScope.value = !auth.tenant && canGlobal.value; const id = route.query.response; if (privileged.value && typeof id === 'string' && uuid(id)) { responseId.value = id; tab.value = 'review'; void loadResponse() } void refreshMetrics(); void refreshParticipants() })
onBeforeUnmount(reset)
</script>
<template>
  <div class="fe010 pilot-workspace">
    <ResearchNavigation />
    <header class="research-heading">
      <h1>Обратная связь</h1>
      <NuxtLink to="/pilot/respond" class="ui-button ui-button--primary">Заполнить анкету</NuxtLink>
    </header>
    <div v-if="privileged" class="fe010-tabs" role="group" aria-label="Обратная связь">
      <button type="button" :disabled="pending" :aria-pressed="tab === 'results'" @click="tab = 'results'">Результаты опроса</button>
      <button v-if="canSchoolAdmin" type="button" :disabled="pending" :aria-pressed="tab === 'participants'" @click="tab = 'participants'">Приглашения</button>
      <button type="button" :disabled="pending" :aria-pressed="tab === 'review'" @click="tab = 'review'">Проверка анкет</button>
    </div>
    <UiAlert v-if="api.isolated" tone="warning">Тестовый контур. Ответы могут быть синтетическими.</UiAlert>
    <div v-if="tab === 'results'" class="motion-stack">
      <div class="research-heading">
        <h2 v-if="!privileged">Результаты опроса</h2>
        <div class="comparison-actions">
          <UiButton v-if="auth.tenant || globalScope" variant="secondary" :loading="metricsLoading" @click="refreshMetrics">Обновить</UiButton>
          <UiButton v-if="privileged && metrics" variant="secondary" :loading="exporting" @click="download">Скачать результаты (JSON)</UiButton>
        </div>
      </div>
      <div v-if="canGlobal || api.isolated || auth.systemRole === 'catalog_curator'" class="fe010-toolbar research-filters">
        <label v-if="canGlobal"><input v-model="globalScope" type="checkbox" :disabled="!auth.tenant"> Все школы</label>
        <UiButton v-if="auth.systemRole === 'catalog_curator' && !globalAllowed" variant="secondary" :loading="globalChecking" @click="checkGlobal">Проверить доступ к результатам всех школ</UiButton>
        <label v-if="api.isolated"><input v-model="synthetic" type="checkbox"> Включить тестовые анкеты</label>
      </div>
      <UiAlert v-if="globalError" tone="error">{{ globalError }}</UiAlert>
      <UiAlert v-if="!auth.tenant && !globalScope" tone="warning">Выберите школу в профиле, чтобы посмотреть результаты.</UiAlert>
      <div class="ui-refresh-region"><UiRefreshStatus v-if="metricsLoading && metrics" /><UiState v-if="metricsLoading && !metrics" kind="loading" layout="dashboard" title="Загружаем результаты" /><UiState v-else-if="metricsError" kind="error" title="Показатели недоступны" :description="metricsError.message" /><PilotMetrics v-else-if="metrics" :aria-busy="metricsLoading || undefined" :metrics="metrics" :synthetic="api.isolated && synthetic" /></div>
      <UiAlert v-if="exportError" tone="error">{{ exportError }}</UiAlert>
    </div>
    <div v-if="tab === 'participants' && canSchoolAdmin" class="motion-stack motion-reveal">
      <div class="research-heading">
        <h2>Приглашения</h2>
        <div class="comparison-actions">
          <UiButton variant="secondary" :loading="participantsLoading" @click="refreshParticipants">Обновить</UiButton>
          <UiButton :disabled="pending || uncertain" aria-haspopup="dialog" :aria-expanded="creatingInvite" @click="creatingInvite = true">Пригласить педагога</UiButton>
        </div>
      </div>
      <UiModal v-model="creatingInvite" title="Пригласить педагога" class="pilot-invite-modal">
      <form class="fe010-form" @submit.prevent="prepare('create')">
        <UiField v-model="subject" label="Предметная область" maxlength="100" :disabled="pending" required autofocus />
        <div class="fe010-form-grid">
          <UiField :model-value="experience" label="Педагогический стаж, лет" type="number" min="0" max="60" step="1" :disabled="pending" required @update:model-value="experience = String($event)" />
          <UiField :model-value="validDays" label="Срок приглашения, дней" type="number" min="1" max="90" step="1" :disabled="pending" required @update:model-value="validDays = String($event)" />
        </div>
        <UiField v-model="code" label="Анонимный код (необязательно)" maxlength="64" :disabled="pending" />
        <UiAlert v-if="error" tone="error">{{ error.message }}</UiAlert>
        <div class="comparison-actions">
          <UiButton type="submit" :disabled="!validInvite || uncertain" :loading="pending">Создать приглашение</UiButton>
          <UiButton variant="secondary" :disabled="pending" @click="creatingInvite = false">Отмена</UiButton>
        </div>
      </form>
      </UiModal>
      <section v-if="invite" ref="inviteResult" class="fe010-panel fe010-secret" aria-label="Одноразовый токен" tabindex="-1"><h2>Сохраните приглашение сейчас</h2><p>{{ invite.anonymous_code }} · Повторно посмотреть токен нельзя. Он исчезнет при закрытии или смене контекста.</p><code>{{ invite.invite_token }}</code><div class="actions"><UiButton @click="copyToken">Скопировать токен</UiButton><UiButton variant="secondary" @click="clearSecret">Скрыть токен</UiButton></div><p role="status">{{ copied }}</p><p>Адрес анкеты: /pilot/respond. Передайте токен отдельно; не добавляйте его в URL.</p></section>
      <UiState v-if="participantsLoading && !participants" kind="loading" layout="table" title="Загружаем приглашения" /><UiState v-else-if="participantsError" kind="error" title="Список недоступен" :description="participantsError.message" />
      <div v-else-if="participants" class="ui-refresh-region"><UiRefreshStatus v-if="participantsLoading" /><div class="fe010-participants" :aria-busy="participantsLoading || undefined" role="list"><article v-for="participant in participants" :key="participant.id" class="fe010-participant" role="listitem"><div><strong>{{ participant.anonymous_code }}</strong><p>{{ participant.subject_area }} · Стаж {{ participant.teaching_experience_years }} лет</p></div><div><UiBadge :tone="participant.is_submitted ? 'success' : 'neutral'">{{ participant.is_submitted ? 'Анкета отправлена' : participant.is_revoked ? 'Приглашение отозвано' : participant.is_expired ? 'Срок истёк' : 'Ожидается ответ' }}</UiBadge><UiBadge v-if="participant.is_synthetic" tone="warning">Синтетический участник</UiBadge><p>Действует до {{ participant.expires_at ? new Date(participant.expires_at).toLocaleDateString('ru-RU') : '—' }}</p></div><div class="actions"><UiButton v-if="participant.response_id" variant="secondary" :disabled="pending" @click="openParticipantResponse(participant.response_id)">Проверить анкету</UiButton><UiButton variant="secondary" :disabled="participant.is_submitted || participant.is_revoked || pending || uncertain" @click="prepare('reissue', participant)">Обновить код</UiButton><UiButton variant="danger" :disabled="participant.is_submitted || participant.is_revoked || pending || uncertain" @click="prepare('revoke', participant)">Отозвать</UiButton></div></article><p v-if="participants.length === 0">Приглашений пока нет.</p></div></div>
    </div>
    <section v-if="tab === 'review' && privileged" class="fe010-form motion-reveal">
      <div class="research-heading">
        <h2>{{ response ? 'Анкета педагога' : 'Проверка анкет' }}</h2>
        <UiButton v-if="response" variant="secondary" :disabled="pending" @click="responseEpoch++; responseAbort?.abort(); responseLoading = false; response = null; responseId = ''; responseError = ''">К списку анкет</UiButton>
      </div>
      <template v-if="!response && canSchoolAdmin">
        <UiState v-if="participantsLoading && !participants" kind="loading" layout="list" title="Загружаем анкеты" />
        <UiState v-else-if="participantsError" kind="error" title="Не удалось загрузить список" :description="participantsError.message">
          <UiButton variant="secondary" @click="refreshParticipants">Повторить загрузку</UiButton>
        </UiState>
        <div v-else-if="submittedParticipants.length" class="ui-refresh-region"><UiRefreshStatus v-if="participantsLoading" /><ul class="comparison-history__list" :aria-busy="participantsLoading || undefined">
          <li v-for="participant in submittedParticipants" :key="participant.id" class="fe010-panel research-list-row">
            <div class="research-item-text"><h3>{{ participant.anonymous_code }}</h3><p class="muted">{{ participant.subject_area }}</p></div>
            <UiButton variant="secondary" :disabled="pending || responseLoading" @click="openParticipantResponse(participant.response_id)">Открыть анкету</UiButton>
          </li>
        </ul></div>
        <UiState v-else kind="empty" title="Анкет для проверки пока нет" />
      </template>
      <details class="fe010-panel research-disclosure" :open="!canSchoolAdmin || !!responseError">
        <summary>Открыть анкету по коду</summary>
        <form class="research-search" @submit.prevent="loadResponse">
          <UiField v-model="responseId" label="Код ответа" required />
          <UiButton type="submit" :loading="responseLoading" :disabled="pending">Открыть анкету</UiButton>
        </form>
      </details>
      <UiState v-if="responseLoading && !response" kind="loading" layout="form" title="Загружаем анкету" />
      <UiAlert v-if="responseError" tone="error">{{ responseError }}</UiAlert>
      <template v-if="response"><UiBadge v-if="response.is_synthetic" tone="warning">Синтетическая анкета</UiBadge><dl class="fe010-details fe010-panel"><dt>Сценарий</dt><dd><NuxtLink :to="`/scenarios/${response.scenario_id}`">Открыть сценарий</NuxtLink></dd><dt>Подготовка без / с ИИ</dt><dd>{{ response.prep_time_baseline_minutes }} / {{ response.prep_time_ai_minutes }} минут</dd><dt>Сокращение по расчёту сервера</dt><dd>{{ response.relative_time_saving_percent }}%</dd><dt>Ручные доработки</dt><dd>{{ response.manual_edit_percentage }}%</dd><dt>Культурный контекст</dt><dd>{{ response.cultural_context_used ? 'Использован' : 'Не использован' }} · Оценка {{ response.cultural_usefulness_score ?? 'не указана' }}</dd><dt>Отзыв</dt><dd>{{ response.feedback_text || 'Не оставлен' }}</dd></dl>
        <UiAlert v-if="reviewReadError" tone="error">{{ reviewReadError }} Не удалось получить текущее заключение.</UiAlert><UiAlert v-else-if="!finding">Заключение по этой анкете ещё не добавлено.</UiAlert>
        <section v-if="finding" class="fe010-panel fe010-form" role="status"><h3>Текущее заключение · версия {{ finding.finding_version }}</h3><p>Статус: {{ reviewLabels[finding.expert_audit_status] }} · Критических ошибок: {{ finding.critical_cultural_errors }}</p><p>{{ finding.methodological_remarks || 'Замечаний не указано' }}</p></section>
        <details v-if="reviewVersions.length" class="fe010-panel research-disclosure"><summary>История версий · {{ reviewVersions.length }}</summary><article v-for="version in reviewVersions" :key="version.id" class="fe010-panel fe010-form"><h3>Версия {{ version.finding_version }} · {{ version.is_effective ? 'Действующая' : 'Историческая' }}</h3><p>{{ version.expert_name }} · {{ version.reviewed_at }}</p><p>{{ reviewLabels[version.expert_audit_status] }} · Критических ошибок: {{ version.critical_cultural_errors }}</p><p>{{ version.methodological_remarks || 'Без замечаний' }}</p></article></details><form class="fe010-panel fe010-form research-form" @submit.prevent="prepareReview"><h3>Добавить новую версию заключения</h3><UiSelect v-model="reviewStatus" label="Статус экспертизы" :options="reviewOptions" :disabled="pending" /><UiField :model-value="critical" label="Критические ошибки в культурном материале" type="number" min="0" step="1" required :disabled="pending" @update:model-value="critical = String($event)" /><UiTextarea v-model="remarks" label="Методические замечания" maxlength="5000" :disabled="pending" /><UiButton type="submit" :loading="pending" :disabled="!validReview || uncertain">Добавить заключение</UiButton></form>
      </template>
    </section>
    <UiAlert v-if="error && !creatingInvite" tone="error">{{ error.message }}</UiAlert><UiAlert v-if="uncertain" tone="warning">Действие могло сохраниться. Проверьте приглашение или заключение перед повтором.<UiButton variant="secondary" @click="mutation.reset()">Результат проверен</UiButton></UiAlert>
    <UiModal v-model="confirmation" :title="action?.kind === 'create' ? 'Создать одноразовое приглашение?' : action?.kind === 'reissue' ? 'Перевыпустить приглашение?' : 'Отозвать приглашение?'"><p v-if="action?.participant">Участник: {{ action.participant.anonymous_code }}</p><p>{{ action?.kind === 'reissue' ? 'Прежний токен перестанет действовать. Новый токен будет показан один раз.' : action?.kind === 'revoke' ? 'Участник не сможет отправить анкету по этому приглашению. Обратная операция API отсутствует.' : 'Создаётся приглашение без персональных данных. Сохраните токен после ответа сервера.' }}</p><div class="actions"><UiButton variant="secondary" @click="confirmation = false">Отмена</UiButton><UiButton :loading="pending" @click="execute">Подтвердить действие</UiButton></div></UiModal>
    <UiModal v-model="reviewConfirm" title="Добавить новую версию экспертизы?"><p v-if="reviewDraft">Анкета: {{ reviewDraft.id }} · Статус: {{ reviewLabels[reviewDraft.body.expert_audit_status] }} · Критических ошибок: {{ reviewDraft.body.critical_cultural_errors }}</p><p>Новое заключение станет текущим. Предыдущие версии будут доступны в истории.</p><div class="actions"><UiButton variant="secondary" @click="reviewConfirm = false">Отмена</UiButton><UiButton :loading="pending" @click="saveReview">Подтвердить заключение</UiButton></div></UiModal>
  </div>
</template>
