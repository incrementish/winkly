import {
  Forbidden,
  type CollectionSlug,
  type DataFromCollectionSlug,
  type PayloadRequest,
  type Where,
} from 'payload'
import type { ReportType } from './guidedBan'
import type { Ban, MemberMessageReport, PersonReport, Report } from './payload-types'

export type PersonCaseReport =
  | { type: 'public'; doc: Report }
  | { type: 'person'; doc: PersonReport }
  | { type: 'private'; doc: MemberMessageReport }

export type PersonCaseTarget =
  { kind: 'member'; value: number } | { kind: 'identifier'; value: string }

async function findAll<C extends CollectionSlug>(req: PayloadRequest, collection: C, where: Where) {
  const docs: DataFromCollectionSlug<C>[] = []
  let page = 1
  for (;;) {
    const result = await req.payload.find({
      collection,
      req,
      overrideAccess: false,
      depth: 0,
      limit: 100,
      page,
      sort: 'id',
      where,
    })
    docs.push(...result.docs)
    if (!result.hasNextPage) return docs
    page++
  }
}

export async function getPersonModerationCase(req: PayloadRequest, type: ReportType, id: number) {
  if (req.user?.role !== 'super-admin') throw new Forbidden(req.t)
  const options = { id, req, overrideAccess: false, depth: 0, disableErrors: true }
  const seed =
    type === 'person'
      ? await req.payload.findByID({ ...options, collection: 'person-reports' })
      : type === 'public'
        ? await req.payload.findByID({ ...options, collection: 'reports' })
        : await req.payload.findByID({ ...options, collection: 'member-message-reports' })
  if (!seed) return null

  const identities = new Set<string>()
  const memberIds = new Set<number>()
  if ('guestId' in seed && seed.guestId) identities.add(seed.guestId)
  if ('target' in seed && seed.target) identities.add(seed.target)
  if ('targetMember' in seed && seed.targetMember) memberIds.add(seed.targetMember)
  if ('sender' in seed) memberIds.add(seed.sender)

  const people = new Map<number, PersonReport>()
  const addPeople = (reports: PersonReport[]) => {
    for (const report of reports) {
      people.set(report.id, report)
      if (report.target) identities.add(report.target)
      if (report.targetMember) memberIds.add(report.targetMember)
    }
  }
  let previousSize = -1
  while (previousSize !== identities.size + memberIds.size) {
    previousSize = identities.size + memberIds.size
    const conditions: Where[] = []
    if (identities.size) conditions.push({ target: { in: [...identities] } })
    if (memberIds.size) conditions.push({ targetMember: { in: [...memberIds] } })
    if (conditions.length) addPeople(await findAll(req, 'person-reports', { or: conditions }))
  }
  const ambiguous = memberIds.size > 1
  const memberId = memberIds.size === 1 ? [...memberIds][0] : null
  const publicReports = identities.size
    ? await findAll(req, 'reports', { guestId: { in: [...identities] } })
    : []
  const privateReports =
    memberId && !ambiguous
      ? await findAll(req, 'member-message-reports', { sender: { equals: memberId } })
      : []
  if (type === 'person' && 'target' in seed) people.set(seed.id, seed)
  if (type === 'public' && 'messageId' in seed && !publicReports.some((item) => item.id === id))
    publicReports.push(seed)
  if (type === 'private' && 'sender' in seed && !privateReports.some((item) => item.id === id))
    privateReports.push(seed)

  const reports: PersonCaseReport[] = [
    ...[...people.values()].map((doc) => ({ type: 'person' as const, doc })),
    ...publicReports.map((doc) => ({ type: 'public' as const, doc })),
    ...privateReports.map((doc) => ({ type: 'private' as const, doc })),
  ].sort((a, b) => b.doc.createdAt.localeCompare(a.doc.createdAt) || b.doc.id - a.doc.id)

  const hashes = [
    ...new Set(
      publicReports
        .map((report) => report.senderHash?.trim())
        .filter((hash): hash is string => Boolean(hash)),
    ),
  ]
  const target: PersonCaseTarget | null = ambiguous
    ? null
    : memberId
      ? { kind: 'member', value: memberId }
      : hashes.length === 1
        ? { kind: 'identifier', value: hashes[0] }
        : null
  const banConditions: Where[] = []
  if (memberId && !ambiguous) banConditions.push({ memberId: { equals: memberId } })
  if (hashes.length) banConditions.push({ identifierHash: { in: hashes } })
  const recordedIds = [...new Set(reports.flatMap(({ doc }) => (doc.banId ? [doc.banId] : [])))]
  if (recordedIds.length) banConditions.push({ id: { in: recordedIds } })
  const bans: Ban[] = banConditions.length ? await findAll(req, 'bans', { or: banConditions }) : []
  const member =
    memberId && !ambiguous
      ? await req.payload.findByID({
          collection: 'users',
          id: memberId,
          req,
          overrideAccess: false,
          depth: 0,
          disableErrors: true,
          select: { displayName: true, nickname: true },
        })
      : null
  const label = member
    ? member.displayName || member.nickname
    : 'nickname' in seed
      ? seed.nickname
      : `Member #${seed.sender}`

  return {
    asOf: Date.now(),
    label,
    reports,
    bans,
    target,
    ambiguous,
    hasStableIdentity: identities.size > 0 || memberId !== null,
    hashes,
  }
}
