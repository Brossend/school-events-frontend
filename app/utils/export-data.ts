import type { ExportContext, ExportEntry, ExportFormat, ExportJobState, ExportSnapshot, ExportStatus } from '../types/exports'
import { exportFormats } from '../types/exports'
import { record, string, uuid } from './generation'
export const formatInfo: Record<ExportFormat, { name: string; label: string; mime: string; extension: string }> = {
  pdf: { name: 'Сценарий', label: 'PDF', mime: 'application/pdf', extension: 'pdf' },
  docx: { name: 'Документ Word', label: 'DOCX', mime: 'application/vnd.openxmlformats-officedocument.wordprocessingml.document', extension: 'docx' },
  pptx: { name: 'Презентация', label: 'PPTX', mime: 'application/vnd.openxmlformats-officedocument.presentationml.presentation', extension: 'pptx' },
  print_pack_pdf: { name: 'Карточки и рабочие листы', label: 'PDF', mime: 'application/pdf', extension: 'pdf' },
}
export const exportLabels: Record<ExportStatus, string> = { queued: 'В очереди', processing: 'Подготавливаем документ', ready: 'Файл готов', failed: 'Не удалось сформировать файл' }
export function exportFormat(v: unknown): ExportFormat { if (!exportFormats.includes(v as ExportFormat)) throw new Error('Сервер вернул неподдерживаемый формат экспорта.'); return v as ExportFormat }
function status(v: unknown): ExportStatus { if (!['queued', 'processing', 'ready', 'failed'].includes(String(v))) throw new Error('Сервер вернул неизвестный статус экспорта.'); return v as ExportStatus }
function text(v: unknown) { return v == null ? null : string(v) }
function size(v: unknown): number { if (typeof v !== 'number' || !Number.isSafeInteger(v) || v < 0) throw new Error('Некорректный размер файла.'); return v }
export function parseExportAccepted(v: unknown) { const d = record(record(v).data); status(d.status); return uuid(d.id) }
export function parseExportJob(v: unknown): ExportJobState { const d = record(record(v).data); return { id: uuid(d.id), status: status(d.status), file_name: text(d.file_name), file_size_bytes: d.file_size_bytes == null ? null : size(d.file_size_bytes), error_message: text(d.error_message), created_at: text(d.created_at), completed_at: text(d.completed_at) } }
export function parseExportHistory(v: unknown, revision: string): ExportEntry[] { const data = record(v).data; if (!Array.isArray(data)) throw new Error('Сервер не передал историю экспорта.'); const entries = data.map(value => { const d = record(value); if (d.revision_id !== revision || typeof d.is_downloadable !== 'boolean') throw new Error('Экспорт не соответствует выбранной ревизии.'); const a = d.artifact == null ? null : record(d.artifact); if (a && (typeof a.sha256_hash !== 'string' || !/^[a-f0-9]{64}$/i.test(a.sha256_hash))) throw new Error('Сервер не передал контрольную сумму документа.'); return { id: uuid(d.id), revision_id: revision, format: exportFormat(d.format), status: status(d.status), is_downloadable: d.is_downloadable, created_at: text(d.created_at), completed_at: text(d.completed_at), artifact: a ? { id: uuid(a.id), file_name: string(a.file_name), file_size_bytes: size(a.file_size_bytes), mime_type: string(a.mime_type), sha256_hash: string(a.sha256_hash), expires_at: text(a.expires_at) } : null } }); if (new Set(entries.map(e => e.id)).size !== entries.length) throw new Error('История содержит повторяющиеся ID заданий.'); return entries }
export function exportGate(s: ExportSnapshot, c: ExportContext): string { const d = s.document, v = s.verification; if (d.scenario.id !== c.scenario || d.scenario.school_id !== c.school || d.revision.id !== c.revision || d.revision.version_number !== c.version || (!c.historical && (!d.revision.is_current || d.scenario.current_revision_id !== c.revision))) return 'Выбрана устаревшая ревизия. Откройте текущую версию сценария.'; if (d.archived) return 'Сценарий находится в архиве.'; if (!['passed', 'passed_with_warnings'].includes(v.status) || v.p0 > 0 || !['verification_passed', 'verification_passed_with_warnings'].includes(d.revision.moderation_status)) return 'Для экспорта нужна успешная автоматическая проверка.'; if (!d.signoff?.is_confirmed) return 'Перед экспортом подтвердите сценарий.'; return '' }
export function unavailableReason(entry: ExportEntry) {
  if (entry.status !== 'ready') return ''
  if (!entry.artifact) return 'Файл недоступен.'
  return entry.is_downloadable ? '' : 'Скачивание недоступно.'
}
export function formatSize(bytes: number) { return bytes < 1024 ? `${bytes} Б` : bytes < 1048576 ? `${(bytes / 1024).toFixed(1)} КБ` : `${(bytes / 1048576).toFixed(1)} МБ` }
