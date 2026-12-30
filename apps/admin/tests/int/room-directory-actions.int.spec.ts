// @vitest-environment node
import { randomUUID } from 'node:crypto'
import { createLocalReq, type Payload } from 'payload'
import { afterAll, afterEach, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest'
import { roomDirectoryChanges, roomDirectoryEndpoint } from '@/roomDirectoryActions'
import type { PublicRoom } from '@/payload-types'
import { ROOM_CATEGORIES } from '../../../../shared/roomCategories.mjs'

const original = (room: PublicRoom) => ({
  id: room.id,
  updatedAt: room.updatedAt,
  category: room.category,
  isRegion: Boolean(room.isRegion),
  original: {
    name: room.name,
    category: room.category,
    isRegion: Boolean(room.isRegion),
    displayOrder: room.displayOrder ?? null,
  },
})

const sample = (id: number, name: string, order: number): PublicRoom => ({
  id,
  name,
  slug: name,
  category: 'casual',
  isRegion: false,
  displayOrder: order,
  createdAt: '2026-01-01T00:00:00.000Z',
  updatedAt: '2026-01-01T00:00:00.000Z',
})

describe('room ordering changes', () => {
  it('updates only changed sections and rejects a stale placement even at the same timestamp', () => {
    const first = sample(1, 'First', 1)
    const second = sample(2, 'Second', 2)
    const other = { ...sample(3, 'Other', 8), category: 'dating' as const }
    const request = {
      language: 'en' as const,
      rooms: [original(second), original(first), original(other)],
    }
    expect(roomDirectoryChanges([first, second, other], request)).toEqual([
      { id: 2, category: 'casual', isRegion: false, displayOrder: 1 },
      { id: 1, category: 'casual', isRegion: false, displayOrder: 2 },
    ])
    expect(() =>
      roomDirectoryChanges([{ ...first, displayOrder: 3 }, second, other], request),
    ).toThrow('rooms_changed')
  })
})

describe.skipIf(!process.env.TEST_DATABASE_URL)('room ordering transactions', () => {
  let payload: Payload
  let rooms: PublicRoom[]
  beforeAll(async () => {
    const { getPayload } = await import('payload')
    const { postgresAdapter } = await import('@payloadcms/db-postgres')
    const { default: config } = await import('@/payload.config')
    const options = await config
    const adapter = postgresAdapter({
      pool: { connectionString: process.env.TEST_DATABASE_URL },
      push: false,
    })
    payload = await getPayload({
      config: { ...options, db: { ...options.db, init: adapter.init } },
    })
    const count = await payload.count({ collection: 'public-rooms' })
    if (count.totalDocs !== 0) throw new Error('Room ordering tests require an empty test database')
  }, 60000)
  afterAll(async () => {
    await payload?.destroy()
  })
  beforeEach(async () => {
    rooms = []
    for (let index = 0; index < 3; index++) {
      rooms.push(
        await payload.create({
          collection: 'public-rooms',
          data: {
            name: `Room ${index}`,
            slug: `ordering-test-${randomUUID()}`,
            category: 'casual',
            displayOrder: index + 1,
          },
        }),
      )
    }
  })
  afterEach(async () => {
    vi.restoreAllMocks()
    if (rooms?.length)
      await payload.delete({
        collection: 'public-rooms',
        where: { id: { in: rooms.map((room) => room.id) } },
      })
  })
  async function call(
    submittedRooms = rooms.map(original),
    role: 'super-admin' | 'moderator' = 'super-admin',
    categoryChanges?: { categoryOrder: string[]; originalCategoryOrder: string[] },
    actorId = 1,
  ) {
    const req = await createLocalReq(
      {
        user: {
          id: actorId,
          collection: 'admins',
          email: 'room-test@example.test',
          role,
          createdAt: new Date().toISOString(),
          updatedAt: new Date().toISOString(),
        },
      },
      payload,
    )
    req.json = async () => ({ language: 'en', rooms: submittedRooms, ...categoryChanges })
    const response = await roomDirectoryEndpoint.handler(req)
    return { status: response.status, body: await response.json() }
  }
  const savedRooms = async () =>
    (
      await payload.find({
        collection: 'public-rooms',
        pagination: false,
        depth: 0,
      })
    ).docs

  it('requires a super-admin and rejects stale or incomplete snapshots without writing', async () => {
    expect((await call(undefined, 'moderator')).status).toBe(403)
    expect((await call(rooms.slice(0, 2).map(original))).status).toBe(409)
    await payload.update({ collection: 'public-rooms', id: rooms[0].id, data: { displayOrder: 5 } })
    expect((await call()).status).toBe(409)
    expect((await savedRooms()).find((room) => room.id === rooms[0].id)?.displayOrder).toBe(5)
  })

  it('atomically moves rooms across sections and rejects a concurrent stale save', async () => {
    const snapshot = rooms.map(original)
    const move = [
      snapshot[1],
      { ...snapshot[2], category: 'dating' as const, isRegion: true },
      snapshot[0],
    ]
    const [first, second] = await Promise.all([call(move), call(move)])
    expect([first.status, second.status].sort()).toEqual([200, 409])
    const successful = first.status === 200 ? first : second
    expect(
      successful.body.rooms.find((room: { id: number }) => room.id === rooms[2].id),
    ).toMatchObject({
      category: 'dating',
      isRegion: true,
      displayOrder: 1,
    })
    const saved = await savedRooms()
    expect(saved.find((room) => room.id === rooms[1].id)?.displayOrder).toBe(1)
    expect(saved.find((room) => room.id === rooms[0].id)?.displayOrder).toBe(2)
    expect(saved.find((room) => room.id === rooms[2].id)).toMatchObject({
      category: 'dating',
      isRegion: true,
      displayOrder: 1,
    })
  })

  it('respects another administrator’s room lock and rolls back the complete save', async () => {
    const other = await payload.create({
      collection: 'admins',
      data: {
        email: `room-lock-${randomUUID()}@example.test`,
        password: randomUUID(),
        role: 'super-admin',
      },
    })
    const initial = [...ROOM_CATEGORIES]
    const reversed = [...initial].reverse()
    const reordered = [original(rooms[1]), original(rooms[0]), original(rooms[2])]
    try {
      await payload.create({
        collection: 'payload-locked-documents',
        data: {
          document: { relationTo: 'public-rooms', value: rooms[0].id },
          user: { relationTo: 'admins', value: other.id },
        },
      })
      const result = await call(
        reordered,
        'super-admin',
        { categoryOrder: reversed, originalCategoryOrder: initial },
        other.id + 100000,
      )
      expect(result).toEqual({ status: 423, body: { error: 'room_locked' } })
      const saved = await savedRooms()
      expect(
        rooms.map((room) => saved.find((value) => value.id === room.id)?.displayOrder),
      ).toEqual([1, 2, 3])
      expect((await payload.findGlobal({ slug: 'room-directory-settings' })).categoryOrder).toEqual(
        initial,
      )
      expect(
        (
          await payload.count({
            collection: 'payload-locked-documents',
            where: { 'document.value': { equals: rooms[0].id } },
          })
        ).totalDocs,
      ).toBe(1)
      await payload.delete({
        collection: 'payload-locked-documents',
        where: { 'document.value': { equals: rooms[0].id } },
      })
      expect(
        (
          await call(
            reordered,
            'super-admin',
            { categoryOrder: reversed, originalCategoryOrder: initial },
            other.id + 100000,
          )
        ).status,
      ).toBe(200)
    } finally {
      await payload.delete({
        collection: 'payload-locked-documents',
        where: { 'document.value': { equals: rooms[0].id } },
      })
      await payload.updateGlobal({
        slug: 'room-directory-settings',
        data: { categoryOrder: initial },
      })
      await payload.delete({ collection: 'admins', id: other.id })
    }
  })

  it('rejects a stale individual room edit after a reorder', async () => {
    const snapshot = rooms[0].editSnapshot
    expect(typeof snapshot).toBe('string')
    expect((await call([original(rooms[1]), original(rooms[0]), original(rooms[2])])).status).toBe(
      200,
    )
    await expect(
      payload.update({
        collection: 'public-rooms',
        id: rooms[0].id,
        data: { name: 'Edited name', displayOrder: rooms[0].displayOrder, editSnapshot: snapshot },
      }),
    ).rejects.toMatchObject({ status: 409 })
    const updated = (await savedRooms()).find((room) => room.id === rooms[0].id)
    expect(updated).toMatchObject({ name: rooms[0].name, displayOrder: 2 })
    expect(updated?.editSnapshot).toBeTruthy()
    await expect(
      payload.update({
        collection: 'public-rooms',
        id: rooms[0].id,
        data: { name: 'Edited name', editSnapshot: updated?.editSnapshot },
      }),
    ).resolves.toMatchObject({ name: 'Edited name', displayOrder: 2 })
  })

  it('serializes an individual room edit and a concurrent reorder', async () => {
    expect(typeof rooms[0].editSnapshot).toBe('string')
    const [order, edit] = await Promise.allSettled([
      call([original(rooms[1]), original(rooms[0]), original(rooms[2])]),
      payload.update({
        collection: 'public-rooms',
        id: rooms[0].id,
        data: { name: 'Edited name', editSnapshot: rooms[0].editSnapshot },
      }),
    ])
    if (order.status !== 'fulfilled') throw order.reason
    expect(
      (order.value.status === 200 && edit.status === 'rejected' && edit.reason.status === 409) ||
        (order.value.status === 409 && edit.status === 'fulfilled'),
    ).toBe(true)
  })

  it('accepts a current translated room form and rejects it after a reorder', async () => {
    const emptyTranslation = await payload.findByID({
      collection: 'public-rooms',
      id: rooms[0].id,
      locale: 'da',
      fallbackLocale: false,
    })
    const translated = await payload.update({
      collection: 'public-rooms',
      id: rooms[0].id,
      locale: 'da',
      data: { name: 'Dansk rum', editSnapshot: emptyTranslation.editSnapshot },
    })
    const form = await payload.findByID({
      collection: 'public-rooms',
      id: rooms[0].id,
      locale: 'da',
      fallbackLocale: false,
    })
    expect(form.editSnapshot).toBeTruthy()
    const english = await savedRooms()
    const first = english.find((room) => room.id === rooms[0].id)
    if (!first) throw new Error('Room missing')
    expect((await call([original(rooms[1]), original(first), original(rooms[2])])).status).toBe(200)
    await expect(
      payload.update({
        collection: 'public-rooms',
        id: translated.id,
        locale: 'da',
        data: { name: 'Redigeret rum', editSnapshot: form.editSnapshot },
      }),
    ).rejects.toMatchObject({ status: 409 })
    const current = await payload.findByID({
      collection: 'public-rooms',
      id: translated.id,
      locale: 'da',
      fallbackLocale: false,
    })
    await expect(
      payload.update({
        collection: 'public-rooms',
        id: translated.id,
        locale: 'da',
        data: { name: 'Redigeret rum', editSnapshot: current.editSnapshot },
      }),
    ).resolves.toMatchObject({ name: 'Redigeret rum', displayOrder: 2 })
  })

  it('rolls back earlier writes if a later update fails', async () => {
    const update = payload.update.bind(payload)
    let attempts = 0
    vi.spyOn(payload, 'update').mockImplementation((...args) => {
      attempts++
      if (attempts === 2) throw new Error('injected failure')
      return update(...args)
    })
    expect((await call([original(rooms[2]), original(rooms[1]), original(rooms[0])])).status).toBe(
      503,
    )
    vi.restoreAllMocks()
    const saved = await savedRooms()
    expect(rooms.map((room) => saved.find((value) => value.id === room.id)?.displayOrder)).toEqual([
      1, 2, 3,
    ])
  })

  it('persists a complete category order and rejects invalid orders and non-admin writes', async () => {
    const initial = await payload.findGlobal({ slug: 'room-directory-settings' })
    expect(initial.categoryOrder).toEqual([...ROOM_CATEGORIES])
    const order = [...ROOM_CATEGORIES].reverse()
    const moderator = {
      id: 1,
      collection: 'admins' as const,
      email: 'room-test@example.test',
      role: 'moderator' as const,
      createdAt: new Date().toISOString(),
      updatedAt: new Date().toISOString(),
    }
    await expect(
      payload.updateGlobal({
        slug: 'room-directory-settings',
        data: { categoryOrder: order },
        overrideAccess: false,
        user: moderator,
      }),
    ).rejects.toThrow()
    await expect(
      payload.updateGlobal({
        slug: 'room-directory-settings',
        data: { categoryOrder: [...order.slice(0, -1), order[0]] },
      }),
    ).rejects.toThrow()
    try {
      await payload.updateGlobal({
        slug: 'room-directory-settings',
        data: { categoryOrder: order },
      })
      expect((await payload.findGlobal({ slug: 'room-directory-settings' })).categoryOrder).toEqual(
        order,
      )
    } finally {
      await payload.updateGlobal({
        slug: 'room-directory-settings',
        data: { categoryOrder: initial.categoryOrder },
      })
    }
  })

  it('rejects concurrent category saves and rolls back category changes with a stale room list', async () => {
    const initial = [...ROOM_CATEGORIES]
    const reversed = [...initial].reverse()
    const rotated = [...initial.slice(1), initial[0]]
    try {
      const staleRooms = rooms.map(original)
      await payload.update({
        collection: 'public-rooms',
        id: rooms[0].id,
        data: { displayOrder: 5 },
      })
      expect(
        (
          await call(staleRooms, 'super-admin', {
            categoryOrder: reversed,
            originalCategoryOrder: initial,
          })
        ).status,
      ).toBe(409)
      expect((await payload.findGlobal({ slug: 'room-directory-settings' })).categoryOrder).toEqual(
        initial,
      )
      const fresh = await savedRooms()
      const [first, second] = await Promise.all([
        call(fresh.map(original), 'super-admin', {
          categoryOrder: reversed,
          originalCategoryOrder: initial,
        }),
        call(fresh.map(original), 'super-admin', {
          categoryOrder: rotated,
          originalCategoryOrder: initial,
        }),
      ])
      expect([first.status, second.status].sort()).toEqual([200, 409])
      const winner = first.status === 200 ? reversed : rotated
      expect((await payload.findGlobal({ slug: 'room-directory-settings' })).categoryOrder).toEqual(
        winner,
      )
    } finally {
      await payload.updateGlobal({
        slug: 'room-directory-settings',
        data: { categoryOrder: initial },
      })
    }
  })

  it('saves room and category changes together', async () => {
    const initial = [...ROOM_CATEGORIES]
    const reversed = [...initial].reverse()
    const snapshot = rooms.map(original)
    try {
      const response = await call(
        [snapshot[1], { ...snapshot[2], category: 'dating', isRegion: true }, snapshot[0]],
        'super-admin',
        { categoryOrder: reversed, originalCategoryOrder: initial },
      )
      expect(response.status).toBe(200)
      expect(response.body.categoryOrder).toEqual(reversed)
      expect((await payload.findGlobal({ slug: 'room-directory-settings' })).categoryOrder).toEqual(
        reversed,
      )
      expect((await savedRooms()).find((room) => room.id === rooms[2].id)).toMatchObject({
        category: 'dating',
        isRegion: true,
        displayOrder: 1,
      })
    } finally {
      await payload.updateGlobal({
        slug: 'room-directory-settings',
        data: { categoryOrder: initial },
      })
    }
  })
})
