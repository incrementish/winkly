import { sql } from '@payloadcms/db-postgres'
import { APIError, type Endpoint, type PayloadRequest } from 'payload'
import { z } from 'zod'
import { ROOM_CATEGORIES, sortCategoryRooms } from '../../../shared/roomCategories.mjs'
import { categoryOrderSchema } from './globals/RoomDirectorySettings'
import type { PublicRoom } from './payload-types'

const requestSchema = z
  .object({
    language: z.enum(['en', 'da', 'de']),
    categoryOrder: categoryOrderSchema.optional(),
    originalCategoryOrder: categoryOrderSchema.optional(),
    rooms: z.array(
      z.object({
        id: z.number().int().positive(),
        updatedAt: z.string().datetime({ offset: true }),
        category: z.enum(ROOM_CATEGORIES),
        isRegion: z.boolean(),
        original: z.object({
          name: z.string(),
          category: z.enum(ROOM_CATEGORIES),
          isRegion: z.boolean(),
          displayOrder: z.number().int().positive().nullable(),
        }),
      }),
    ),
  })
  .refine(
    (input) => (input.categoryOrder === undefined) === (input.originalCategoryOrder === undefined),
  )

type DirectoryRequest = z.infer<typeof requestSchema>
type RoomPlacement = Pick<
  PublicRoom,
  'id' | 'category' | 'isRegion' | 'displayOrder' | 'updatedAt' | 'name'
>

function section(category: string, isRegion: boolean | null | undefined) {
  return `${category}:${Boolean(isRegion)}`
}

export function roomDirectoryChanges(
  current: RoomPlacement[],
  request: DirectoryRequest,
): { id: number; category: PublicRoom['category']; isRegion: boolean; displayOrder: number }[] {
  const currentById = new Map(current.map((room) => [room.id, room]))
  if (
    currentById.size !== request.rooms.length ||
    new Set(request.rooms.map((room) => room.id)).size !== request.rooms.length ||
    request.rooms.some((room) => {
      const currentRoom = currentById.get(room.id)
      return (
        !currentRoom ||
        currentRoom.updatedAt !== room.updatedAt ||
        currentRoom.name !== room.original.name ||
        currentRoom.category !== room.original.category ||
        Boolean(currentRoom.isRegion) !== room.original.isRegion ||
        (currentRoom.displayOrder ?? null) !== room.original.displayOrder
      )
    })
  )
    throw new APIError('rooms_changed', 409)

  const before = new Map<string, number[]>()
  for (const room of sortCategoryRooms(current, request.language)) {
    const key = section(room.category, room.isRegion)
    const group = before.get(key) ?? []
    group.push(room.id)
    before.set(key, group)
  }
  const after = new Map<string, DirectoryRequest['rooms']>()
  for (const room of request.rooms) {
    const key = section(room.category, room.isRegion)
    const group = after.get(key) ?? []
    group.push(room)
    after.set(key, group)
  }
  return [...after.entries()].flatMap(([key, rooms]) => {
    const previous = before.get(key) ?? []
    if (
      previous.length === rooms.length &&
      rooms.every((room, index) => room.id === previous[index])
    )
      return []
    return rooms.flatMap((room, index) => {
      const old = currentById.get(room.id)
      const displayOrder = index + 1
      return old?.category === room.category &&
        Boolean(old.isRegion) === room.isRegion &&
        old.displayOrder === displayOrder
        ? []
        : [{ id: room.id, category: room.category, isRegion: room.isRegion, displayOrder }]
    })
  })
}

async function saveRoomDirectory(req: PayloadRequest, input: DirectoryRequest) {
  const { payload } = req
  const transaction = await payload.db.beginTransaction()
  if (transaction === null) throw new Error('Room ordering requires database transactions')
  req.transactionID = transaction
  try {
    const session = payload.db.sessions?.[transaction]
    if (
      !session ||
      typeof session.db !== 'object' ||
      session.db === null ||
      !('execute' in session.db) ||
      typeof session.db.execute !== 'function'
    )
      throw new Error('Room ordering requires a database transaction')
    await session.db.execute(
      input.categoryOrder
        ? sql`LOCK TABLE "public_rooms", "room_directory_settings" IN SHARE ROW EXCLUSIVE MODE`
        : sql`LOCK TABLE "public_rooms" IN SHARE ROW EXCLUSIVE MODE`,
    )
    let categoryOrder: z.infer<typeof categoryOrderSchema> | undefined
    if (input.categoryOrder) {
      if (!input.originalCategoryOrder) throw new APIError('invalid_room_directory', 400)
      const settings = await payload.findGlobal({
        slug: 'room-directory-settings',
        overrideAccess: false,
        req,
      })
      const current = categoryOrderSchema.parse(settings.categoryOrder)
      if (current.some((category, index) => category !== input.originalCategoryOrder?.[index]))
        throw new APIError('rooms_changed', 409)
      categoryOrder = input.categoryOrder
      if (current.some((category, index) => category !== input.categoryOrder?.[index])) {
        await payload.updateGlobal({
          slug: 'room-directory-settings',
          data: { categoryOrder },
          overrideAccess: false,
          req,
        })
      }
    }
    const { docs } = await payload.find({
      collection: 'public-rooms',
      locale: input.language,
      depth: 0,
      pagination: false,
      overrideAccess: false,
      req,
    })
    const changes = roomDirectoryChanges(docs, input)
    const saved = new Map(docs.map((room) => [room.id, room]))
    for (const { id, ...data } of changes) {
      const updated = await payload.update({
        collection: 'public-rooms',
        id,
        data,
        overrideAccess: false,
        req,
      })
      saved.set(id, updated)
    }
    await payload.db.commitTransaction(transaction)
    return {
      ...(categoryOrder && { categoryOrder }),
      rooms: [...saved.values()].map(({ id, updatedAt, category, isRegion, displayOrder }) => ({
        id,
        updatedAt,
        category,
        isRegion: Boolean(isRegion),
        displayOrder: displayOrder ?? null,
      })),
    }
  } catch (error) {
    await payload.db.rollbackTransaction(transaction)
    throw error
  } finally {
    req.transactionID = undefined
  }
}

export const roomDirectoryEndpoint: Endpoint = {
  path: '/room-directory',
  method: 'post',
  handler: async (req) => {
    if (req.user?.role !== 'super-admin')
      return Response.json({ error: 'forbidden' }, { status: 403 })
    try {
      const parsed = requestSchema.safeParse(await req.json?.())
      if (!parsed.success) throw new APIError('invalid_room_directory', 400)
      return Response.json(await saveRoomDirectory(req, parsed.data))
    } catch (error) {
      if (error instanceof SyntaxError)
        return Response.json({ error: 'invalid_room_directory' }, { status: 400 })
      if (error instanceof APIError)
        return Response.json({ error: error.message }, { status: error.status })
      req.payload.logger.error({ err: error }, 'Failed to save room order')
      return Response.json({ error: 'unavailable' }, { status: 503 })
    }
  },
}
