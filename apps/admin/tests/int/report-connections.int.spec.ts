// @vitest-environment node
import { createLocalReq, type Payload, type PayloadRequest } from 'payload'
import { afterAll, beforeAll, describe, expect, it } from 'vitest'
import {
  personReportConnections,
  privateReportConnections,
  publicReportConnections,
} from '@/reportConnections'

describe.skipIf(!process.env.TEST_DATABASE_URL)('report connections', () => {
  let payload: Payload
  let admin: PayloadRequest
  let moderator: PayloadRequest
  let personId: number
  let publicId: number
  let livePrivateId: number
  let expiredPrivateId: number
  let otherPersonId: number
  const reporterTag = `m-${'a'.repeat(32)}`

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
        throw new Error('Report connection tests require an empty test database')
      }
    }
    const request = (role: 'super-admin' | 'moderator') =>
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
    ;[admin, moderator] = await Promise.all([request('super-admin'), request('moderator')])
    const publicReport = async (messageId: string, roomSlug: string, guestId: string) =>
      payload.create({
        collection: 'reports',
        data: {
          messageId,
          roomSlug,
          guestId,
          text: 'Public evidence',
          nickname: 'Guest',
          reporterCount: 1,
          status: 'open',
        },
      })
    publicId = (await publicReport('selected', 'general', 'm-target')).id
    await publicReport('wrong-sender', 'general', 'm-other')
    await publicReport('wrong-room', 'elsewhere', 'm-target')
    personId = (
      await payload.create({
        collection: 'person-reports',
        data: {
          key: 'person',
          reporter: reporterTag,
          target: 'm-target',
          targetMember: 8,
          nickname: 'Target',
          reason: 'spam',
          status: 'open',
          messages: [
            { kind: 'room', roomSlug: 'general', key: 'selected' },
            { kind: 'room', roomSlug: 'general', key: 'wrong-sender' },
            { kind: 'room', roomSlug: 'general', key: 'wrong-room' },
            { kind: 'private', key: 'received' },
            { kind: 'private', key: 'legacy' },
            { kind: 'private', key: 'expired' },
            { kind: 'private', key: 'wrong-target' },
          ],
        },
      })
    ).id
    otherPersonId = (
      await payload.create({
        collection: 'person-reports',
        data: {
          key: 'other-person',
          reporter: `m-${'b'.repeat(32)}`,
          target: 'm-target',
          targetMember: 8,
          nickname: 'Target',
          reason: 'spam',
          status: 'open',
          messages: [{ kind: 'private', key: 'received' }],
        },
      })
    ).id
    const privateReport = async (
      key: string,
      reporter: number,
      expiresAt: string,
      tag?: string,
      sender = 8,
    ) =>
      payload.create({
        collection: 'member-message-reports',
        data: {
          key,
          reporter,
          ...(tag ? { reporterTag: tag } : {}),
          sender,
          text: 'Private evidence',
          sentAt: '2026-01-01T00:00:00.000Z',
          reason: 'spam',
          expiresAt,
        },
      })
    livePrivateId = (await privateReport('7:received', 7, '2099-01-01T00:00:00.000Z', reporterTag))
      .id
    await privateReport('7:legacy', 7, '2099-01-01T00:00:00.000Z')
    expiredPrivateId = (
      await privateReport('7:expired', 7, '2000-01-01T00:00:00.000Z', reporterTag)
    ).id
    await privateReport('7:wrong-target', 7, '2099-01-01T00:00:00.000Z', reporterTag, 9)
  }, 60000)

  afterAll(async () => {
    await payload?.destroy()
  })

  it('links only public references matching both the room and the reported sender', async () => {
    const connections = await personReportConnections(admin, personId)
    expect(connections?.evidence).toEqual([
      {
        kind: 'room',
        key: 'selected',
        room: 'general',
        href: `/admin/collections/reports/${publicId}`,
      },
      { kind: 'room', key: 'wrong-sender', room: 'general', href: undefined },
      { kind: 'room', key: 'wrong-room', room: 'general', href: undefined },
      {
        kind: 'private',
        key: 'received',
        verified: true,
        href: `/admin/collections/member-message-reports/${livePrivateId}`,
      },
      expect.objectContaining({ kind: 'private', key: 'legacy', verified: false }),
      expect.objectContaining({ kind: 'private', key: 'expired', verified: false }),
      expect.objectContaining({ kind: 'private', key: 'wrong-target', verified: false }),
    ])
    expect(JSON.stringify(connections)).not.toContain('Private evidence')
    expect(connections?.related).toHaveLength(4)
  })

  it('provides a clearly limited private search that still respects expiry', async () => {
    const connections = await personReportConnections(admin, personId)
    const privateLink = connections?.evidence.find((item) => item.key === 'legacy')?.href
    expect(privateLink).toBeDefined()
    const params = new URL(privateLink!, 'http://localhost').searchParams
    expect(params.get('where[and][0][sender][equals]')).toBe('8')
    expect(params.get('where[and][1][key][like]')).toBe(':legacy')
    const result = await payload.find({
      collection: 'member-message-reports',
      req: admin,
      overrideAccess: false,
      where: { and: [{ sender: { equals: 8 } }, { key: { like: ':expired' } }] },
    })
    expect(result.docs).toHaveLength(0)
    const other = await personReportConnections(admin, otherPersonId)
    expect(other?.evidence[0]).toMatchObject({ kind: 'private', verified: false })
    expect(await privateReportConnections(admin, expiredPrivateId)).toBeNull()
    expect(await privateReportConnections(admin, livePrivateId)).toHaveLength(2)
    expect(await publicReportConnections(admin, publicId)).toHaveLength(2)
  })

  it('does not expose connections to other roles', async () => {
    await expect(personReportConnections(moderator, personId)).rejects.toThrow()
    await expect(publicReportConnections(moderator, publicId)).rejects.toThrow()
    await expect(privateReportConnections(moderator, livePrivateId)).rejects.toThrow()
  })
})
