// @vitest-environment node
import { randomUUID } from 'node:crypto'
import { createLocalReq, type Payload, type PayloadRequest } from 'payload'
import { afterAll, beforeAll, describe, expect, it } from 'vitest'
import { env } from '@/env'
import { guidedBanEndpoint, guidedBanPreview, type ReportType } from '@/guidedBan'

describe.skipIf(!process.env.TEST_DATABASE_URL)('guided bans', () => {
  let payload: Payload
  let admin: PayloadRequest
  let moderator: PayloadRequest
  let adminId: number
  let otherAdminId: number
  const originalSetting = env.MEMBER_BANS_ENABLED
  const created: Record<
    'reports' | 'person-reports' | 'member-message-reports' | 'bans' | 'users' | 'admins',
    number[]
  > = {
    reports: [],
    'person-reports': [],
    'member-message-reports': [],
    bans: [],
    users: [],
    admins: [],
  }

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
    for (const collection of Object.keys(created) as Array<keyof typeof created>)
      if ((await payload.count({ collection })).totalDocs !== 0)
        throw new Error('Guided ban tests require an empty test database')
    for (let index = 0; index < 2; index++) {
      const user = await payload.create({
        collection: 'admins',
        data: {
          email: `${randomUUID()}@example.test`,
          password: randomUUID(),
          role: 'super-admin',
        },
      })
      created.admins.push(user.id)
    }
    ;[adminId, otherAdminId] = created.admins
    const request = (role: 'super-admin' | 'moderator') =>
      createLocalReq(
        {
          user: {
            id: adminId,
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
    env.MEMBER_BANS_ENABLED = 'true'
  }, 60000)

  afterAll(async () => {
    env.MEMBER_BANS_ENABLED = originalSetting
    if (payload) {
      for (const collection of [
        'bans',
        'reports',
        'person-reports',
        'member-message-reports',
        'users',
        'admins',
      ] as const)
        for (const id of created[collection]) await payload.delete({ collection, id })
      await payload.destroy()
    }
  })

  async function publicReport(hash: string = randomUUID(), guestId: string = randomUUID()) {
    const report = await payload.create({
      collection: 'reports',
      data: {
        messageId: randomUUID(),
        roomSlug: 'general',
        nickname: 'Guest',
        text: 'Public evidence',
        guestId,
        senderHash: hash,
        reporterCount: 1,
        status: 'open',
      },
    })
    created.reports.push(report.id)
    return report
  }

  async function member() {
    const id = randomUUID()
    const user = await payload.create({
      collection: 'users',
      data: {
        provider: 'google',
        providerUserId: id,
        identity: `google:${id}`,
        nickname: `m${id.replaceAll('-', '').slice(0, 12)}`,
        nicknameKey: 'derived',
        avatar: 'other',
      },
    })
    created.users.push(user.id)
    return user
  }

  async function call(
    type: ReportType,
    id: number,
    options: Record<string, unknown> = {},
    req = admin,
  ) {
    const preview = await guidedBanPreview(admin, type, id)
    req.json = async () => ({
      type,
      id,
      updatedAt: preview?.updatedAt,
      target: preview?.target,
      reason: 'Reason',
      duration: 1,
      confirmed: true,
      ...options,
    })
    const response = await guidedBanEndpoint.handler(req)
    const body = await response.json()
    if (response.ok) created.bans.push(body.id)
    return { status: response.status, body }
  }

  it('requires confirmation and a current target, then records the ban and outcome together', async () => {
    const report = await publicReport()
    expect((await call('public', report.id, {}, moderator)).status).toBe(403)
    expect((await call('public', report.id, { confirmed: false })).status).toBe(400)
    expect(
      (await call('public', report.id, { target: { kind: 'identifier', value: 'wrong' } })).status,
    ).toBe(409)
    expect(
      (await call('public', report.id, { updatedAt: '2000-01-01T00:00:00.000Z' })).status,
    ).toBe(409)
    const before = Date.now()
    const result = await call('public', report.id)
    expect(result.status).toBe(200)
    const ban = await payload.findByID({ collection: 'bans', id: result.body.id })
    expect(ban.identifierHash).toBe(report.senderHash)
    expect(new Date(ban.expiresAt!).getTime()).toBeGreaterThanOrEqual(before + 86400000)
    expect((await payload.findByID({ collection: 'reports', id: report.id })).status).toBe(
      'actioned',
    )
    expect((await call('public', report.id)).body.error).toBe('ban_exists')
  })

  it('rolls back the ban if another administrator has locked the report', async () => {
    const report = await publicReport()
    const lock = await payload.create({
      collection: 'payload-locked-documents',
      data: {
        document: { relationTo: 'reports', value: report.id },
        user: { relationTo: 'admins', value: otherAdminId },
      },
    })
    try {
      expect((await call('public', report.id)).status).toBe(423)
      expect(
        (
          await payload.find({
            collection: 'bans',
            where: { identifierHash: { equals: report.senderHash } },
          })
        ).totalDocs,
      ).toBe(0)
      expect((await payload.findByID({ collection: 'reports', id: report.id })).status).toBe('open')
    } finally {
      await payload.delete({ collection: 'payload-locked-documents', id: lock.id })
    }
  })

  it('serializes competing bans for the same target', async () => {
    const hash = randomUUID()
    const first = await publicReport(hash)
    const second = await publicReport(hash)
    const user = admin.user
    if (!user) throw new Error('Missing test administrator')
    const [one, two] = await Promise.all([
      call('public', first.id, {}, await createLocalReq({ user }, payload)),
      call('public', second.id, {}, await createLocalReq({ user }, payload)),
    ])
    expect([one.status, two.status].sort()).toEqual([200, 409])
    expect(
      (await payload.find({ collection: 'bans', where: { identifierHash: { equals: hash } } }))
        .totalDocs,
    ).toBe(1)
  })

  it('bans a verified member from a person report and respects the rollout gate', async () => {
    const user = await member()
    const report = await payload.create({
      collection: 'person-reports',
      data: {
        key: randomUUID(),
        reporter: 'reporter',
        target: 'target',
        targetMember: user.id,
        nickname: 'Member',
        reason: 'spam',
        status: 'open',
      },
    })
    created['person-reports'].push(report.id)
    env.MEMBER_BANS_ENABLED = undefined
    expect((await call('person', report.id)).body.error).toBe('member_bans_disabled')
    env.MEMBER_BANS_ENABLED = 'true'
    const result = await call('person', report.id)
    expect(result.status).toBe(200)
    expect((await payload.findByID({ collection: 'bans', id: result.body.id })).memberId).toBe(
      user.id,
    )
    expect((await payload.findByID({ collection: 'person-reports', id: report.id })).status).toBe(
      'actioned',
    )
  })

  it('accepts only unexpired private reports and does not invent a review status', async () => {
    const user = await member()
    const create = async (expiresAt: string) => {
      const report = await payload.create({
        collection: 'member-message-reports',
        data: {
          key: randomUUID(),
          reporter: 999,
          sender: user.id,
          text: 'Evidence',
          sentAt: new Date().toISOString(),
          reason: 'spam',
          expiresAt,
        },
      })
      created['member-message-reports'].push(report.id)
      return report
    }
    const expired = await create('2000-01-01T00:00:00.000Z')
    expect(await guidedBanPreview(admin, 'private', expired.id)).toBeNull()
    expect(
      (
        await call('private', expired.id, {
          updatedAt: expired.updatedAt,
          target: { kind: 'member', value: user.id },
        })
      ).body.error,
    ).toBe('report_changed')
    const live = await create('2099-01-01T00:00:00.000Z')
    const result = await call('private', live.id, { duration: 'permanent' })
    expect(result.status).toBe(200)
    expect(
      (await payload.findByID({ collection: 'bans', id: result.body.id })).expiresAt,
    ).toBeNull()
  })

  it('does not ban a deleted member account', async () => {
    const report = await payload.create({
      collection: 'person-reports',
      data: {
        key: randomUUID(),
        reporter: 'reporter',
        target: 'missing',
        targetMember: 2147483647,
        nickname: 'Member',
        reason: 'spam',
        status: 'open',
      },
    })
    created['person-reports'].push(report.id)
    expect((await call('person', report.id)).body.error).toBe('member_not_found')
    expect((await payload.findByID({ collection: 'person-reports', id: report.id })).status).toBe(
      'open',
    )
  })

  it('refuses to guess when a guest has multiple retained identifiers', async () => {
    const guest = randomUUID()
    await publicReport('hash-one', guest)
    await publicReport('hash-two', guest)
    const report = await payload.create({
      collection: 'person-reports',
      data: {
        key: randomUUID(),
        reporter: 'reporter',
        target: guest,
        nickname: 'Guest',
        reason: 'spam',
        status: 'open',
      },
    })
    created['person-reports'].push(report.id)
    expect((await guidedBanPreview(admin, 'person', report.id))?.target).toBeNull()
  })

  it('uses a single matching retained public identifier for a guest report', async () => {
    const guest = randomUUID()
    const publicMessage = await publicReport('verified-guest-hash', guest)
    const report = await payload.create({
      collection: 'person-reports',
      data: {
        key: randomUUID(),
        reporter: 'reporter',
        target: guest,
        nickname: 'Guest',
        reason: 'spam',
        status: 'open',
      },
    })
    created['person-reports'].push(report.id)
    expect((await guidedBanPreview(admin, 'person', report.id))?.target).toEqual({
      kind: 'identifier',
      value: publicMessage.senderHash,
    })
    expect((await call('person', report.id)).status).toBe(200)
  })
})
