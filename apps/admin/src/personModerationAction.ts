import { sql } from '@payloadcms/db-postgres'
import { APIError, type Endpoint, type PayloadRequest } from 'payload'
import { z } from 'zod'
import { env } from './env'
import { lockMembers } from './memberLock'
import { getPersonModerationCase, type PersonCaseReport } from './personModeration'

const reference = z.object({
  type: z.enum(['public', 'person', 'private']),
  id: z.number().int().positive(),
  updatedAt: z.iso.datetime({ offset: true }),
})
const banChoice = z.discriminatedUnion('mode', [
  z.object({
    mode: z.literal('create'),
    duration: z.union([z.literal('permanent'), z.number().int().min(1).max(36500)]),
    reason: z.string().trim().max(1000),
  }),
  z.object({
    mode: z.literal('keep'),
    id: z.number().int().positive(),
    confirmExpired: z.boolean(),
  }),
  z.object({
    mode: z.literal('update'),
    id: z.number().int().positive(),
    duration: z.union([z.literal('permanent'), z.number().int().min(1).max(36500)]),
    reason: z.string().trim().max(1000),
    confirmShorter: z.boolean(),
  }),
])
const actionSchema = z.object({
  type: reference.shape.type,
  id: z.number().int().positive(),
  reports: z.array(reference).min(1),
  bans: z.array(
    z.object({ id: z.number().int().positive(), updatedAt: z.iso.datetime({ offset: true }) }),
  ),
  action: z.enum(['dismiss', 'action', 'ban']),
  ban: banChoice.optional(),
  confirmed: z.literal(true),
})

function reportSnapshot(reports: PersonCaseReport[]) {
  return reports.map(({ type, doc }) => `${type}:${doc.id}:${doc.updatedAt}`).sort()
}

async function lockCase(
  req: PayloadRequest,
  reports: PersonCaseReport[],
  targets: string[],
  banIds: number[],
) {
  const transaction = await req.transactionID
  const session = transaction == null ? undefined : req.payload.db.sessions?.[transaction]
  if (
    !session ||
    typeof session.db !== 'object' ||
    session.db === null ||
    !('execute' in session.db) ||
    typeof session.db.execute !== 'function'
  )
    throw new Error('Moderation requires a database transaction')
  for (const { type, doc } of [...reports].sort(
    (a, b) => a.type.localeCompare(b.type) || a.doc.id - b.doc.id,
  )) {
    if (type === 'public')
      await session.db.execute(sql`SELECT id FROM "reports" WHERE id = ${doc.id} FOR UPDATE`)
    else if (type === 'person')
      await session.db.execute(sql`SELECT id FROM "person_reports" WHERE id = ${doc.id} FOR UPDATE`)
    else
      await session.db.execute(
        sql`SELECT id FROM "member_message_reports" WHERE id = ${doc.id} FOR UPDATE`,
      )
  }
  for (const target of targets.sort())
    await session.db.execute(sql`SELECT pg_advisory_xact_lock(980035, hashtext(${target}))`)
  for (const id of banIds.sort((a, b) => a - b))
    await session.db.execute(sql`SELECT id FROM "bans" WHERE id = ${id} FOR UPDATE`)
}

export const personModerationActionEndpoint: Endpoint = {
  path: '/person-moderation-action',
  method: 'post',
  handler: async (req) => {
    if (req.user?.role !== 'super-admin')
      return Response.json({ error: 'forbidden' }, { status: 403 })
    let transaction: string | number | null = null
    try {
      const parsed = actionSchema.safeParse(await req.json?.())
      if (!parsed.success) throw new APIError('invalid_request', 400)
      const input = parsed.data
      if ((input.action === 'ban') !== Boolean(input.ban))
        throw new APIError('invalid_request', 400)
      transaction = await req.payload.db.beginTransaction()
      if (transaction === null) throw new Error('Moderation requires a database transaction')
      req.transactionID = transaction
      const initial = await getPersonModerationCase(req, input.type, input.id)
      if (!initial || initial.ambiguous) throw new APIError('case_changed', 409)
      if (initial.target?.kind === 'member') await lockMembers(req, [initial.target.value])
      await lockCase(
        req,
        initial.reports,
        input.action === 'ban'
          ? [
              ...initial.hashes.map((value) => `identifier:${value}`),
              ...(initial.target?.kind === 'member' ? [`member:${initial.target.value}`] : []),
            ]
          : [],
        input.action === 'ban' ? initial.bans.map((ban) => ban.id) : [],
      )
      const current = await getPersonModerationCase(req, input.type, input.id)
      if (!current || current.ambiguous) throw new APIError('case_changed', 409)
      const expected = input.reports
        .map(({ type, id, updatedAt }) => `${type}:${id}:${updatedAt}`)
        .sort()
      if (JSON.stringify(expected) !== JSON.stringify(reportSnapshot(current.reports)))
        throw new APIError('case_changed', 409)
      if (
        current.reports.some(
          (report) => report.type === 'private' && Date.parse(report.doc.expiresAt) <= Date.now(),
        )
      )
        throw new APIError('case_changed', 409)

      let banId: number | undefined
      if (input.action === 'ban' && input.ban) {
        const expectedBans = input.bans.map(({ id, updatedAt }) => `${id}:${updatedAt}`).sort()
        const actualBans = current.bans.map((ban) => `${ban.id}:${ban.updatedAt}`).sort()
        if (JSON.stringify(expectedBans) !== JSON.stringify(actualBans))
          throw new APIError('case_changed', 409)
        const choice = input.ban
        if (choice.mode === 'create') {
          if (current.bans.length || !current.target) throw new APIError('case_changed', 409)
          if (current.target.kind === 'member') {
            if (env.MEMBER_BANS_ENABLED !== 'true') throw new APIError('member_bans_disabled', 503)
            const member = await req.payload.findByID({
              collection: 'users',
              id: current.target.value,
              req,
              overrideAccess: false,
              depth: 0,
              disableErrors: true,
              select: { nickname: true },
            })
            if (!member) throw new APIError('member_not_found', 409)
          }
          const ban = await req.payload.create({
            collection: 'bans',
            req,
            overrideAccess: false,
            data: {
              ...(current.target.kind === 'member'
                ? { memberId: current.target.value }
                : { identifierHash: current.target.value }),
              reason: choice.reason || null,
              expiresAt:
                choice.duration === 'permanent'
                  ? null
                  : new Date(Date.now() + choice.duration * 86400000).toISOString(),
            },
          })
          banId = ban.id
        } else {
          const existing = current.bans.find((ban) => ban.id === choice.id)
          if (!existing) throw new APIError('case_changed', 409)
          if (!(
            (existing.memberId &&
              current.target?.kind === 'member' &&
              existing.memberId === current.target.value) ||
            (existing.identifierHash && current.hashes.includes(existing.identifierHash))
          ))
            throw new APIError('ban_not_matching', 409)
          if (choice.mode === 'keep') {
            if (
              existing.expiresAt &&
              Date.parse(existing.expiresAt) <= Date.now() &&
              !choice.confirmExpired
            )
              throw new APIError('confirm_expired', 400)
          } else {
            if (existing.memberId) {
              if (env.MEMBER_BANS_ENABLED !== 'true')
                throw new APIError('member_bans_disabled', 503)
              const member = await req.payload.findByID({
                collection: 'users',
                id: existing.memberId,
                req,
                overrideAccess: false,
                depth: 0,
                disableErrors: true,
                select: { nickname: true },
              })
              if (!member) throw new APIError('member_not_found', 409)
            }
            const expiresAt =
              choice.duration === 'permanent'
                ? null
                : new Date(Date.now() + choice.duration * 86400000).toISOString()
            const shorter =
              expiresAt !== null &&
              (!existing.expiresAt || Date.parse(expiresAt) < Date.parse(existing.expiresAt))
            if (shorter && !choice.confirmShorter) throw new APIError('confirm_shorter', 400)
            await req.payload.update({
              collection: 'bans',
              id: existing.id,
              req,
              overrideAccess: false,
              overrideLock: false,
              data: { expiresAt, reason: choice.reason || null },
            })
          }
          banId = existing.id
        }
      }

      const status = input.action === 'dismiss' ? 'dismissed' : 'actioned'
      for (const { type, doc } of current.reports) {
        const newBan = banId && !doc.banId ? { banId } : {}
        if (type === 'private')
          await req.payload.update({
            collection: 'member-message-reports',
            id: doc.id,
            req,
            overrideAccess: true,
            overrideLock: false,
            data: { reviewStatus: status, ...newBan },
          })
        else
          await req.payload.update({
            collection: type === 'public' ? 'reports' : 'person-reports',
            id: doc.id,
            req,
            overrideAccess: false,
            overrideLock: false,
            data: { status, ...newBan },
          })
      }
      if (
        current.reports.some(
          (report) => report.type === 'private' && Date.parse(report.doc.expiresAt) <= Date.now(),
        )
      )
        throw new APIError('case_changed', 409)
      await req.payload.db.commitTransaction(transaction)
      transaction = null
      return Response.json({ ok: true, count: current.reports.length, banId })
    } catch (error) {
      if (transaction !== null) await req.payload.db.rollbackTransaction(transaction)
      if (error instanceof SyntaxError)
        return Response.json({ error: 'invalid_request' }, { status: 400 })
      if (error instanceof APIError && error.status === 423)
        return Response.json({ error: 'report_locked' }, { status: 423 })
      if (error instanceof APIError)
        return Response.json({ error: error.message }, { status: error.status })
      req.payload.logger.error('Failed to apply person moderation action')
      return Response.json({ error: 'unavailable' }, { status: 503 })
    } finally {
      req.transactionID = undefined
    }
  },
}
