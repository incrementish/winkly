// @vitest-environment node
import { createLocalReq, type Payload, type PayloadRequest } from 'payload'
import { afterAll, beforeAll, describe, expect, it } from 'vitest'
import { env } from '@/env'

describe.skipIf(!process.env.TEST_DATABASE_URL)('member ban storage', () => {
  let payload: Payload
  let req: PayloadRequest
  const originalSetting = env.MEMBER_BANS_ENABLED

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
    if ((await payload.count({ collection: 'bans' })).totalDocs !== 0)
      throw new Error('Member ban tests require an empty test database')
    req = await createLocalReq(
      {
        user: {
          id: 1,
          collection: 'admins',
          email: 'ban-test@example.test',
          role: 'super-admin',
          createdAt: new Date().toISOString(),
          updatedAt: new Date().toISOString(),
        },
      },
      payload,
    )
  }, 60000)

  afterAll(async () => {
    env.MEMBER_BANS_ENABLED = originalSetting
    await payload?.destroy()
  })

  it('gates member bans and accepts exactly one target when enabled', async () => {
    env.MEMBER_BANS_ENABLED = undefined
    await expect(
      payload.create({ collection: 'bans', data: { memberId: 42 }, req, overrideAccess: false }),
    ).rejects.toThrow('Member bans are not enabled')
    const hashBan = await payload.create({
      collection: 'bans',
      data: { identifierHash: 'test-hash' },
      req,
      overrideAccess: false,
    })

    env.MEMBER_BANS_ENABLED = 'true'
    const memberBan = await payload.create({
      collection: 'bans',
      data: { memberId: 42 },
      req,
      overrideAccess: false,
    })
    expect(memberBan.memberId).toBe(42)
    expect(memberBan.identifierHash).toBeNull()
    await expect(
      payload.create({
        collection: 'bans',
        data: { identifierHash: 'another', memberId: 43 },
        req,
        overrideAccess: false,
      }),
    ).rejects.toThrow('exactly one target')
    await expect(
      payload.create({ collection: 'bans', data: {}, req, overrideAccess: false }),
    ).rejects.toThrow('exactly one target')
    await expect(
      payload.create({ collection: 'bans', data: { memberId: 42 }, req, overrideAccess: false }),
    ).rejects.toThrow()

    await payload.delete({ collection: 'bans', id: memberBan.id, req, overrideAccess: false })
    await payload.delete({ collection: 'bans', id: hashBan.id, req, overrideAccess: false })
  })
})
