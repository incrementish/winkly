import { Forbidden, type PayloadRequest, type Where } from 'payload'
import { z } from 'zod'

const types = ['public', 'person', 'private'] as const
const statuses = ['needs', 'open', 'unknown', 'dismissed', 'actioned'] as const
export type ReportType = (typeof types)[number]
type Status = (typeof statuses)[number]
type Cursor = { date: string; type: ReportType; id: number }
export type InboxFilters = { type?: ReportType; status?: Status; search?: string; cursor?: Cursor }
export type InboxItem = {
  id: number
  type: ReportType
  createdAt: string
  subject: string
  reason: string
  status: string
  reporterCount?: number
}

export function reportReasonLabel(reason: string) {
  const labels: Record<string, string> = {
    spam: 'Spam',
    harassment: 'Harassment or hate',
    sexual: 'Sexual content',
    illegal: 'Illegal content',
    other: 'Something else',
  }
  return labels[reason] ?? reason
}

const cursorSchema = z.object({
  date: z.string().datetime({ offset: true }),
  type: z.enum(types),
  id: z.coerce.number().int().positive(),
})

export function parseInboxFilters(
  params: Record<string, string | string[] | undefined>,
): InboxFilters {
  const type = params.type ? z.enum(types).parse(params.type) : undefined
  const status = params.status ? z.enum(statuses).parse(params.status) : undefined
  const search = params.search ? z.string().trim().max(120).parse(params.search) : undefined
  const cursor =
    params.before === undefined && params.beforeType === undefined && params.beforeId === undefined
      ? undefined
      : cursorSchema.parse({ date: params.before, type: params.beforeType, id: params.beforeId })
  return { type, status, search: search || undefined, cursor }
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

function statusWhere(type: ReportType, status?: Status): Where | undefined {
  if (!status) return undefined
  if (type === 'private') {
    if (status === 'unknown') return { reviewStatus: { exists: false } }
    if (status === 'needs')
      return { or: [{ reviewStatus: { equals: 'open' } }, { reviewStatus: { exists: false } }] }
    return { reviewStatus: { equals: status } }
  }
  if (status === 'unknown') return { id: { equals: -1 } }
  if (status === 'needs' || status === 'open')
    return type === 'public'
      ? { status: { in: ['open', 'hidden'] } }
      : { status: { equals: 'open' } }
  return { status: { equals: status } }
}

async function matchingMembers(req: PayloadRequest, search: string): Promise<number[]> {
  const ids: number[] = []
  let page = 1
  for (;;) {
    const result = await req.payload.find({
      collection: 'users',
      req,
      overrideAccess: false,
      depth: 0,
      limit: 100,
      page,
      where: {
        or: [{ nickname: { like: search } }, { displayName: { like: search } }],
      },
      select: { nickname: true },
    })
    ids.push(...result.docs.map((member) => member.id))
    if (!result.hasNextPage) return ids
    page++
  }
}

function searchWhere(type: ReportType, search: string, memberIds: number[]): Where {
  if (type === 'public')
    return {
      or: [{ nickname: { like: search } }, { roomSlug: { like: search } }],
    }
  if (type === 'person') return { nickname: { like: search } }
  const numericId = /^\d+$/.test(search) ? Number(search) : undefined
  const ids = [...memberIds, ...(numericId && Number.isSafeInteger(numericId) ? [numericId] : [])]
  return { sender: { in: ids.length ? ids : [-1] } }
}

function whereFor(type: ReportType, filters: InboxFilters, memberIds: number[]): Where | undefined {
  const conditions = [
    cursorWhere(type, filters.cursor),
    statusWhere(type, filters.status),
    filters.search ? searchWhere(type, filters.search, memberIds) : undefined,
  ].filter((condition): condition is Where => condition !== undefined)
  return conditions.length ? { and: conditions } : undefined
}

export async function getModerationInbox(req: PayloadRequest, filters: InboxFilters) {
  if (req.user?.role !== 'super-admin') throw new Forbidden(req.t)
  const memberIds =
    filters.search && (!filters.type || filters.type === 'private')
      ? await matchingMembers(req, filters.search)
      : []
  const options = {
    req,
    overrideAccess: false,
    depth: 0,
    limit: 21,
    pagination: false,
    sort: ['-createdAt', '-id'],
  }
  const [publicReports, personReports, privateReports] = await Promise.all([
    !filters.type || filters.type === 'public'
      ? req.payload.find({
          ...options,
          collection: 'reports',
          where: whereFor('public', filters, memberIds),
          select: {
            createdAt: true,
            nickname: true,
            roomSlug: true,
            reasons: true,
            status: true,
            reporterCount: true,
          },
        })
      : null,
    !filters.type || filters.type === 'person'
      ? req.payload.find({
          ...options,
          collection: 'person-reports',
          where: whereFor('person', filters, memberIds),
          select: { createdAt: true, nickname: true, reason: true, status: true },
        })
      : null,
    !filters.type || filters.type === 'private'
      ? req.payload.find({
          ...options,
          collection: 'member-message-reports',
          where: whereFor('private', filters, memberIds),
          select: { createdAt: true, sender: true, reason: true, reviewStatus: true },
        })
      : null,
  ])
  const senders = [...new Set((privateReports?.docs ?? []).map((report) => report.sender))]
  const members = senders.length
    ? await req.payload.find({
        collection: 'users',
        req,
        overrideAccess: false,
        depth: 0,
        pagination: false,
        limit: senders.length,
        where: { id: { in: senders } },
        select: { nickname: true, displayName: true },
      })
    : null
  const names = new Map(
    (members?.docs ?? []).map((member) => [member.id, member.displayName || member.nickname]),
  )
  const items: InboxItem[] = [
    ...(publicReports?.docs ?? []).map((report) => ({
      id: report.id,
      type: 'public' as const,
      createdAt: report.createdAt,
      subject: `${report.nickname} in ${report.roomSlug}`,
      reason: report.reasons?.map(reportReasonLabel).join(', ') || 'Not specified',
      status:
        report.status === 'hidden' || report.status === 'open' ? 'Needs review' : report.status,
      reporterCount: report.reporterCount,
    })),
    ...(personReports?.docs ?? []).map((report) => ({
      id: report.id,
      type: 'person' as const,
      createdAt: report.createdAt,
      subject: report.nickname,
      reason: reportReasonLabel(report.reason),
      status: report.status === 'open' ? 'Needs review' : report.status,
    })),
    ...(privateReports?.docs ?? []).map((report) => ({
      id: report.id,
      type: 'private' as const,
      createdAt: report.createdAt,
      subject: names.get(report.sender) || `Member #${report.sender}`,
      reason: reportReasonLabel(report.reason),
      status:
        report.reviewStatus === 'open'
          ? 'Needs review'
          : report.reviewStatus || 'No recorded outcome',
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

export async function getModerationCounts(req: PayloadRequest) {
  if (req.user?.role !== 'super-admin') throw new Forbidden(req.t)
  const options = { req, overrideAccess: false }
  const [publicAll, personAll, privateAll, bans, publicNeeds, personNeeds, privateNeeds] =
    await Promise.all([
      req.payload.count({ ...options, collection: 'reports' }),
      req.payload.count({ ...options, collection: 'person-reports' }),
      req.payload.count({ ...options, collection: 'member-message-reports' }),
      req.payload.count({ ...options, collection: 'bans' }),
      req.payload.count({
        ...options,
        collection: 'reports',
        where: statusWhere('public', 'needs'),
      }),
      req.payload.count({
        ...options,
        collection: 'person-reports',
        where: statusWhere('person', 'needs'),
      }),
      req.payload.count({
        ...options,
        collection: 'member-message-reports',
        where: statusWhere('private', 'needs'),
      }),
    ])
  return {
    all: publicAll.totalDocs + personAll.totalDocs + privateAll.totalDocs,
    needs: publicNeeds.totalDocs + personNeeds.totalDocs + privateNeeds.totalDocs,
    bans: bans.totalDocs,
  }
}

export function inboxURL(route: string, filters: InboxFilters): string {
  const params = new URLSearchParams()
  if (filters.type) params.set('type', filters.type)
  if (filters.status) params.set('status', filters.status)
  if (filters.search) params.set('search', filters.search)
  if (filters.cursor) {
    params.set('before', filters.cursor.date)
    params.set('beforeType', filters.cursor.type)
    params.set('beforeId', String(filters.cursor.id))
  }
  const query = params.toString()
  return `${route}/moderation-inbox${query ? `?${query}` : ''}`
}
