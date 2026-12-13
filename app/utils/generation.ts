import { parseQualityReview } from './quality-review'
import type { GenerationRun, JsonValue, ScenarioResult, ScenarioRevision } from '../types/generation'
import { ApiError } from './api-error'
export const runStatuses = ['queued', 'running', 'completed', 'failed', 'timed_out'] as const
export const runLabels = { queued: 'В очереди', running: 'Готовим сценарий', completed: 'Сценарий готов', failed: 'Не удалось создать сценарий', timed_out: 'Подготовка заняла слишком много времени' }
export function terminal(status: string) { return ['completed', 'failed', 'timed_out'].includes(status) }
export function failureMessage(run: Pick<GenerationRun, 'status' | 'error_code'>) { if (run.status === 'timed_out') return 'Превышен серверный лимит выполнения задачи. Исходные параметры сохранены; проверьте возможность новой попытки.'; if (run.error_code === 'VALIDATION_FAILED') return 'Не удалось подготовить корректный сценарий. Условия мероприятия сохранены, можно повторить генерацию.'; if (run.error_code === 'DISPATCH_FAILED') return 'Не удалось передать запрос на выполнение. Проверьте состояние перед повторным действием.'; return 'Сервер не смог завершить генерацию. Исходные параметры сохранены. Можно перечитать состояние и проверить возможность новой попытки.' }
export function record(value: unknown): Record<string, unknown> { if (!value || typeof value !== 'object' || Array.isArray(value)) throw new Error('Некорректный объект в ответе сервера.'); return value as Record<string, unknown> }
export function string(value: unknown): string { if (typeof value !== 'string') throw new Error('Некорректное текстовое поле в ответе сервера.'); return value }
export function uuid(value: unknown): string { const id = string(value); if (!/^[a-f0-9]{8}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{12}$/i.test(id)) throw new Error('Некорректный ID в ответе сервера.'); return id }
function optional(value: unknown) { return value == null ? null : string(value) }
function positiveInteger(value: unknown) { if (typeof value !== 'number' || !Number.isInteger(value) || value < 1) throw new Error('Некорректное числовое поле ревизии.'); return value }
export function parseAccepted(payload: unknown) { const v = record(record(payload).data); return uuid(v.generation_run_id ?? v.run_id) }
export function parseRun(payload: unknown): GenerationRun { const v = record(record(payload).data); if (!runStatuses.includes(v.status as GenerationRun['status'])) throw new Error('Сервер вернул неизвестный статус генерации.'); return { id: uuid(v.id), phase: v.phase === 'review' ? 'review' : 'generation', status: v.status as GenerationRun['status'], scenario_request_id: uuid(v.scenario_request_id), scenario_id: v.scenario_id == null ? null : uuid(v.scenario_id), revision_id: v.revision_id == null ? null : uuid(v.revision_id), provider_name: optional(v.provider_name), moderation_status: optional(v.moderation_status), error_code: optional(v.error_code), error_message: optional(v.error_message), created_at: optional(v.created_at), completed_at: optional(v.completed_at) } }
function json(value: unknown, depth = 0): JsonValue { if (depth > 24) throw new Error('Слишком глубокая структура сценария.'); if (value === null || typeof value === 'string' || typeof value === 'boolean') return value; if (typeof value === 'number' && Number.isFinite(value)) return value; if (Array.isArray(value)) return value.map(v => json(v, depth + 1)); return Object.fromEntries(Object.entries(record(value)).map(([k, v]) => [k, json(v, depth + 1)])) }
function parseVersions(value: unknown) {
  if (!Array.isArray(value)) return undefined
  return value.map(item => {
    const v = record(item)
    return { id: uuid(v.id), number: positiveInteger(v.number), parent: v.parent == null ? null : positiveInteger(v.parent),
      confirmed: v.confirmed === true, updated_at: optional(v.updated_at) }
  }).sort((a, b) => b.number - a.number)
}
export function parseScenario(payload: unknown, schoolId: string): ScenarioResult { const v = record(record(payload).data); if (v.school_id !== schoolId) throw new ApiError(403, 'SCHOOL_MISMATCH', 'Сценарий относится к другой школе.'); return { id: uuid(v.id), school_id: schoolId, scenario_request_id: uuid(v.scenario_request_id), title: string(v.title), currentVersion: currentVersion(payload),
  versions: parseVersions(v.versions), authorId: v.author_id == null ? undefined : uuid(v.author_id),
  archived: v.is_archived === true, lock: typeof v.optimistic_lock_version === 'number' ? v.optimistic_lock_version : undefined,
  quality_review: parseQualityReview(v.quality_review), status: string(v.status), moderation_status: string(v.moderation_status), current_revision_id: v.current_revision_id == null ? null : uuid(v.current_revision_id), revision: null, provider: v.generation == null ? null : optional(record(v.generation).provider_name), model: v.generation == null ? null : optional(record(v.generation).model_identifier) } }
export function currentVersion(payload: unknown): number | null { const v = record(record(payload).data); if (v.current_revision == null) return null; const revision = record(v.current_revision); if (!Number.isInteger(revision.version_number) || Number(revision.version_number) < 1) throw new Error('Некорректная версия сценария.'); return Number(revision.version_number) }
export function parseRevision(payload: unknown, scenario: ScenarioResult): ScenarioRevision { const v = record(record(payload).data); if (v.scenario_id !== scenario.id || v.id !== scenario.current_revision_id) throw new Error('Ревизия не совпадает с выбранным сценарием. Обновите данные.'); if (typeof v.is_current !== 'boolean') throw new Error('Сервер не указал актуальность ревизии.'); return { id: uuid(v.id), scenario_id: scenario.id, version_number: positiveInteger(v.version_number), is_current: v.is_current, concept: string(v.concept), pedagogical_goal: string(v.pedagogical_goal), total_duration_minutes: positiveInteger(v.total_duration_minutes), moderation_status: string(v.moderation_status), moderation_state: v.moderation_state == null ? null : json(record(v.moderation_state)) as Record<string, JsonValue>, quality_review: parseQualityReview(v.quality_review), content_payload: json(record(v.content_payload)) as Record<string, JsonValue> } }
export function moderationLabel(status: string) { return ({ pending_verification: 'Ожидает проверки', running: 'Проверка выполняется', verification_passed: 'Автоматическая проверка пройдена', verification_failed: 'Проверка выявила замечания', verification_blocked: 'Выявлены блокирующие замечания', verification_passed_with_warnings: 'Проверка с замечаниями', passed: 'Автоматическая проверка пройдена', passed_with_warnings: 'Проверка с замечаниями', blocked: 'Выявлены блокирующие замечания', failed_engine: 'Проверка недоступна' } as Record<string, string>)[status] ?? 'Состояние требует уточнения — обновите страницу' }

export function parseSelectedRevision(payload: unknown, scenario: ScenarioResult, version: number) {
  const current = scenario.currentVersion
  const id = uuid(record(record(payload).data).id)
  const selected = scenario.versions?.find(item => item.number === version)
  if (!current || (scenario.versions ? selected?.id !== id : version > current) || (id === scenario.current_revision_id) !== (version === current)) {
    throw new Error('Версия сценария изменилась. Обновите страницу.')
  }
  const revision = parseRevision(payload, { ...scenario, current_revision_id: id })
  if (revision.version_number !== version || revision.is_current !== (version === current)) {
    throw new Error('Не удалось открыть выбранную версию. Обновите страницу.')
  }
  return revision
}
