// @vitest-environment node
import { randomUUID } from 'node:crypto'
import { createLocalReq, type Payload, type PayloadRequest } from 'payload'
import { afterAll, beforeAll, describe, expect, it } from 'vitest'
import { env } from '@/env'
import { guidedBanEndpoint, guidedBanPreview, type ReportType } from '@/guidedBan'
import { moderationReviewEndpoint } from '@/moderationReview'
import { getPersonModerationCase } from '@/personModeration'
import { personModerationActionEndpoint } from '@/personModerationAction'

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
    expect(await payload.findByID({ collection: 'reports', id: report.id })).toMatchObject({
      status: 'actioned',
      banId: result.body.id,
    })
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

  it('records a ban and outcome only on an unexpired private report', async () => {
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
    admin.json = async () => ({
      type: 'private',
      id: expired.id,
      updatedAt: expired.updatedAt,
      status: 'dismissed',
    })
    expect((await moderationReviewEndpoint.handler(admin)).status).toBe(409)
    expect(
      (
        await call('private', expired.id, {
          updatedAt: expired.updatedAt,
          target: { kind: 'member', value: user.id },
        })
      ).body.error,
    ).toBe('report_changed')
    const live = await create('2099-01-01T00:00:00.000Z')
    expect(live.reviewStatus).toBe('open')
    const result = await call('private', live.id, { duration: 'permanent' })
    expect(result.status).toBe(200)
    expect(
      (await payload.findByID({ collection: 'bans', id: result.body.id })).expiresAt,
    ).toBeNull()
    expect(
      await payload.findByID({ collection: 'member-message-reports', id: live.id }),
    ).toMatchObject({
      reviewStatus: 'actioned',
      banId: result.body.id,
    })
  })

  it('saves private review outcomes without changing evidence, and rejects stale or unauthorized updates', async () => {
    const user = await member()
    const report = await payload.create({
      collection: 'member-message-reports',
      data: {
        key: randomUUID(),
        reporter: 999,
        sender: user.id,
        text: 'Private evidence',
        sentAt: new Date().toISOString(),
        reason: 'spam',
        expiresAt: '2099-01-01T00:00:00.000Z',
        reviewStatus: null,
      },
    })

    created['member-message-reports'].push(report.id)
    const review = async (req: PayloadRequest, updatedAt: string) => {
      req.json = async () => ({
        type: 'private',
        id: report.id,
        updatedAt,
        status: 'dismissed',
        text: 'modified',
      })
      return moderationReviewEndpoint.handler(req)
    }
    expect((await review(moderator, report.updatedAt)).status).toBe(403)
    expect((await review(admin, '2000-01-01T00:00:00.000Z')).status).toBe(409)
    expect((await review(admin, report.updatedAt)).status).toBe(200)
    expect(
      await payload.findByID({ collection: 'member-message-reports', id: report.id }),
    ).toMatchObject({
      text: 'Private evidence',
      reviewStatus: 'dismissed',
      expiresAt: '2099-01-01T00:00:00.000Z',
    })
  })

  it('keeps reported message visibility separate from its review outcome', async () => {
    const user = admin.user
    if (!user) throw new Error('Missing test administrator')
    const service = await createLocalReq({ user: { ...user, role: 'service' } }, payload)
    const report = await payload.create({
      collection: 'reports',
      data: {
        messageId: randomUUID(),
        roomSlug: 'general',
        nickname: 'Guest',
        text: 'Public evidence',
        reporterCount: 1,
        status: 'hidden',
        visibilityAtReport: 'hidden',
      },
      req: service,
      overrideAccess: false,
    })
    created.reports.push(report.id)
    admin.json = async () => ({
      type: 'public',
      id: report.id,
      updatedAt: report.updatedAt,
      status: 'dismissed',
    })
    expect((await moderationReviewEndpoint.handler(admin)).status).toBe(200)
    await payload.update({
      collection: 'reports',
      id: report.id,
      req: service,
      overrideAccess: false,
      data: { visibilityAtReport: 'visible' },
    })
    expect(await payload.findByID({ collection: 'reports', id: report.id })).toMatchObject({
      status: 'dismissed',
      visibilityAtReport: 'hidden',
    })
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

  it('groups linked reports across types and applies one outcome atomically', async () => {
    const user = await member()
    const identity = randomUUID()
    const message = await publicReport(randomUUID(), identity)
    const person = await payload.create({
      collection: 'person-reports',
      data: {
        key: randomUUID(),
        reporter: 'reporter',
        target: identity,
        targetMember: user.id,
        nickname: 'Member',
        reason: 'spam',
        status: 'dismissed',
      },
    })
    created['person-reports'].push(person.id)
    const privateReport = async (expiresAt: string) => {
      const report = await payload.create({
        collection: 'member-message-reports',
        data: {
          key: randomUUID(),
          reporter: 999,
          sender: user.id,
          text: 'Private evidence',
          sentAt: new Date().toISOString(),
          reason: 'spam',
          expiresAt,
        },
      })
      created['member-message-reports'].push(report.id)
      return report
    }
    const live = await privateReport('2099-01-01T00:00:00.000Z')
    const expired = await privateReport('2000-01-01T00:00:00.000Z')
    const snapshot = await getPersonModerationCase(admin, 'public', message.id)
    expect(snapshot?.reports.map(({ type }) => type).sort()).toEqual([
      'person',
      'private',
      'public',
    ])
    expect(
      snapshot?.reports.some(({ type, doc }) => type === 'private' && doc.id === expired.id),
    ).toBe(false)
    const input = {
      type: 'public',
      id: message.id,
      reports: snapshot!.reports.map(({ type, doc }) => ({
        type,
        id: doc.id,
        updatedAt: doc.updatedAt,
      })),
      bans: [],
      action: 'dismiss',
      confirmed: true,
    }
    moderator.json = async () => input
    expect((await personModerationActionEndpoint.handler(moderator)).status).toBe(403)
    admin.json = async () => input
    const lock = await payload.create({
      collection: 'payload-locked-documents',
      data: {
        document: { relationTo: 'person-reports', value: person.id },
        user: { relationTo: 'admins', value: otherAdminId },
      },
    })
    try {
      expect((await personModerationActionEndpoint.handler(admin)).status).toBe(423)
      expect((await payload.findByID({ collection: 'reports', id: message.id })).status).toBe(
        'open',
      )
    } finally {
      await payload.delete({ collection: 'payload-locked-documents', id: lock.id })
    }
    expect((await personModerationActionEndpoint.handler(admin)).status).toBe(200)
    expect((await payload.findByID({ collection: 'person-reports', id: person.id })).status).toBe(
      'dismissed',
    )
    expect((await payload.findByID({ collection: 'reports', id: message.id })).status).toBe(
      'dismissed',
    )
    expect(
      (await payload.findByID({ collection: 'member-message-reports', id: live.id })).reviewStatus,
    ).toBe('dismissed')
    expect((await personModerationActionEndpoint.handler(admin)).status).toBe(409)
  })

  it('requires an explicit choice for existing bans and protects longer bans', async () => {
    const report = await publicReport()
    const ban = await payload.create({
      collection: 'bans',
      data: { identifierHash: report.senderHash, reason: 'Original reason', expiresAt: null },
    })
    created.bans.push(ban.id)
    const snapshot = await getPersonModerationCase(admin, 'public', report.id)
    const input = {
      type: 'public',
      id: report.id,
      reports: snapshot!.reports.map(({ type, doc }) => ({
        type,
        id: doc.id,
        updatedAt: doc.updatedAt,
      })),
      bans: snapshot!.bans.map(({ id, updatedAt }) => ({ id, updatedAt })),
      action: 'ban',
      confirmed: true,
      ban: { mode: 'update', id: ban.id, duration: 1, reason: 'Updated', confirmShorter: false },
    }
    admin.json = async () => input
    expect((await personModerationActionEndpoint.handler(admin)).status).toBe(400)
    expect((await payload.findByID({ collection: 'bans', id: ban.id })).reason).toBe(
      'Original reason',
    )
    input.ban.confirmShorter = true
    expect((await personModerationActionEndpoint.handler(admin)).status).toBe(200)
    expect(await payload.findByID({ collection: 'bans', id: ban.id })).toMatchObject({
      reason: 'Updated',
    })
    expect(await payload.findByID({ collection: 'reports', id: report.id })).toMatchObject({
      status: 'actioned',
      banId: ban.id,
    })
  })

  it('refuses shared decisions when an identity links different members', async () => {
    const identity = randomUUID()
    const first = await member()
    const second = await member()
    const message = await publicReport(randomUUID(), identity)
    for (const user of [first, second]) {
      const report = await payload.create({
        collection: 'person-reports',
        data: {
          key: randomUUID(),
          reporter: randomUUID(),
          target: identity,
          targetMember: user.id,
          nickname: 'Member',
          reason: 'spam',
          status: 'open',
        },
      })
      created['person-reports'].push(report.id)
    }
    const snapshot = await getPersonModerationCase(admin, 'public', message.id)
    expect(snapshot?.ambiguous).toBe(true)
    admin.json = async () => ({
      type: 'public',
      id: message.id,
      reports: snapshot!.reports.map(({ type, doc }) => ({
        type,
        id: doc.id,
        updatedAt: doc.updatedAt,
      })),
      bans: [],
      action: 'dismiss',
      confirmed: true,
    })
    expect((await personModerationActionEndpoint.handler(admin)).status).toBe(409)
  })

  it('prevents concurrent cases from creating duplicate bans for a shared identifier', async () => {
    const hash = randomUUID()
    const reports = [await publicReport(hash), await publicReport(hash)]
    const user = admin.user
    if (!user) throw new Error('Missing test administrator')
    const requests = await Promise.all(reports.map(() => createLocalReq({ user }, payload)))
    for (let index = 0; index < reports.length; index++) {
      const report = reports[index]
      const snapshot = await getPersonModerationCase(requests[index], 'public', report.id)
      requests[index].json = async () => ({
        type: 'public',
        id: report.id,
        reports: snapshot!.reports.map(({ type, doc }) => ({
          type,
          id: doc.id,
          updatedAt: doc.updatedAt,
        })),
        bans: [],
        action: 'ban',
        ban: { mode: 'create', duration: 1, reason: 'Reason' },
        confirmed: true,
      })
    }
    const responses = await Promise.all(
      requests.map((req) => personModerationActionEndpoint.handler(req)),
    )
    expect(responses.map((response) => response.status).sort()).toEqual([200, 409])
    const bans = await payload.find({
      collection: 'bans',
      where: { identifierHash: { equals: hash } },
    })
    expect(bans.docs).toHaveLength(1)
    created.bans.push(bans.docs[0].id)
  })

  it('requires confirmation before keeping an expired ban', async () => {
    const report = await publicReport()
    const ban = await payload.create({
      collection: 'bans',
      data: { identifierHash: report.senderHash, expiresAt: '2000-01-01T00:00:00.000Z' },
    })
    created.bans.push(ban.id)
    const snapshot = await getPersonModerationCase(admin, 'public', report.id)
    const input = {
      type: 'public',
      id: report.id,
      reports: snapshot!.reports.map(({ type, doc }) => ({
        type,
        id: doc.id,
        updatedAt: doc.updatedAt,
      })),
      bans: snapshot!.bans.map(({ id, updatedAt }) => ({ id, updatedAt })),
      action: 'ban',
      confirmed: true,
      ban: { mode: 'keep', id: ban.id, confirmExpired: false },
    }
    admin.json = async () => input
    expect((await personModerationActionEndpoint.handler(admin)).status).toBe(400)
    input.ban.confirmExpired = true
    expect((await personModerationActionEndpoint.handler(admin)).status).toBe(200)
    expect((await payload.findByID({ collection: 'bans', id: ban.id })).expiresAt).toBe(
      '2000-01-01T00:00:00.000Z',
    )
  })
})
