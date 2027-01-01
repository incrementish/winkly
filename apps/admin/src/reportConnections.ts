import { Forbidden, type PayloadRequest } from 'payload'
import {
  REPORT_MESSAGE_LIMIT,
  reportMessageReferenceSchema,
} from '../../../shared/reportDetails.mjs'

type ReportCollection = 'reports' | 'person-reports' | 'member-message-reports'

function collectionURL(
  adminRoute: string,
  collection: ReportCollection,
  conditions: Array<{ field: string; operator: 'equals' | 'like'; value: string | number }>,
) {
  const query = new URLSearchParams()
  conditions.forEach(({ field, operator, value }, index) => {
    query.set(`where[and][${index}][${field}][${operator}]`, String(value))
  })
  return `${adminRoute}/collections/${collection}?${query}`
}

export function relatedReportTargets(target?: string | null, targetMember?: number | null) {
  return [
    ...(target
      ? [
          {
            label: 'Person reports about this identity',
            collection: 'person-reports' as const,
            field: 'target',
            value: target,
          },
          {
            label: 'Public message reports about this identity',
            collection: 'reports' as const,
            field: 'guestId',
            value: target,
          },
        ]
      : []),
    ...(targetMember
      ? [
          {
            label: 'Person reports about this member',
            collection: 'person-reports' as const,
            field: 'targetMember',
            value: targetMember,
          },
          {
            label: 'Private message reports about this member',
            collection: 'member-message-reports' as const,
            field: 'sender',
            value: targetMember,
          },
        ]
      : []),
  ]
}

function relatedLinks(adminRoute: string, target?: string | null, targetMember?: number | null) {
  return relatedReportTargets(target, targetMember).map(({ label, collection, field, value }) => ({
    label,
    href: collectionURL(adminRoute, collection, [{ field, operator: 'equals', value }]),
  }))
}

export async function personReportConnections(req: PayloadRequest, id: number | string) {
  if (req.user?.role !== 'super-admin') throw new Forbidden(req.t)
  const report = await req.payload.findByID({
    collection: 'person-reports',
    id,
    req,
    overrideAccess: false,
    depth: 0,
    disableErrors: true,
    select: { reporter: true, target: true, targetMember: true, messages: true },
  })
  if (!report) return null

  const parsed =
    report.messages == null
      ? { success: true as const, data: [] }
      : reportMessageReferenceSchema.array().max(REPORT_MESSAGE_LIMIT).safeParse(report.messages)
  const references = parsed.success ? parsed.data : []
  const roomReferences = references.filter((reference) => reference.kind === 'room')
  const privateReferences = references.filter((reference) => reference.kind === 'private')
  const matches = roomReferences.length
    ? (
        await req.payload.find({
          collection: 'reports',
          req,
          overrideAccess: false,
          depth: 0,
          pagination: false,
          limit: roomReferences.length,
          where: {
            and: [
              { guestId: { equals: report.target } },
              { messageId: { in: roomReferences.map((reference) => reference.key) } },
              { roomSlug: { in: roomReferences.map((reference) => reference.roomSlug) } },
            ],
          },
          select: { messageId: true, roomSlug: true },
        })
      ).docs
    : []
  const reporter =
    privateReferences.length && report.targetMember
      ? (
          await req.payload.find({
            collection: 'member-message-reports',
            req,
            overrideAccess: false,
            depth: 0,
            pagination: false,
            limit: 1,
            where: {
              and: [
                { reporterTag: { equals: report.reporter } },
                { sender: { equals: report.targetMember } },
              ],
            },
            select: { reporter: true },
          })
        ).docs[0]?.reporter
      : undefined
  const privateMatches =
    reporter && report.targetMember
      ? (
          await req.payload.find({
            collection: 'member-message-reports',
            req,
            overrideAccess: false,
            depth: 0,
            pagination: false,
            limit: privateReferences.length,
            where: {
              and: [
                { reporterTag: { equals: report.reporter } },
                { reporter: { equals: reporter } },
                { sender: { equals: report.targetMember } },
                {
                  key: { in: privateReferences.map((reference) => `${reporter}:${reference.key}`) },
                },
              ],
            },
            select: { key: true },
          })
        ).docs
      : []
  const adminRoute = req.payload.config.routes.admin
  const evidence = references.map((reference) => {
    if (reference.kind === 'room') {
      const match = matches.find(
        (item) => item.messageId === reference.key && item.roomSlug === reference.roomSlug,
      )
      return {
        kind: 'room' as const,
        key: reference.key,
        room: reference.roomSlug,
        href: match ? `${adminRoute}/collections/reports/${match.id}` : undefined,
      }
    }
    const match = privateMatches.find((item) => item.key === `${reporter}:${reference.key}`)
    return {
      kind: 'private' as const,
      key: reference.key,
      verified: Boolean(match),
      href: match
        ? `${adminRoute}/collections/member-message-reports/${match.id}`
        : report.targetMember
          ? collectionURL(adminRoute, 'member-message-reports', [
              { field: 'sender', operator: 'equals', value: report.targetMember },
              { field: 'key', operator: 'like', value: `:${reference.key}` },
            ])
          : undefined,
    }
  })
  return {
    invalidReferences: !parsed.success,
    evidence,
    related: relatedLinks(adminRoute, report.target, report.targetMember),
  }
}

export async function publicReportConnections(req: PayloadRequest, id: number | string) {
  if (req.user?.role !== 'super-admin') throw new Forbidden(req.t)
  const report = await req.payload.findByID({
    collection: 'reports',
    id,
    req,
    overrideAccess: false,
    depth: 0,
    disableErrors: true,
    select: { guestId: true },
  })
  return report ? relatedLinks(req.payload.config.routes.admin, report.guestId) : null
}

export async function privateReportConnections(req: PayloadRequest, id: number | string) {
  if (req.user?.role !== 'super-admin') throw new Forbidden(req.t)
  const report = await req.payload.findByID({
    collection: 'member-message-reports',
    id,
    req,
    overrideAccess: false,
    depth: 0,
    disableErrors: true,
    select: { sender: true },
  })
  return report ? relatedLinks(req.payload.config.routes.admin, undefined, report.sender) : null
}
