// @vitest-environment node
import { createLocalReq, type Payload, type PayloadRequest } from 'payload'
import { afterAll, beforeAll, describe, expect, it } from 'vitest'
import { getModerationInbox, inboxURL, parseInboxFilters } from '@/moderationInbox'

describe('moderation inbox filters', () => {
  it('round-trips filters and cursors and rejects malformed cursors', () => {
    const filters = {
      type: 'private' as const,
      status: 'unreviewed' as const,
      cursor: { type: 'private' as const, id: 2, date: '2026-01-01T00:00:00.000Z' },
    }
    const url = new URL(inboxURL('/admin', filters), 'http://localhost')
    expect(parseInboxFilters(Object.fromEntries(url.searchParams))).toEqual(filters)
    expect(() => parseInboxFilters({ before: 'invalid' })).toThrow()
  })
})

describe.skipIf(!process.env.TEST_DATABASE_URL)('moderation inbox access and pagination', () => {
  let payload: Payload
  let admin: PayloadRequest
  let moderator: PayloadRequest
  let service: PayloadRequest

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
    for (const collection of ['reports', 'person-reports', 'member-message-reports'] as const) {
      if ((await payload.count({ collection })).totalDocs !== 0) {
        throw new Error('Moderation inbox tests require an empty test database')
      }
    }
    const request = (role: 'super-admin' | 'moderator' | 'service') =>
      createLocalReq(
        {
          user: {
            id: 1,
            collection: 'admins',
            email: 'test@example.test',
            role,
            createdAt: new Date().toISOString(),
            updatedAt: new Date().toISOString(),
          },
        },
        payload,
      )
    ;[admin, moderator, service] = await Promise.all([
      request('super-admin'),
      request('moderator'),
      request('service'),
    ])

    const createdAt = '2026-01-01T00:00:00.000Z'
    for (let index = 0; index < 21; index++) {
      await payload.create({
        collection: 'reports',
        data: {
          messageId: `message-${index}`,
          roomSlug: 'room',
          text: 'public evidence',
          nickname: 'Guest',
          reporterCount: 1,
          status: index === 0 ? 'hidden' : 'open',
          reasons: ['spam'],
          createdAt,
        },
      })
    }
    await payload.create({
      collection: 'person-reports',
      data: {
        key: 'person',
        reporter: 'reporter',
        target: 'target',
        nickname: 'Person',
        reason: 'harassment',
        status: 'open',
        createdAt,
      },
    })
    for (const [key, expiresAt] of [
      ['valid', '2099-01-01T00:00:00.000Z'],
      ['expired', '2000-01-01T00:00:00.000Z'],
    ]) {
      await payload.create({
        collection: 'member-message-reports',
        data: {
          key,
          reporter: 1,
          sender: 2,
          text: `private evidence ${key}`,
          sentAt: createdAt,
          reason: 'other',
          expiresAt,
          createdAt,
        },
      })
    }
  }, 60000)

  afterAll(async () => {
    await payload?.destroy()
  })

  it('only admits super-admins and excludes expired private evidence', async () => {
    await expect(getModerationInbox(moderator, {})).rejects.toThrow()
    await expect(getModerationInbox(service, {})).rejects.toThrow()
    const result = await getModerationInbox(admin, { type: 'private' })
    expect(result.items).toHaveLength(1)
    expect(result.items[0]).toMatchObject({ subject: 'Member #2', status: 'No review status' })
    expect(JSON.stringify(result)).not.toContain('private evidence')
  })

  it('filters statuses without misclassifying private reports', async () => {
    expect((await getModerationInbox(admin, { status: 'hidden' })).items).toHaveLength(1)
    expect(
      (await getModerationInbox(admin, { status: 'unreviewed' })).items.map((item) => item.type),
    ).toEqual(['private'])
    expect(
      (await getModerationInbox(admin, { type: 'private', status: 'open' })).items,
    ).toHaveLength(0)
  })

  it('paginates tied timestamps across collections without missing or repeating reports', async () => {
    const first = await getModerationInbox(admin, {})
    expect(first.items).toHaveLength(20)
    expect(first.next).toBeDefined()
    const second = await getModerationInbox(admin, { cursor: first.next })
    expect(second.next).toBeUndefined()
    const all = [...first.items, ...second.items]
    expect(all).toHaveLength(23)
    expect(new Set(all.map(({ type, id }) => `${type}-${id}`)).size).toBe(23)
    expect(all.map((item) => item.type)).toEqual([...Array(21).fill('public'), 'person', 'private'])
  })
})
