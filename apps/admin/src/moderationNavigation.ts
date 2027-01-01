import { reportTypeSchema, type ReportType } from './guidedBan'

type CaseReference = { type: ReportType; id: number }
const maxTrailLength = 10

export function parseCaseTrail(value: unknown): CaseReference[] {
  if (typeof value !== 'string' || value.length > 512) return []
  const entries = value.split(',')
  if (entries.length > maxTrailLength) return []
  const trail: CaseReference[] = []
  for (const entry of entries) {
    const match = /^(public|person|private):([1-9]\d*)$/.exec(entry)
    if (!match) return []
    const type = reportTypeSchema.safeParse(match[1])
    const id = Number(match[2])
    if (!type.success || !Number.isSafeInteger(id)) return []
    trail.push({ type: type.data, id })
  }
  return trail
}

export function caseTrailParam(trail: CaseReference[]) {
  return trail.length ? trail.map(({ type, id }) => `${type}:${id}`).join(',') : undefined
}

export function moderationCaseURL(
  adminRoute: string,
  { type, id }: CaseReference,
  trail: CaseReference[] = [],
) {
  const query = new URLSearchParams({ type, id: String(id) })
  const encodedTrail = caseTrailParam(trail.slice(-maxTrailLength))
  if (encodedTrail) query.set('trail', encodedTrail)
  return `${adminRoute}/moderation-case?${query}`
}
