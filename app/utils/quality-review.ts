import type { AiReview, QualityReview } from '../types/generation'
export const reviewLabels = {
  facts: 'Факты и даты', culture: 'Культурный контекст', stereotypes: 'Отсутствие стереотипов', traditions: 'Описание традиций',
  age: 'Возраст учащихся', pedagogy: 'Методика', resources: 'Время и ресурсы', topic: 'Тема и цели',
}

function parseAiReview(value: unknown): AiReview | undefined {
  if (!value || typeof value !== 'object') return
  const { status, checks, corrected } = value as Record<string, unknown>
  const unavailable: AiReview = { status: 'unavailable', checks: {}, corrected: 0 }
  if (status === 'edited') return { ...unavailable, status }
  if (status !== 'passed' && status !== 'needs_revision') return unavailable
  if (!checks || typeof checks !== 'object' || Array.isArray(checks)) return unavailable
  const fields = checks as AiReview['checks']
  if (Object.keys(reviewLabels).some(key => fields[key] !== 'ok' && fields[key] !== 'fix')) return unavailable
  if (Object.values(fields).includes('fix') !== (status === 'needs_revision')) return unavailable
  return { status, checks: fields, corrected: status === 'passed' && typeof corrected === 'number' && Number.isSafeInteger(corrected) && corrected > 0 ? corrected : 0 }
}

export function parseQualityReview(value: unknown): QualityReview | null {
  if (!value || typeof value !== 'object' || Array.isArray(value)) return null
  const v = value as Record<string, unknown>
  if (!['blocked', 'requires_review'].includes(String(v.status)) || !Array.isArray(v.findings)) return null
  const expert = parseAiReview(v.ai_review)
  return { ...(expert && { ai_review: expert }), status: v.status as QualityReview['status'], technical_checks: typeof v.technical_checks === 'string' ? v.technical_checks : 'unknown', findings: v.findings.filter((x): x is Record<string, unknown> => !!x && typeof x === 'object' && !Array.isArray(x)).map(x => ({ path: String(x.path ?? ''), text: String(x.text ?? ''), message: String(x.message ?? ''), severity: String(x.severity ?? 'review') })) }
}
