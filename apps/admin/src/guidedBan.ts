import { sql } from '@payloadcms/db-postgres'
import { APIError, Forbidden, type Endpoint, type PayloadRequest } from 'payload'
import { z } from 'zod'
import { env } from './env'
import { lockMembers } from './memberLock'

export const reportTypeSchema = z.enum(['public', 'person', 'private'])
export type ReportType = z.infer<typeof reportTypeSchema>

const targetSchema = z.discriminatedUnion('kind', [
  z.object({ kind: z.literal('identifier'), value: z.string().min(1) }),
  z.object({ kind: z.literal('member'), value: z.number().int().positive().max(2147483647) }),
])

const requestSchema = z.object({
  type: reportTypeSchema,
  id: z.number().int().positive(),
  updatedAt: z.iso.datetime({ offset: true }),
  target: targetSchema,
  reason: z.string().trim().max(1000),
  duration: z.union([z.literal('permanent'), z.number().int().min(1).max(36500)]),
  confirmed: z.literal(true),
})

type BanTarget = z.infer<typeof targetSchema>
type BanPreview = {
  label: string
  updatedAt: string
  target: BanTarget | null
  unavailable?: string
}

export async function guidedBanPreview(
  req: PayloadRequest,
  type: ReportType,
  id: number,
): Promise<BanPreview | null> {
  if (req.user?.role !== 'super-admin') throw new Forbidden(req.t)
  const { payload } = req
  if (type === 'public') {
    const report = await payload.findByID({
      collection: 'reports',
      id,
      req,
      overrideAccess: false,
      depth: 0,
      disableErrors: true,
      select: { nickname: true, senderHash: true, updatedAt: true },
    })
    if (!report) return null
    const hash = report.senderHash?.trim()
    return {
      label: report.nickname,
      updatedAt: report.updatedAt,
      target: hash ? { kind: 'identifier', value: hash } : null,
      ...(!hash && { unavailable: 'This report has no bannable sender identifier.' }),
    }
  }
  if (type === 'person') {
    const report = await payload.findByID({
      collection: 'person-reports',
      id,
      req,
      overrideAccess: false,
      depth: 0,
      disableErrors: true,
      select: { nickname: true, target: true, targetMember: true, updatedAt: true },
    })
    if (!report) return null
    if (report.targetMember)
      return {
        label: report.nickname,
        updatedAt: report.updatedAt,
        target: { kind: 'member', value: report.targetMember },
      }
    const reports = await payload.find({
      collection: 'reports',
      req,
      overrideAccess: false,
      depth: 0,
      pagination: false,
      where: { guestId: { equals: report.target } },
      select: { senderHash: true },
    })
    const hashes = [...new Set(reports.docs.map((item) => item.senderHash?.trim()).filter(Boolean))]
    const hash = hashes.length === 1 ? hashes[0] : undefined
    return {
      label: report.nickname,
      updatedAt: report.updatedAt,
      target: hash ? { kind: 'identifier', value: hash } : null,
      ...(!hash && {
        unavailable:
          'No single retained public-message identifier matches this guest. Review related reports instead.',
      }),
    }
  }
  const report = await payload.findByID({
    collection: 'member-message-reports',
    id,
    req,
    overrideAccess: false,
    depth: 0,
    disableErrors: true,
    select: { sender: true, updatedAt: true },
  })
  if (!report) return null
  return {
    label: `Member ${report.sender}`,
    updatedAt: report.updatedAt,
    target: { kind: 'member', value: report.sender },
  }
}

async function lockReport(req: PayloadRequest, type: ReportType, id: number, target: BanTarget) {
  const transaction = await req.transactionID
  const session = transaction == null ? undefined : req.payload.db.sessions?.[transaction]
  if (
    !session ||
    typeof session.db !== 'object' ||
    session.db === null ||
    !('execute' in session.db) ||
    typeof session.db.execute !== 'function'
  )
    throw new Error('Guided bans require a database transaction')
  if (type === 'public')
    await session.db.execute(sql`SELECT id FROM "reports" WHERE id = ${id} FOR UPDATE`)
  else if (type === 'person')
    await session.db.execute(sql`SELECT id FROM "person_reports" WHERE id = ${id} FOR UPDATE`)
  else
    await session.db.execute(
      sql`SELECT id FROM "member_message_reports" WHERE id = ${id} FOR UPDATE`,
    )
  await session.db.execute(
    sql`SELECT pg_advisory_xact_lock(980035, hashtext(${`${target.kind}:${target.value}`}))`,
  )
}

export const guidedBanEndpoint: Endpoint = {
  path: '/guided-ban',
  method: 'post',
  handler: async (req) => {
    if (req.user?.role !== 'super-admin')
      return Response.json({ error: 'forbidden' }, { status: 403 })
    let transaction: string | number | null = null
    try {
      const parsed = requestSchema.safeParse(await req.json?.())
      if (!parsed.success) throw new APIError('invalid_request', 400)
      const input = parsed.data
      if (input.target.kind === 'member' && env.MEMBER_BANS_ENABLED !== 'true')
        throw new APIError('member_bans_disabled', 503)
      transaction = await req.payload.db.beginTransaction()
      if (transaction === null) throw new Error('Guided bans require database transactions')
      req.transactionID = transaction
      if (input.target.kind === 'member') await lockMembers(req, [input.target.value])
      await lockReport(req, input.type, input.id, input.target)
      const preview = await guidedBanPreview(req, input.type, input.id)
      if (
        !preview?.target ||
        preview.updatedAt !== input.updatedAt ||
        preview.target.kind !== input.target.kind ||
        preview.target.value !== input.target.value
      )
        throw new APIError('report_changed', 409)
      if (input.target.kind === 'member') {
        const member = await req.payload.findByID({
          collection: 'users',
          id: input.target.value,
          req,
          overrideAccess: false,
          depth: 0,
          disableErrors: true,
          select: { nickname: true },
        })
        if (!member) throw new APIError('member_not_found', 409)
      }
      const existing = await req.payload.find({
        collection: 'bans',
        req,
        overrideAccess: false,
        depth: 0,
        limit: 1,
        where:
          input.target.kind === 'member'
            ? { memberId: { equals: input.target.value } }
            : { identifierHash: { equals: input.target.value } },
        select: { memberId: true },
      })
      if (existing.docs.length) throw new APIError('ban_exists', 409)
      const ban = await req.payload.create({
        collection: 'bans',
        req,
        overrideAccess: false,
        data: {
          ...(input.target.kind === 'member'
            ? { memberId: input.target.value }
            : { identifierHash: input.target.value }),
          reason: input.reason || null,
          expiresAt:
            input.duration === 'permanent'
              ? null
              : new Date(Date.now() + input.duration * 86400000).toISOString(),
        },
      })
      if (input.type === 'private')
        await req.payload.update({
          collection: 'member-message-reports',
          id: input.id,
          data: { reviewStatus: 'actioned', banId: ban.id },
          req,
          overrideAccess: true,
          overrideLock: false,
        })
      else
        await req.payload.update({
          collection: input.type === 'public' ? 'reports' : 'person-reports',
          id: input.id,
          data: { status: 'actioned', banId: ban.id },
          req,
          overrideAccess: false,
          overrideLock: false,
        })
      await req.payload.db.commitTransaction(transaction)
      transaction = null
      return Response.json({ id: ban.id })
    } catch (error) {
      if (transaction !== null) await req.payload.db.rollbackTransaction(transaction)
      if (error instanceof SyntaxError)
        return Response.json({ error: 'invalid_request' }, { status: 400 })
      if (error instanceof APIError && error.status === 423)
        return Response.json({ error: 'report_locked' }, { status: 423 })
      if (error instanceof APIError)
        return Response.json({ error: error.message }, { status: error.status })
      req.payload.logger.error('Failed to create a guided ban')
      return Response.json({ error: 'unavailable' }, { status: 503 })
    } finally {
      req.transactionID = undefined
    }
  },
}
