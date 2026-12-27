import { APIError, type Endpoint, type PayloadRequest } from 'payload'
import { sql } from '@payloadcms/db-postgres'
import { z } from 'zod'
import { ageFromBirthDate } from '../../../shared/chatProtocol.mjs'
import {
  memberCommandSchema,
  memberReplySchema,
  type MemberCommand,
  type MemberReply,
} from '../../../shared/memberProtocol.mjs'

export async function lockStaffProfile(req: PayloadRequest, id: number): Promise<void> {
  if (!Number.isInteger(id) || id <= 0 || id > 2147483647) throw new Error('Invalid staff identity')
  const transaction = await req.transactionID
  const session = transaction == null ? undefined : req.payload.db.sessions?.[transaction]
  if (
    !session ||
    typeof session.db !== 'object' ||
    session.db === null ||
    !('execute' in session.db) ||
    typeof session.db.execute !== 'function'
  )
    throw new Error('Staff profile operations require a database transaction')
  await session.db.execute(sql`SELECT pg_advisory_xact_lock(980032, ${id})`)
}

async function perform(
  req: PayloadRequest,
  actor: number,
  command: MemberCommand,
): Promise<MemberReply> {
  const { payload } = req
  const transaction = await payload.db.beginTransaction()
  if (transaction === null) throw new Error('Staff profiles require database transactions')
  req.transactionID = transaction
  try {
    await lockStaffProfile(req, actor)
    const staff = await payload.findByID({
      collection: 'admins',
      id: actor,
      depth: 0,
      req,
      disableErrors: true,
    })
    if (!staff?.displayName || !['moderator', 'super-admin'].includes(staff.role))
      throw new APIError('invalid_token', 401)
    const existing = (
      await payload.find({
        collection: 'staff-profiles',
        where: { staff: { equals: actor } },
        depth: 0,
        limit: 1,
        req,
      })
    ).docs[0]
    const now = Date.now()
    let reply: MemberReply
    if (command.action === 'gallery' && command.target === 'self') {
      reply = {
        kind: 'gallery',
        revision: existing?.galleryRevision ?? null,
        images: z
          .array(z.string())
          .max(5)
          .parse(existing?.gallery ?? []),
        now,
      }
    } else if (command.action === 'save-gallery') {
      if ((existing?.galleryRevision ?? null) !== command.revision)
        throw new APIError('gallery_changed', 409)
      const revision = crypto.randomUUID()
      const data = { staff: actor, galleryRevision: revision, gallery: command.images }
      if (existing)
        await payload.update({ collection: 'staff-profiles', id: existing.id, data, req })
      else await payload.create({ collection: 'staff-profiles', data, req })
      reply = { kind: 'gallery', revision, images: command.images, now }
    } else if (
      command.action === 'save-profile' ||
      (command.action === 'profile' && command.target === 'self')
    ) {
      let profile = existing
      if (command.action === 'save-profile') {
        const data = {
          staff: actor,
          bio: command.bio,
          interests: command.interests,
          languages: command.languages,
          cityRegion: command.cityRegion,
          ...(command.country === undefined ? {} : { country: command.country }),
          ...(command.openTo === undefined ? {} : { openTo: command.openTo }),
          ...(command.interestedIn === undefined ? {} : { interestedIn: command.interestedIn }),
          ...(command.sexualInterests === undefined
            ? {}
            : { sexualInterests: command.sexualInterests }),
        }
        profile = existing
          ? await payload.update({ collection: 'staff-profiles', id: existing.id, data, req })
          : await payload.create({ collection: 'staff-profiles', data, req })
      }
      reply = {
        kind: 'profile',
        profile: {
          id: 'self',
          nickname: staff.displayName,
          avatar: staff.avatar ?? null,
          picture: staff.picture ?? null,
          age: staff.birthDate ? (ageFromBirthDate(staff.birthDate) ?? null) : null,
          bio: profile?.bio ?? '',
          interests: profile?.interests ?? [],
          languages: profile?.languages ?? [],
          cityRegion: profile?.cityRegion ?? '',
          country: profile?.country ?? '',
          openTo: profile?.openTo ?? [],
          interestedIn: profile?.interestedIn ?? [],
          sexualInterests: profile?.sexualInterests ?? [],
          owner: true,
          blocked: false,
          favorite: false,
          favoritable: false,
          canReopen: false,
          pendingIntroduction: null,
          contact: 'none',
        },
        now,
      }
    } else {
      throw new APIError('forbidden', 403)
    }
    const result = memberReplySchema.parse(reply)
    await payload.db.commitTransaction(transaction)
    return result
  } catch (error) {
    await payload.db.rollbackTransaction(transaction)
    throw error
  } finally {
    req.transactionID = undefined
  }
}

export const staffProfileActionsEndpoint: Endpoint = {
  path: '/staff-profile-actions',
  method: 'post',
  handler: async (req) => {
    if (req.user?.role !== 'service') return Response.json({ error: 'forbidden' }, { status: 403 })
    try {
      const body = z
        .object({
          actor: z.number().int().positive(),
          command: memberCommandSchema,
        })
        .safeParse(await req.json?.())
      if (!body.success) return Response.json({ error: 'invalid_member_request' }, { status: 400 })
      return Response.json(await perform(req, body.data.actor, body.data.command))
    } catch (error) {
      if (error instanceof APIError)
        return Response.json({ error: error.message }, { status: error.status })
      req.payload.logger.error({ err: error }, 'Staff profile request failed')
      return Response.json({ error: 'unavailable' }, { status: 503 })
    }
  },
}
