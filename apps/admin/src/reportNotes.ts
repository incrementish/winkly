import { sql } from '@payloadcms/db-postgres'
import { APIError, type Endpoint } from 'payload'
import { z } from 'zod'
import { reportNoteSchema, reportReasonSchema } from '../../../shared/reportDetails.mjs'

const submission = z.object({
  messageId: z.string().min(1).max(64),
  reason: reportReasonSchema,
  note: reportNoteSchema,
})

export const reportNotesEndpoint: Endpoint = {
  path: '/report-notes',
  method: 'post',
  handler: async (req) => {
    if (req.user?.role !== 'service') return Response.json({ error: 'forbidden' }, { status: 403 })
    const { payload } = req
    let transaction: string | number | null = null
    try {
      const body = submission.safeParse(await req.json?.())
      if (!body.success || !body.data.note) throw new APIError('invalid_report', 400)
      transaction = await payload.db.beginTransaction()
      if (transaction === null) throw new Error('Report notes require database transactions')
      req.transactionID = transaction
      const session = payload.db.sessions?.[transaction]
      if (
        !session ||
        typeof session.db !== 'object' ||
        session.db === null ||
        !('execute' in session.db) ||
        typeof session.db.execute !== 'function'
      )
        throw new Error('Report notes require a database transaction')
      const { messageId, reason, note } = body.data
      await session.db.execute(sql`SELECT pg_advisory_xact_lock(980032, hashtext(${messageId}))`)
      const report = (
        await payload.find({
          collection: 'reports',
          where: { messageId: { equals: messageId } },
          depth: 0,
          limit: 1,
          req,
        })
      ).docs[0]
      if (!report) throw new APIError('message_not_found', 404)
      const notes = report.notes ?? []
      if (!notes.some((value) => value.reason === reason && value.note === note))
        await payload.update({
          collection: 'reports',
          id: report.id,
          data: { notes: [...notes, { reason, note }] },
          req,
        })
      await payload.db.commitTransaction(transaction)
      return Response.json({ ok: true })
    } catch (error) {
      if (transaction !== null) await payload.db.rollbackTransaction(transaction)
      if (error instanceof APIError)
        return Response.json({ error: error.message }, { status: error.status })
      payload.logger.error({ err: error }, 'Failed to save report explanation')
      return Response.json({ error: 'unavailable' }, { status: 503 })
    } finally {
      req.transactionID = undefined
    }
  },
}
