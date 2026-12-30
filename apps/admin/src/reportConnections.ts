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

function relatedLinks(adminRoute: string, target?: string | null, targetMember?: number | null) {
  return [
    ...(target
      ? [
          {
            label: 'Person reports about this identity',
            href: collectionURL(adminRoute, 'person-reports', [
              { field: 'target', operator: 'equals', value: target },
            ]),
          },
          {
            label: 'Public message reports about this identity',
            href: collectionURL(adminRoute, 'reports', [
              { field: 'guestId', operator: 'equals', value: target },
            ]),
          },
        ]
      : []),
    ...(targetMember
      ? [
          {
            label: 'Person reports about this member',
            href: collectionURL(adminRoute, 'person-reports', [
              { field: 'targetMember', operator: 'equals', value: targetMember },
            ]),
          },
          {
            label: 'Private message reports about this member',
            href: collectionURL(adminRoute, 'member-message-reports', [
              { field: 'sender', operator: 'equals', value: targetMember },
            ]),
          },
        ]
      : []),
  ]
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
    select: { target: true, targetMember: true, messages: true },
  })
  if (!report) return null

  const parsed =
    report.messages == null
      ? { success: true as const, data: [] }
      : reportMessageReferenceSchema.array().max(REPORT_MESSAGE_LIMIT).safeParse(report.messages)
  const references = parsed.success ? parsed.data : []
  const roomReferences = references.filter((reference) => reference.kind === 'room')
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
    return {
      kind: 'private' as const,
      key: reference.key,
      href: report.targetMember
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
