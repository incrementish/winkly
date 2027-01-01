import { sql } from '@payloadcms/db-postgres'
import { APIError, type Endpoint } from 'payload'
import { z } from 'zod'

const reviewSchema = z.object({
  type: z.enum(['public', 'person', 'private']),
  id: z.number().int().positive(),
  updatedAt: z.iso.datetime({ offset: true }),
  status: z.enum(['open', 'dismissed', 'actioned']),
})

export const moderationReviewEndpoint: Endpoint = {
  path: '/moderation-review',
  method: 'post',
  handler: async (req) => {
    if (req.user?.role !== 'super-admin')
      return Response.json({ error: 'forbidden' }, { status: 403 })
    let transaction: string | number | null = null
    try {
      const parsed = reviewSchema.safeParse(await req.json?.())
      if (!parsed.success) throw new APIError('invalid_request', 400)
      const { type, id, updatedAt, status } = parsed.data
      transaction = await req.payload.db.beginTransaction()
      if (transaction === null) throw new Error('Review requires a database transaction')
      req.transactionID = transaction
      const session = req.payload.db.sessions?.[transaction]
      if (
        !session ||
        typeof session.db !== 'object' ||
        session.db === null ||
        !('execute' in session.db) ||
        typeof session.db.execute !== 'function'
      )
        throw new Error('Review requires a database transaction')
      if (type === 'public')
        await session.db.execute(sql`SELECT id FROM "reports" WHERE id = ${id} FOR UPDATE`)
      else if (type === 'person')
        await session.db.execute(sql`SELECT id FROM "person_reports" WHERE id = ${id} FOR UPDATE`)
      else
        await session.db.execute(
          sql`SELECT id FROM "member_message_reports" WHERE id = ${id} FOR UPDATE`,
        )

      const collection =
        type === 'public'
          ? 'reports'
          : type === 'person'
            ? 'person-reports'
            : 'member-message-reports'
      const report = await req.payload.findByID({
        collection,
        id,
        req,
        overrideAccess: false,
        depth: 0,
        disableErrors: true,
      })
      if (!report || report.updatedAt !== updatedAt) throw new APIError('report_changed', 409)
      if (type === 'private') {
        await req.payload.update({
          collection: 'member-message-reports',
          id,
          data: { reviewStatus: status },
          req,
          overrideAccess: true,
          overrideLock: false,
        })
      } else if (type === 'person') {
        await req.payload.update({
          collection: 'person-reports',
          id,
          data: { status },
          req,
          overrideAccess: false,
          overrideLock: false,
        })
      } else {
        const visibility = 'visibilityAtReport' in report ? report.visibilityAtReport : null
        await req.payload.update({
          collection: 'reports',
          id,
          data: { status: status === 'open' && visibility === 'hidden' ? 'hidden' : status },
          req,
          overrideAccess: false,
          overrideLock: false,
        })
      }
      await req.payload.db.commitTransaction(transaction)
      transaction = null
      return Response.json({ ok: true })
    } catch (error) {
      if (transaction !== null) await req.payload.db.rollbackTransaction(transaction)
      if (error instanceof SyntaxError)
        return Response.json({ error: 'invalid_request' }, { status: 400 })
      if (error instanceof APIError && error.status === 423)
        return Response.json({ error: 'report_locked' }, { status: 423 })
      if (error instanceof APIError)
        return Response.json({ error: error.message }, { status: error.status })
      req.payload.logger.error('Failed to save moderation outcome')
      return Response.json({ error: 'unavailable' }, { status: 503 })
    } finally {
      req.transactionID = undefined
    }
  },
}
