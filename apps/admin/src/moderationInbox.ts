import { Forbidden, type PayloadRequest, type Where } from 'payload'
import { z } from 'zod'

const types = ['public', 'person', 'private'] as const
const statuses = ['open', 'hidden', 'dismissed', 'actioned', 'unreviewed'] as const
type ReportType = (typeof types)[number]
type Status = (typeof statuses)[number]
type Cursor = { date: string; type: ReportType; id: number }
export type InboxFilters = { type?: ReportType; status?: Status; cursor?: Cursor }
export type InboxItem = {
  id: number
  type: ReportType
  createdAt: string
  subject: string
  reason: string
  status: string
}

const cursorSchema = z.object({
  date: z.string().datetime({ offset: true }),
  type: z.enum(types),
  id: z.coerce.number().int().positive(),
})

export function parseInboxFilters(
  params: Record<string, string | string[] | undefined>,
): InboxFilters {
  const type =
    params.type === '' || params.type === undefined ? undefined : z.enum(types).parse(params.type)
  const status =
    params.status === '' || params.status === undefined
      ? undefined
      : z.enum(statuses).parse(params.status)
  const cursor =
    params.before === undefined && params.beforeType === undefined && params.beforeId === undefined
      ? undefined
      : cursorSchema.parse({ date: params.before, type: params.beforeType, id: params.beforeId })
  return { type, status, cursor }
}

function cursorWhere(type: ReportType, cursor?: Cursor): Where | undefined {
  if (!cursor) return undefined
  const comparison = types.indexOf(type) - types.indexOf(cursor.type)
  if (comparison < 0) return { createdAt: { less_than: cursor.date } }
  if (comparison > 0) return { createdAt: { less_than_equal: cursor.date } }
  return {
    or: [
      { createdAt: { less_than: cursor.date } },
      { and: [{ createdAt: { equals: cursor.date } }, { id: { less_than: cursor.id } }] },
    ],
  }
}

function whereFor(type: ReportType, filters: InboxFilters): Where | undefined {
  const conditions: Where[] = []
  const cursor = cursorWhere(type, filters.cursor)
  if (cursor) conditions.push(cursor)
  if (filters.status && type !== 'private') conditions.push({ status: { equals: filters.status } })
  return conditions.length ? { and: conditions } : undefined
}

export async function getModerationInbox(req: PayloadRequest, filters: InboxFilters) {
  if (req.user?.role !== 'super-admin') throw new Forbidden(req.t)

  const shouldQuery = (type: ReportType) =>
    (!filters.type || filters.type === type) &&
    (!filters.status ||
      (type === 'private' ? filters.status === 'unreviewed' : filters.status !== 'unreviewed')) &&
    !(type === 'person' && filters.status === 'hidden')
  const options = {
    req,
    overrideAccess: false,
    depth: 0,
    limit: 21,
    pagination: false,
    sort: ['-createdAt', '-id'],
  }
  const [publicReports, personReports, privateReports] = await Promise.all([
    shouldQuery('public')
      ? req.payload.find({
          ...options,
          collection: 'reports',
          where: whereFor('public', filters),
          select: { createdAt: true, nickname: true, roomSlug: true, reasons: true, status: true },
        })
      : null,
    shouldQuery('person')
      ? req.payload.find({
          ...options,
          collection: 'person-reports',
          where: whereFor('person', filters),
          select: { createdAt: true, nickname: true, reason: true, status: true },
        })
      : null,
    shouldQuery('private')
      ? req.payload.find({
          ...options,
          collection: 'member-message-reports',
          where: whereFor('private', filters),
          select: { createdAt: true, sender: true, reason: true },
        })
      : null,
  ])
  const items: InboxItem[] = [
    ...(publicReports?.docs ?? []).map((report) => ({
      id: report.id,
      type: 'public' as const,
      createdAt: report.createdAt,
      subject: `${report.nickname} in ${report.roomSlug}`,
      reason: report.reasons?.join(', ') || 'Not specified',
      status: report.status,
    })),
    ...(personReports?.docs ?? []).map((report) => ({
      id: report.id,
      type: 'person' as const,
      createdAt: report.createdAt,
      subject: report.nickname,
      reason: report.reason,
      status: report.status,
    })),
    ...(privateReports?.docs ?? []).map((report) => ({
      id: report.id,
      type: 'private' as const,
      createdAt: report.createdAt,
      subject: `Member #${report.sender}`,
      reason: report.reason,
      status: 'No review status',
    })),
  ]
  items.sort(
    (a, b) =>
      b.createdAt.localeCompare(a.createdAt) ||
      types.indexOf(a.type) - types.indexOf(b.type) ||
      b.id - a.id,
  )
  const page = items.slice(0, 20)
  const last = page.at(-1)
  return {
    items: page,
    next:
      items.length > 20 && last
        ? { date: last.createdAt, type: last.type, id: last.id }
        : undefined,
  }
}

export function inboxURL(route: string, filters: InboxFilters): string {
  const params = new URLSearchParams()
  if (filters.type) params.set('type', filters.type)
  if (filters.status) params.set('status', filters.status)
  if (filters.cursor) {
    params.set('before', filters.cursor.date)
    params.set('beforeType', filters.cursor.type)
    params.set('beforeId', String(filters.cursor.id))
  }
  const query = params.toString()
  return `${route}/moderation-inbox${query ? `?${query}` : ''}`
}
