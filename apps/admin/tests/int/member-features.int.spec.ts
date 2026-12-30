// @vitest-environment node
import { randomUUID } from 'node:crypto'
import { createLocalReq, type Payload } from 'payload'
import { afterAll, afterEach, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest'
import { memberActionsEndpoint } from '@/memberActions'
import { reportNotesEndpoint } from '@/reportNotes'
import {
  MEMBER_DAY_MS,
  MEMBER_DECLINED_RETRY_MS,
  MEMBER_INTRODUCTION_QUOTA,
  MEMBER_INTRODUCTION_WINDOW_MS,
  memberReplySchema,
  type MemberCommand,
} from '../../../../shared/memberProtocol.mjs'

describe.skipIf(!process.env.TEST_DATABASE_URL)('durable member consent', () => {
  let payload: Payload
  let members: number[]
  const now = new Date('2026-12-02T12:00:00Z').getTime()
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
  }, 60000)
  afterAll(async () => {
    await payload?.destroy()
  })
  beforeEach(async () => {
    vi.useFakeTimers({ toFake: ['Date'] })
    vi.setSystemTime(now)
    members = await Promise.all(
      Array.from({ length: 8 }, async () => {
        const key = randomUUID()
        const nickname = `u${key.replaceAll('-', '').slice(0, 12)}`
        const user = await payload.create({
          collection: 'users',
          data: {
            provider: 'member-test',
            providerUserId: key,
            identity: `member-test:${key}`,
            nickname,
            nicknameKey: nickname,
            displayName: nickname,
            displayNameKey: nickname,
            avatar: 'other',
          },
        })
        return user.id
      }),
    )
  })
  afterEach(async () => {
    vi.useRealTimers()
    if (members?.length)
      await payload.delete({ collection: 'users', where: { id: { in: members } } })
  })
  async function call(
    actor: number,
    command: MemberCommand,
    role: 'service' | 'moderator' | 'super-admin' = 'service',
    reporterTag?: string,
  ) {
    const req = await createLocalReq(
      {
        user: {
          id: 1,
          collection: 'admins',
          email: 'member-test@example.test',
          role,
          createdAt: new Date().toISOString(),
          updatedAt: new Date().toISOString(),
        },
      },
      payload,
    )
    req.json = async () => ({ actor, command, reporterTag })
    const response = await memberActionsEndpoint.handler(req)
    return { status: response.status, body: await response.json() }
  }
  const member = (index: number) => {
    const id = members[index]
    if (!id) throw new Error('Missing test member')
    return id
  }
  async function accept(a = member(0), b = member(1)) {
    expect(
      (await call(a, { action: 'introduction', target: b, text: 'I also enjoy hiking.' })).status,
    ).toBe(200)
    expect((await call(b, { action: 'accept', target: a })).status).toBe(200)
  }

  it('bounds sidebar unread counts without losing messages or changing inbox totals', async () => {
    const a = member(0),
      b = member(1)
    await accept(a, b)
    const keys: string[] = []
    let saturatedActivity: string | undefined
    for (let index = 0; index < 7; index += 1) {
      vi.setSystemTime(now + index * 6_000)
      const key = randomUUID()
      keys.push(key)
      if (index === 5 || index === 6)
        await payload.update({
          collection: 'users',
          id: a,
          data: { messageRetention: index === 5 ? 'hour' : 'never' },
        })
      expect(
        (
          await call(a, {
            action: 'send',
            target: b,
            text: `Message ${index}`,
            key,
          })
        ).status,
      ).toBe(200)
      if (index >= 4) {
        const reply = await call(b, {
          action: 'private-chats',
          page: 1,
          cappedUnread: true,
          pauseSaturatedPreviews: true,
        })
        expect(reply.body.chats[0].unread).toBe(Math.min(index + 1, 6))
        expect(reply.body.chats[0].lastMessage.text).toBe(`Message ${Math.min(index, 5)}`)
        if (index === 5) saturatedActivity = reply.body.chats[0].activityAt
        if (index === 6) expect(reply.body.chats[0].activityAt).toBe(saturatedActivity)
      }
    }

    expect((await call(b, { action: 'unread' })).body.count).toBe(7)
    const uncapped = await call(b, { action: 'private-chats', page: 1 })
    expect(uncapped.body.chats[0].unread).toBe(7)
    expect(uncapped.body.chats[0].lastMessage.text).toBe('Message 6')
    const countOnly = await call(b, { action: 'private-chats', page: 1, cappedUnread: true })
    expect(countOnly.body.chats[0]).toMatchObject({
      unread: 6,
      lastMessage: { text: 'Message 6' },
    })
    expect((await call(b, { action: 'inbox', page: 1 })).body.conversations[0].unread).toBe(7)
    const conversation = await call(b, { action: 'conversation', target: a, page: 1 })
    expect(
      conversation.body.messages.filter((message: { key: string }) => keys.includes(message.key)),
    ).toHaveLength(7)

    vi.setSystemTime(now + 60 * 60 * 1000 + 30_000)
    const afterExpiry = await call(b, {
      action: 'private-chats',
      page: 1,
      cappedUnread: true,
      pauseSaturatedPreviews: true,
    })
    expect(afterExpiry.body.chats[0]).toMatchObject({
      unread: 6,
      lastMessage: { text: 'Message 6' },
    })
    expect((await call(b, { action: 'read', target: a, keys: [keys[0]] })).status).toBe(200)
    const afterPartialRead = await call(b, {
      action: 'private-chats',
      page: 1,
      cappedUnread: true,
      pauseSaturatedPreviews: true,
    })
    expect(afterPartialRead.body.chats[0]).toMatchObject({
      unread: 5,
      lastMessage: { text: 'Message 6' },
    })
    expect((await call(b, { action: 'read', target: a, keys })).status).toBe(200)
    expect(
      (
        await call(b, {
          action: 'private-chats',
          page: 1,
          cappedUnread: true,
          pauseSaturatedPreviews: true,
        })
      ).body.chats[0],
    ).toMatchObject({
      unread: 0,
      lastMessage: { text: 'Message 6' },
    })
    const historyAfterExpiry = await call(b, { action: 'conversation', target: a, page: 1 })
    expect(
      historyAfterExpiry.body.messages.filter((message: { key: string }) =>
        keys.includes(message.key),
      ),
    ).toHaveLength(6)
  })

  it('keeps a paused sidebar badge through deletion and expiry until opened', async () => {
    const a = member(0),
      b = member(1)
    await accept(a, b)
    await payload.update({ collection: 'users', id: a, data: { messageRetention: 'hour' } })
    const keys: string[] = []
    for (let index = 0; index < 6; index += 1) {
      vi.setSystemTime(now + index * 6_000)
      const key = randomUUID()
      keys.push(key)
      expect(
        (await call(a, { action: 'send', target: b, text: `Temporary ${index}`, key })).status,
      ).toBe(200)
    }
    const sidebar: MemberCommand = {
      action: 'private-chats',
      page: 1,
      cappedUnread: true,
      pauseSaturatedPreviews: true,
    }
    expect((await call(b, sidebar)).body.chats[0]).toMatchObject({
      unread: 6,
      lastMessage: { text: 'Temporary 5' },
    })
    await payload.delete({ collection: 'member-messages', where: { key: { equals: keys[5] } } })
    const afterDelete = (await call(b, sidebar)).body.chats[0]
    expect(afterDelete.unread).toBe(6)
    expect(afterDelete.lastMessage).toBeUndefined()
    expect((await call(b, { action: 'unread' })).body.count).toBe(5)

    expect((await call(b, { action: 'block', target: a })).status).toBe(200)
    expect((await call(b, sidebar)).body.chats).toEqual([])
    expect((await call(b, { action: 'unblock', target: a })).status).toBe(200)
    expect((await call(b, sidebar)).body.chats[0].unread).toBe(6)

    vi.setSystemTime(now + 60 * 60 * 1000 + 40_000)
    await payload.update({ collection: 'users', id: a, data: { messageRetention: 'never' } })
    const key = randomUUID()
    expect((await call(a, { action: 'send', target: b, text: 'New message', key })).status).toBe(
      200,
    )
    expect((await call(b, { action: 'unread' })).body.count).toBe(1)
    const afterExpiry = (await call(b, sidebar)).body.chats[0]
    expect(afterExpiry.unread).toBe(6)
    expect(afterExpiry.lastMessage).toBeUndefined()
    const conversation = await call(b, { action: 'conversation', target: a, page: 1 })
    expect(conversation.body.messages).toEqual(
      expect.arrayContaining([expect.objectContaining({ text: 'New message' })]),
    )
    expect((await call(b, sidebar)).body.chats[0]).toMatchObject({
      unread: 1,
      lastMessage: { text: 'New message' },
    })
  })

  it('does not re-freeze a conversation when a read races with sidebar polling', async () => {
    const a = member(0),
      b = member(1)
    await accept(a, b)
    const keys: string[] = []
    for (let index = 0; index < 6; index += 1) {
      vi.setSystemTime(now + index * 6_000)
      const key = randomUUID()
      keys.push(key)
      expect(
        (await call(a, { action: 'send', target: b, text: `Message ${index}`, key })).status,
      ).toBe(200)
    }
    const sidebar: MemberCommand = {
      action: 'private-chats',
      page: 1,
      cappedUnread: true,
      pauseSaturatedPreviews: true,
    }
    const [listed, read] = await Promise.all([
      call(b, sidebar),
      call(b, { action: 'read', target: a, keys: [keys[0]] }),
    ])
    expect(listed.status).toBe(200)
    expect(read.status).toBe(200)
    expect((await call(b, sidebar)).body.chats[0].unread).toBe(5)
  })

  it('hides private chats per account until a new message, without deleting history', async () => {
    const a = member(0),
      b = member(1)
    await call(a, { action: 'introduction', target: b, text: 'Hello' })
    expect((await call(a, { action: 'private-chats', page: 1 })).body.chats).toMatchObject([
      {
        profile: { id: String(b), pendingIntroduction: 'Hello' },
        lastMessage: { text: 'Hello', own: true },
      },
    ])
    expect((await call(b, { action: 'private-chats', page: 1 })).body.chats).toMatchObject([
      {
        profile: { id: String(a), contact: 'incoming' },
        lastMessage: { text: 'Hello', own: false },
      },
    ])
    expect((await call(a, { action: 'hide-chat', target: b })).status).toBe(200)
    await call(b, { action: 'accept', target: a })
    expect((await call(a, { action: 'private-chats', page: 1 })).body.chats).toEqual([])
    expect((await call(b, { action: 'private-chats', page: 1 })).body.chats).toMatchObject([
      { lastEvent: { event: 'accepted', own: true } },
    ])
    expect(
      (await call(a, { action: 'conversation', target: b, page: 1 })).body.messages,
    ).toMatchObject([{ text: 'Hello' }])
    expect((await call(a, { action: 'private-chats', page: 1 })).body.chats).toEqual([])
    await call(b, { action: 'send', target: a, text: 'Reply', key: randomUUID() })
    expect((await call(a, { action: 'private-chats', page: 1 })).body.chats).toMatchObject([
      { lastMessage: { text: 'Reply', own: false } },
    ])
    expect(
      (await call(a, { action: 'conversation', target: b, page: 1 })).body.messages,
    ).toMatchObject([{ text: 'Hello' }, { text: 'Reply' }])
    await call(a, { action: 'hide-chat', target: b })
    const key = randomUUID()
    await call(a, { action: 'send', target: b, text: 'New', key })
    expect((await call(a, { action: 'private-chats', page: 1 })).body.chats).toHaveLength(1)
    await call(a, { action: 'hide-chat', target: b })
    await call(a, { action: 'send', target: b, text: 'New', key })
    expect((await call(a, { action: 'private-chats', page: 1 })).body.chats).toEqual([])
  })

  it('keeps favorites private, durable and separate from message consent', async () => {
    const a = member(0),
      b = member(1),
      c = member(2)
    expect((await call(a, { action: 'favorite', target: a })).status).toBe(400)
    expect((await call(a, { action: 'favorite', target: b })).status).toBe(200)
    expect((await call(a, { action: 'favorite', target: b })).status).toBe(200)
    expect((await call(a, { action: 'profile', target: b })).body.profile).toMatchObject({
      favorite: true,
      contact: 'none',
    })
    expect((await call(b, { action: 'profile', target: a })).body.profile.favorite).toBe(false)
    expect((await call(c, { action: 'favorites', page: 1 })).body.people).toEqual([])
    expect((await call(a, { action: 'favorites', page: 1 })).body.people).toMatchObject([
      { id: String(b), favorite: true },
    ])
    await payload.update({ collection: 'users', id: b, data: { displayName: 'Renamed member' } })
    expect((await call(a, { action: 'favorites', page: 1 })).body.people).toMatchObject([
      { id: String(b), nickname: 'Renamed member' },
    ])
    expect(
      (await call(a, { action: 'send', target: b, text: 'No consent', key: randomUUID() })).status,
    ).toBe(409)
    expect((await call(a, { action: 'unfavorite', target: b })).status).toBe(200)
    expect((await call(a, { action: 'favorites', page: 1 })).body.people).toEqual([])
  })

  it('removes favorites when either account is deleted', async () => {
    const a = member(0),
      b = member(1),
      c = member(2)
    await call(a, { action: 'favorite', target: b })
    await call(b, { action: 'favorite', target: c })
    await payload.delete({ collection: 'users', id: b })
    expect((await call(a, { action: 'favorites', page: 1 })).body.people).toEqual([])
    expect((await payload.count({ collection: 'member-favorites' })).totalDocs).toBe(0)
    members = members.filter((id) => id !== b)
  })

  it.each([false, true])(
    'removes favorites on block/report and rejects re-favoriting until unlocked (chat: %s)',
    async (existingChat) => {
      const a = member(0),
        b = member(1)
      if (existingChat) await accept(a, b)
      for (const action of ['block', 'report-person'] as const) {
        expect((await call(a, { action: 'favorite', target: b })).status).toBe(200)
        expect(
          (
            await call(
              a,
              action === 'block'
                ? { action, target: b }
                : { action, target: b, key: randomUUID(), reason: 'spam' },
            )
          ).status,
        ).toBe(200)
        expect((await call(a, { action: 'favorites', page: 1 })).body.people).toEqual([])
        expect((await call(a, { action: 'favorite', target: b })).status).toBe(409)
        expect(
          (
            await call(a, {
              action: action === 'block' ? 'unblock' : 'withdraw-person-report',
              target: b,
            })
          ).status,
        ).toBe(200)
        expect((await call(a, { action: 'favorites', page: 1 })).body.people).toEqual([])
      }
      expect((await call(a, { action: 'favorite', target: b })).status).toBe(200)
    },
  )

  it("paginates favorites without exposing another member's list", async () => {
    const owner = member(0)
    for (let i = 0; i < 19; i++) {
      const key = randomUUID()
      const nickname = `u${key.replaceAll('-', '').slice(0, 12)}`
      const user = await payload.create({
        collection: 'users',
        data: {
          provider: 'member-test',
          providerUserId: key,
          identity: `member-test:${key}`,
          nickname,
          nicknameKey: nickname,
          displayName: nickname,
          displayNameKey: nickname,
          avatar: 'other',
        },
      })
      members.push(user.id)
    }
    for (const target of members.slice(1)) {
      expect((await call(owner, { action: 'favorite', target })).status).toBe(200)
    }
    const first = (await call(owner, { action: 'favorites', page: 1 })).body
    const second = (await call(owner, { action: 'favorites', page: 2 })).body
    expect(first.people).toHaveLength(25)
    expect(first.nextPage).toBe(true)
    expect(second.people).toHaveLength(1)
    expect(second.nextPage).toBe(false)
    expect(
      new Set([...first.people, ...second.people].map((person: { id: string }) => person.id)).size,
    ).toBe(26)
    expect((await call(member(1), { action: 'favorites', page: 1 })).body.people).toEqual([])
  })

  it('does not turn a block-only record into consent or bypass reciprocal blocks', async () => {
    const a = member(0),
      b = member(1)
    expect((await call(a, { action: 'block', target: b })).status).toBe(200)
    expect((await call(b, { action: 'block', target: a })).status).toBe(200)
    expect((await call(a, { action: 'unblock', target: b })).status).toBe(200)
    expect((await call(a, { action: 'profile', target: b })).body.profile).toMatchObject({
      contact: 'unavailable',
      blocked: false,
      canReopen: false,
    })
    expect((await call(a, { action: 'introduction', target: b, text: 'Hello' })).status).toBe(409)
    expect((await call(b, { action: 'unblock', target: a })).status).toBe(200)
    for (const [actor, target] of [
      [a, b],
      [b, a],
    ]) {
      expect((await call(actor, { action: 'profile', target })).body.profile).toMatchObject({
        contact: 'none',
        blocked: false,
        canReopen: false,
      })
      expect((await call(actor, { action: 'reopen', target })).status).toBe(409)
      expect(
        (
          await call(actor, {
            action: 'send',
            target,
            key: randomUUID(),
            text: 'No consent',
          })
        ).status,
      ).toBe(409)
    }
    expect(
      (await call(a, { action: 'introduction', target: b, text: 'A real request' })).status,
    ).toBe(200)
    expect((await call(b, { action: 'profile', target: a })).body.profile).toMatchObject({
      contact: 'incoming',
      canReopen: false,
    })
    expect((await call(b, { action: 'accept', target: a })).status).toBe(200)
  })

  it('does not honor a previously reopened block-only record', async () => {
    const a = member(0),
      b = member(1)
    await call(a, { action: 'block', target: b })
    await call(a, { action: 'unblock', target: b })
    const records = await payload.find({
      collection: 'member-contacts',
      where: { key: { equals: `${Math.min(a, b)}:${Math.max(a, b)}` } },
      depth: 0,
    })
    await payload.update({
      collection: 'member-contacts',
      id: records.docs[0].id,
      data: { state: 'accepted' },
    })
    expect((await call(a, { action: 'profile', target: b })).body.profile).toMatchObject({
      contact: 'none',
      canReopen: false,
    })
    expect((await call(a, { action: 'inbox', page: 1 })).body.conversations).toEqual([])
    expect(
      (
        await call(a, {
          action: 'send',
          target: b,
          key: randomUUID(),
          text: 'No consent',
        })
      ).status,
    ).toBe(409)
    expect(
      (await call(b, { action: 'introduction', target: a, text: 'A real request' })).status,
    ).toBe(200)
    expect((await call(a, { action: 'profile', target: b })).body.profile.contact).toBe('incoming')
  })

  it('opens pre-consent conversations without granting follow-up or self access', async () => {
    const a = member(0),
      b = member(1)
    expect((await call(a, { action: 'conversation', target: a, page: 1 })).status).toBe(409)
    expect((await call(a, { action: 'conversation', target: b, page: 1 })).body).toMatchObject({
      kind: 'conversation',
      profile: { contact: 'none' },
      messages: [],
      nextPage: false,
    })
    await call(a, { action: 'introduction', target: b, text: 'Hello!' })
    expect((await call(a, { action: 'conversation', target: b, page: 1 })).body).toMatchObject({
      profile: { pendingIntroduction: 'Hello!' },
      messages: [{ own: true, text: 'Hello!' }],
    })
    expect((await call(b, { action: 'conversation', target: a, page: 1 })).body).toMatchObject({
      profile: { contact: 'incoming' },
      messages: [{ own: false, text: 'Hello!' }],
    })
    expect((await call(b, { action: 'conversation', target: a, page: 2 })).body).toMatchObject({
      messages: [],
      nextPage: false,
    })
    expect(
      (
        await call(a, {
          action: 'send',
          target: b,
          text: 'Not accepted yet',
          key: randomUUID(),
        })
      ).status,
    ).toBe(409)
    await call(b, { action: 'decline', target: a })
    expect((await call(a, { action: 'conversation', target: b, page: 1 })).body).toMatchObject({
      profile: { contact: 'unavailable' },
      messages: [{ own: true, text: 'Hello!' }],
    })
    await call(a, { action: 'block', target: b })
    expect((await call(a, { action: 'conversation', target: b, page: 1 })).body).toMatchObject({
      profile: { blocked: true },
      events: [{ event: 'blocked', own: true }],
    })
  })

  it('keeps accepted history while blocked and retains private report events after withdrawal', async () => {
    const a = member(0),
      b = member(1)
    await accept(a, b)
    await call(b, { action: 'send', target: a, key: randomUUID(), text: 'A reply' })
    const key = randomUUID()
    expect(
      (await call(a, { action: 'report-person', target: b, key, reason: 'spam' })).status,
    ).toBe(200)
    expect(
      (await call(a, { action: 'report-person', target: b, key, reason: 'spam' })).status,
    ).toBe(200)
    const own = await call(a, { action: 'conversation', target: b, page: 1 })
    expect(own.body).toMatchObject({
      profile: { blocked: true },
      messages: [{ text: 'I also enjoy hiking.' }, { text: 'A reply' }],
      events: [{ event: 'reported', own: true }],
      blockedBy: false,
    })
    expect((await call(a, { action: 'blocked', page: 1 })).body).toMatchObject({
      people: [
        {
          lastMessage: { text: 'A reply', own: false },
          lastEvent: { event: 'reported', own: true },
        },
      ],
    })
    const other = await call(b, { action: 'conversation', target: a, page: 1 })
    expect(other.body).toMatchObject({
      profile: { blocked: false },
      blockedBy: true,
      messages: [{ text: 'I also enjoy hiking.' }, { text: 'A reply' }],
      events: [{ event: 'blocked', own: false }],
    })
    expect(JSON.stringify(other.body.events)).not.toMatch(/report|actor|reason|note/)
    expect(
      (await call(a, { action: 'send', target: b, key: randomUUID(), text: 'Blocked' })).status,
    ).toBe(409)
    expect(
      (await call(b, { action: 'send', target: a, key: randomUUID(), text: 'Blocked' })).status,
    ).toBe(409)
    expect((await call(a, { action: 'withdraw-person-report', target: b })).status).toBe(200)
    expect((await call(a, { action: 'conversation', target: b, page: 1 })).body).toMatchObject({
      profile: { contact: 'accepted', blocked: false },
      events: [{ event: 'reported' }, { event: 'report-withdrawn', own: true }],
    })
    expect((await call(b, { action: 'conversation', target: a, page: 1 })).body).toMatchObject({
      blockedBy: false,
      events: [{ event: 'blocked' }, { event: 'unblocked', own: false }],
    })
    expect(
      (await call(a, { action: 'send', target: b, key: randomUUID(), text: 'Unlocked' })).status,
    ).toBe(200)
  })

  it('keeps profile output whitelisted without follow metadata', async () => {
    const a = member(0),
      b = member(1)
    await call(a, {
      action: 'save-profile',
      bio: 'Hiking',
      interests: ['Nature'],
      languages: ['Danish'],
      cityRegion: '',
    })
    const response = await call(b, { action: 'profile', target: a })
    const reply = memberReplySchema.parse(response.body)
    expect(reply.kind).toBe('profile')
    if (reply.kind !== 'profile') throw new Error('Expected profile')
    expect(reply.profile).toMatchObject({ bio: 'Hiking', owner: false })
    expect(response.body.profile).not.toHaveProperty('following')
    expect(response.body.profile).not.toHaveProperty('followers')
    expect(response.body.profile).not.toHaveProperty('followed')
    expect(reply.profile).not.toHaveProperty('username')
    expect(reply.profile).not.toHaveProperty('birthDate')
    expect(reply.profile).not.toHaveProperty('passwordHash')
    expect((await call(a, { action: 'profile', target: b }, 'moderator')).status).toBe(403)
    const req = await createLocalReq(
      {
        user: {
          id: 1,
          collection: 'admins',
          email: 'member-test@example.test',
          role: 'super-admin',
          createdAt: new Date().toISOString(),
          updatedAt: new Date().toISOString(),
        },
      },
      payload,
    )
    await expect(
      payload.find({ collection: 'member-messages', overrideAccess: false, req }),
    ).rejects.toThrow('not allowed')
  })

  it('serializes duplicate introductions', async () => {
    const a = member(0),
      b = member(1)
    const introductions = await Promise.all([
      call(a, { action: 'introduction', target: b, text: 'One introduction.' }),
      call(a, { action: 'introduction', target: b, text: 'A replacement.' }),
    ])
    expect(introductions.map((value) => value.status).sort()).toEqual([200, 409])
    expect(
      (
        await payload.count({
          collection: 'member-introductions',
          where: { sender: { equals: a } },
        })
      ).totalDocs,
    ).toBe(1)
  })

  it('enforces the hourly introduction quota atomically and releases a slot after an hour', async () => {
    const a = member(0)
    for (let i = members.length; i < MEMBER_INTRODUCTION_QUOTA + 3; i++) {
      const key = randomUUID()
      const nickname = `u${key.replaceAll('-', '').slice(0, 12)}`
      const user = await payload.create({
        collection: 'users',
        data: {
          provider: 'member-test',
          providerUserId: key,
          identity: `member-test:${key}`,
          nickname,
          nicknameKey: nickname,
          displayName: nickname,
          displayNameKey: nickname,
          avatar: 'other',
        },
      })
      members.push(user.id)
    }
    const results = await Promise.all(
      members
        .slice(1, MEMBER_INTRODUCTION_QUOTA + 2)
        .map((target) =>
          call(a, { action: 'introduction', target, text: 'A personal introduction.' }),
        ),
    )
    expect(results.filter((value) => value.status === 200)).toHaveLength(MEMBER_INTRODUCTION_QUOTA)
    expect(results.filter((value) => value.status === 429)).toHaveLength(1)
    const next = member(MEMBER_INTRODUCTION_QUOTA + 2)
    await payload.delete({ collection: 'users', id: member(1) })
    expect(
      (await call(a, { action: 'introduction', target: next, text: 'Still limited.' })).status,
    ).toBe(429)
    vi.setSystemTime(now + MEMBER_INTRODUCTION_WINDOW_MS)
    expect(
      (await call(a, { action: 'introduction', target: next, text: 'Now allowed.' })).status,
    ).toBe(200)
  })

  it('retains pending introductions and contact permission independently of text expiry', async () => {
    const a = member(0),
      b = member(1)
    await call(a, { action: 'introduction', target: b, text: 'Pending introduction.' })
    vi.setSystemTime(now + 3 * MEMBER_DAY_MS)
    const pending = memberReplySchema.parse((await call(b, { action: 'inbox', page: 1 })).body)
    expect(pending.kind === 'inbox' && pending.requests).toHaveLength(1)
    expect((await call(a, { action: 'profile', target: b })).body.profile).toMatchObject({
      pendingIntroduction: 'Pending introduction.',
    })
    expect((await call(b, { action: 'profile', target: a })).body.profile).toMatchObject({
      pendingIntroduction: null,
    })
    expect((await call(member(2), { action: 'profile', target: b })).body.profile).toMatchObject({
      pendingIntroduction: null,
    })
    expect(
      (await call(a, { action: 'send', target: b, key: randomUUID(), text: 'Not accepted.' }))
        .status,
    ).toBe(409)
    expect((await call(b, { action: 'accept', target: a })).status).toBe(200)
    expect((await call(a, { action: 'profile', target: b })).body.profile).toMatchObject({
      pendingIntroduction: null,
    })
    const acceptedAt = Date.now()
    await payload.update({ collection: 'users', id: a, data: { messageRetention: 'day' } })
    vi.setSystemTime(acceptedAt + 3600000)
    expect(
      (await call(a, { action: 'send', target: b, key: randomUUID(), text: 'Follow-up.' })).status,
    ).toBe(200)
    vi.setSystemTime(acceptedAt + MEMBER_DAY_MS)
    let conversation = memberReplySchema.parse(
      (await call(b, { action: 'conversation', target: a, page: 1 })).body,
    )
    expect(
      conversation.kind === 'conversation' && conversation.messages.map((value) => value.text),
    ).toEqual(['Pending introduction.', 'Follow-up.'])
    vi.setSystemTime(acceptedAt + MEMBER_DAY_MS + 3600000)
    conversation = memberReplySchema.parse(
      (await call(b, { action: 'conversation', target: a, page: 1 })).body,
    )
    expect(
      conversation.kind === 'conversation' && conversation.messages.map((value) => value.text),
    ).toEqual(['Pending introduction.'])
    expect((await call(a, { action: 'introduction', target: b, text: 'Retry.' })).status).toBe(409)
    expect(
      (await call(a, { action: 'send', target: b, key: randomUUID(), text: 'Permission remains.' }))
        .status,
    ).toBe(200)
  })

  it.each([
    ['hour', 60 * 60 * 1000],
    ['day', MEMBER_DAY_MS],
    ['week', 7 * MEMBER_DAY_MS],
    ['month', 30 * MEMBER_DAY_MS],
  ])(
    'expires a %s request from its send time without permitting another request',
    async (retention, duration) => {
      const a = member(0),
        b = member(1)
      await payload.update({ collection: 'users', id: a, data: { messageRetention: retention } })
      expect(
        (await call(a, { action: 'introduction', target: b, text: 'Expiring request' })).status,
      ).toBe(200)
      vi.setSystemTime(now + duration - 1)
      expect((await call(b, { action: 'inbox', page: 1 })).body.requests).toHaveLength(1)
      vi.setSystemTime(now + duration)
      expect((await call(b, { action: 'inbox', page: 1 })).body.requests).toHaveLength(0)
      expect((await call(b, { action: 'unread' })).body.count).toBe(0)
      expect((await call(b, { action: 'accept', target: a })).status).toBe(409)
      expect((await call(a, { action: 'introduction', target: b, text: 'Retry' })).status).toBe(409)
    },
  )

  it('keeps accepted requests on their original deadline and applies each sender’s setting only to new messages', async () => {
    const a = member(0),
      b = member(1)
    await payload.update({ collection: 'users', id: a, data: { messageRetention: 'hour' } })
    await call(a, { action: 'introduction', target: b, text: 'Expiring introduction' })
    vi.setSystemTime(now + 30 * 60 * 1000)
    expect((await call(b, { action: 'accept', target: a })).status).toBe(200)
    await payload.update({ collection: 'users', id: a, data: { messageRetention: 'never' } })
    await call(a, { action: 'send', target: b, text: 'Permanent', key: randomUUID() })
    await payload.update({ collection: 'users', id: b, data: { messageRetention: 'day' } })
    await call(b, { action: 'send', target: a, text: 'One day', key: randomUUID() })
    const before = (await call(a, { action: 'conversation', target: b, page: 1 })).body.messages
    expect(before).toHaveLength(3)
    expect(before).toEqual(
      expect.arrayContaining([
        expect.objectContaining({
          text: 'Expiring introduction',
          expiresAt: new Date(now + 60 * 60 * 1000).toISOString(),
        }),
        expect.objectContaining({ text: 'Permanent', expiresAt: null }),
        expect.objectContaining({
          text: 'One day',
          expiresAt: new Date(now + 30 * 60 * 1000 + MEMBER_DAY_MS).toISOString(),
        }),
      ]),
    )
    vi.setSystemTime(now + 60 * 60 * 1000)
    const remaining = (await call(a, { action: 'conversation', target: b, page: 1 })).body.messages
    expect(remaining).toHaveLength(2)
    expect(remaining).toEqual(
      expect.arrayContaining([
        expect.objectContaining({ text: 'Permanent' }),
        expect.objectContaining({ text: 'One day' }),
      ]),
    )
    vi.setSystemTime(now + 30 * 60 * 1000 + MEMBER_DAY_MS)
    expect(
      (await call(a, { action: 'conversation', target: b, page: 1 })).body.messages,
    ).toMatchObject([{ text: 'Permanent', expiresAt: null }])
  })

  it('removes the pending preview when the recipient blocks the request', async () => {
    const a = member(0),
      b = member(1)
    await call(a, { action: 'introduction', target: b, text: 'Pending request.' })
    await call(b, { action: 'block', target: a })
    expect((await call(a, { action: 'profile', target: b })).body.profile).toMatchObject({
      pendingIntroduction: null,
      contact: 'unavailable',
    })
  })

  it('prevents decline and block bypasses, and only the recipient can reopen', async () => {
    const a = member(0),
      b = member(1)
    await call(a, { action: 'introduction', target: b, text: 'Introduction.' })
    await call(b, { action: 'decline', target: a })
    expect((await call(a, { action: 'profile', target: b })).body.profile).toMatchObject({
      pendingIntroduction: null,
    })

    expect((await call(a, { action: 'introduction', target: b, text: 'Retry.' })).status).toBe(409)
    expect((await call(a, { action: 'reopen', target: b })).status).toBe(409)
    await call(b, { action: 'block', target: a })
    await call(b, { action: 'unblock', target: a })
    expect((await call(b, { action: 'profile', target: a })).body.profile.canReopen).toBe(true)
    expect((await call(b, { action: 'reopen', target: a })).status).toBe(200)
    await call(b, { action: 'block', target: a })
    expect(
      (await call(a, { action: 'send', target: b, key: randomUUID(), text: 'Blocked.' })).status,
    ).toBe(409)
    await call(b, { action: 'unblock', target: a })
    expect(
      (await call(a, { action: 'send', target: b, key: randomUUID(), text: 'Unblocked.' })).status,
    ).toBe(200)
  })

  it('retains a declined request until expiry and permits retry after seven days', async () => {
    const a = member(0),
      b = member(1)
    await payload.update({ collection: 'users', id: a, data: { messageRetention: 'hour' } })
    await call(a, { action: 'introduction', target: b, text: 'Hello' })
    await call(b, { action: 'decline', target: a })
    expect((await call(b, { action: 'conversation', target: a, page: 1 })).body).toMatchObject({
      request: { declinedAt: new Date(now).toISOString() },
      messages: [{ text: 'Hello', own: false }],
    })
    expect((await call(b, { action: 'private-chats', page: 1 })).body).toMatchObject({ chats: [] })
    vi.setSystemTime(now + 60 * 60 * 1000)
    expect((await call(b, { action: 'conversation', target: a, page: 1 })).body).toMatchObject({
      messages: [],
    })
    vi.setSystemTime(now + MEMBER_DECLINED_RETRY_MS - 1)
    expect((await call(a, { action: 'introduction', target: b, text: 'Retry' })).status).toBe(409)
    vi.setSystemTime(now + MEMBER_DECLINED_RETRY_MS)
    expect((await call(a, { action: 'introduction', target: b, text: 'Retry' })).status).toBe(200)
    expect((await call(b, { action: 'conversation', target: a, page: 1 })).body).toMatchObject({
      messages: [{ text: 'Retry', own: false }],
    })
  })

  it('enforces exact text limits, idempotent delivery and an account-wide flood limit', async () => {
    const a = member(0),
      b = member(1),
      c = member(2)
    expect(
      (await call(a, { action: 'introduction', target: b, text: 'x'.repeat(501) })).status,
    ).toBe(400)
    expect(
      (await call(a, { action: 'introduction', target: b, text: 'x'.repeat(500) })).status,
    ).toBe(200)
    await call(b, { action: 'accept', target: a })
    await accept(a, c)
    expect(
      (await call(a, { action: 'send', target: b, key: randomUUID(), text: 'x'.repeat(2001) }))
        .status,
    ).toBe(400)
    const key = randomUUID()
    expect((await call(a, { action: 'send', target: b, key, text: 'x'.repeat(2000) })).status).toBe(
      200,
    )
    expect((await call(a, { action: 'send', target: b, key, text: 'x'.repeat(2000) })).status).toBe(
      200,
    )
    for (let index = 0; index < 4; index++)
      expect(
        (
          await call(a, {
            action: 'send',
            target: index % 2 ? b : c,
            key: randomUUID(),
            text: 'More.',
          })
        ).status,
      ).toBe(200)
    expect(
      (await call(a, { action: 'send', target: c, key: randomUUID(), text: 'Too fast.' })).status,
    ).toBe(429)
    vi.setSystemTime(now + 5000)
    expect(
      (await call(a, { action: 'send', target: c, key: randomUUID(), text: 'Allowed now.' }))
        .status,
    ).toBe(200)
  })

  it('retains person reports and blocks beyond the former 30-day expiry', async () => {
    const a = member(0),
      b = member(1)
    const key = randomUUID()
    await payload.create({
      collection: 'person-reports',
      data: {
        key,
        reporter: `member-${a}`,
        target: `member-${b}`,
        targetMember: b,
        nickname: 'Reported person',
        reason: 'spam',
        note: 'Context only',
        status: 'open',
        expiresAt: new Date(now + 30 * MEMBER_DAY_MS).toISOString(),
      },
    })
    try {
      expect((await call(a, { action: 'block', target: b })).status).toBe(200)
      for (const days of [1, 30, 60]) {
        vi.setSystemTime(now + days * MEMBER_DAY_MS)
        expect((await call(a, { action: 'prune' })).status).toBe(200)
        expect(
          (await payload.count({ collection: 'person-reports', where: { key: { equals: key } } }))
            .totalDocs,
        ).toBe(1)
        expect((await call(a, { action: 'profile', target: b })).body.profile.blocked).toBe(true)
      }
    } finally {
      await payload.delete({ collection: 'person-reports', where: { key: { equals: key } } })
    }
  })

  it('retains only reported evidence for 30 days, including after account deletion', async () => {
    const a = member(0),
      b = member(1)
    await accept(a, b)
    const key = randomUUID()
    await call(a, { action: 'send', target: b, key, text: 'Selected evidence.' })
    expect((await call(a, { action: 'report', target: b, key, reason: 'other' })).status).toBe(409)
    const reporterTag = `m-${'a'.repeat(32)}`
    expect(
      (
        await call(
          b,
          {
            action: 'report',
            target: a,
            key,
            reason: 'spam',
            note: 'Unwanted advertising.',
          },
          'service',
          reporterTag,
        )
      ).status,
    ).toBe(200)
    const stored = await payload.find({
      collection: 'member-message-reports',
      where: { key: { equals: `${b}:${key}` } },
      showHiddenFields: true,
    })
    expect(stored.docs[0]?.reporterTag).toBe(reporterTag)
    expect((await call(b, { action: 'profile', target: a })).body.profile.blocked).toBe(true)
    expect((await call(b, { action: 'inbox', page: 1 })).body.conversations).toEqual([])
    expect(
      (await call(a, { action: 'send', target: b, key: randomUUID(), text: 'Not allowed.' }))
        .status,
    ).toBe(409)
    expect(
      (await call(b, { action: 'send', target: a, key: randomUUID(), text: 'Not allowed either.' }))
        .status,
    ).toBe(409)
    await payload.delete({ collection: 'users', id: a })
    expect(
      (await payload.count({ collection: 'member-messages', where: { key: { equals: key } } }))
        .totalDocs,
    ).toBe(0)
    vi.setSystemTime(now + MEMBER_DAY_MS)
    await call(b, { action: 'prune' })
    expect(
      (
        await payload.count({
          collection: 'member-message-reports',
          where: { key: { equals: `${b}:${key}` } },
        })
      ).totalDocs,
    ).toBe(1)
    vi.setSystemTime(now + 30 * MEMBER_DAY_MS)
    await call(b, { action: 'prune' })
    expect(
      (
        await payload.count({
          collection: 'member-message-reports',
          where: { key: { equals: `${b}:${key}` } },
        })
      ).totalDocs,
    ).toBe(0)
  })

  it('reports and blocks pending senders atomically, supports retries, and limits report details to their reporter and retention', async () => {
    const a = member(0),
      b = member(1),
      c = member(2)
    await call(a, { action: 'introduction', target: b, text: 'Automatically included evidence.' })
    const inbox = await call(b, { action: 'inbox', page: 1 })
    const key = inbox.body.requests[0].message.key
    expect(
      (
        await call(b, {
          action: 'report',
          target: a,
          key,
          reason: 'harassment',
          note: 'x'.repeat(1001),
        })
      ).status,
    ).toBe(400)
    const hooks = payload.collections['member-contacts'].config.hooks!
    const before = hooks.beforeChange ?? []
    hooks.beforeChange = [
      ...before,
      () => {
        throw new Error('Test block failure')
      },
    ]
    try {
      expect(
        (await call(b, { action: 'report', target: a, key, reason: 'harassment' })).status,
      ).toBe(503)
    } finally {
      hooks.beforeChange = before
    }
    expect(
      (
        await payload.count({
          collection: 'member-message-reports',
          where: { key: { equals: `${b}:${key}` } },
        })
      ).totalDocs,
    ).toBe(0)
    expect((await call(b, { action: 'profile', target: a })).body.profile).toMatchObject({
      blocked: false,
      contact: 'incoming',
    })
    const note = 'x'.repeat(1000)
    const command = { action: 'report', target: a, key, reason: 'harassment', note } as const
    expect((await call(b, command)).status).toBe(200)
    const reporterTag = `m-${'b'.repeat(32)}`
    expect((await call(b, command, 'service', reporterTag)).status).toBe(200)
    expect((await call(b, command, 'service', `m-${'c'.repeat(32)}`)).status).toBe(200)
    const evidence = await payload.find({
      collection: 'member-message-reports',
      where: { key: { equals: `${b}:${key}` } },
      showHiddenFields: true,
    })
    expect(evidence.docs).toHaveLength(1)
    expect(evidence.docs[0]).toMatchObject({
      text: 'Automatically included evidence.',
      note,
      reason: 'harassment',
      sender: a,
      reporter: b,
      reporterTag,
    })
    for (const action of ['profile', 'conversation'] as const) {
      const own = await call(
        b,
        action === 'profile' ? { action, target: a } : { action, target: a, page: 1 },
      )
      expect(own.body.reports).toMatchObject([
        { key, text: 'Automatically included evidence.', reason: 'harassment', note },
      ])
      const other = await call(
        a,
        action === 'profile' ? { action, target: b } : { action, target: b, page: 1 },
      )
      expect(other.body.reports).toEqual([])
    }
    expect((await call(b, { action: 'blocked', page: 1 })).body.people).toMatchObject([
      { profile: { id: String(a), blocked: true }, report: { reason: 'harassment', note } },
    ])
    expect((await call(a, { action: 'blocked', page: 1 })).body.people).toEqual([])
    await call(c, { action: 'block', target: a })
    expect((await call(c, { action: 'blocked', page: 1 })).body.people).toMatchObject([
      { profile: { id: String(a), blocked: true }, report: null },
    ])
    expect((await call(b, { action: 'inbox', page: 1 })).body.requests).toEqual([])
    expect((await call(b, { action: 'unread' })).body.count).toBe(0)
    expect((await call(a, { action: 'introduction', target: b, text: 'Again.' })).status).toBe(409)
    vi.setSystemTime(now + 30 * MEMBER_DAY_MS)
    expect((await call(b, { action: 'profile', target: a })).body.reports).toEqual([])
    expect((await call(b, { action: 'blocked', page: 1 })).body.people).toMatchObject([
      { profile: { id: String(a), blocked: true }, report: null },
    ])
    await call(b, { action: 'unblock', target: a })
    expect((await call(b, { action: 'blocked', page: 1 })).body.people).toEqual([])
    expect((await call(b, { action: 'profile', target: a })).body.profile.canReopen).toBe(true)
  })

  it('keeps concurrent public-report explanations with the captured message and deduplicates retries', async () => {
    const record = await payload.create({
      collection: 'reports',
      data: {
        messageId: randomUUID(),
        status: 'open',
        roomSlug: 'general',
        text: 'Captured by the server.',
        nickname: 'Sender',
        reasons: ['spam'],
        reporterCount: 2,
      },
    })
    const submit = async (note: unknown, role: 'service' | 'moderator' = 'service') => {
      const req = await createLocalReq(
        {
          user: {
            id: 1,
            collection: 'admins',
            email: 'service@example.test',
            role,
            createdAt: new Date().toISOString(),
            updatedAt: new Date().toISOString(),
          },
        },
        payload,
      )
      req.json = async () => ({ messageId: record.messageId, reason: 'spam', note })
      return reportNotesEndpoint.handler(req)
    }
    try {
      expect((await submit('Not authorized.', 'moderator')).status).toBe(403)
      expect((await submit('x'.repeat(1001))).status).toBe(400)
      const results = await Promise.all([
        submit('First explanation.'),
        submit('Second explanation.'),
      ])
      expect(results.map((value) => value.status)).toEqual([200, 200])
      expect((await submit('First explanation.')).status).toBe(200)
      const stored = await payload.findByID({ collection: 'reports', id: record.id })
      expect(stored.text).toBe('Captured by the server.')
      expect(stored.notes?.map((value) => value.note).sort()).toEqual([
        'First explanation.',
        'Second explanation.',
      ])
    } finally {
      await payload.delete({ collection: 'reports', id: record.id })
    }
  })

  it('serializes bulk account deletion against member delivery without deadlocking', async () => {
    const a = member(0),
      b = member(1)
    await accept(a, b)
    const [deleted, sent] = await Promise.all([
      payload.delete({ collection: 'users', where: { id: { in: [b, a] } } }),
      call(a, { action: 'send', target: b, key: randomUUID(), text: 'Concurrent delivery.' }),
    ])
    expect(deleted.errors).toHaveLength(0)
    expect([200, 401]).toContain(sent.status)
    expect(
      (await payload.count({ collection: 'member-messages', where: { sender: { equals: a } } }))
        .totalDocs,
    ).toBe(0)
  })

  it('counts incoming requests and only unread, unexpired, unblocked received messages', async () => {
    const a = member(0),
      b = member(1)
    await call(a, { action: 'introduction', target: b, text: 'Introduction.' })
    const unread = async () => memberReplySchema.parse((await call(b, { action: 'unread' })).body)
    const chats = async () =>
      memberReplySchema.parse((await call(b, { action: 'private-chats', page: 1 })).body)
    expect(await unread()).toMatchObject({ kind: 'unread', count: 1 })
    expect(await chats()).toMatchObject({ chats: [{ unread: 1 }] })
    const conversation = memberReplySchema.parse(
      (await call(b, { action: 'conversation', target: a, page: 1 })).body,
    )
    if (conversation.kind !== 'conversation') throw new Error('Expected conversation')
    await call(b, { action: 'read', target: a, keys: ['not-the-introduction'] })
    expect(await chats()).toMatchObject({ chats: [{ unread: 1 }] })
    await call(b, { action: 'read', target: a, keys: [conversation.messages[0].key] })
    expect(await unread()).toMatchObject({ kind: 'unread', count: 0 })
    expect(await chats()).toMatchObject({ chats: [{ unread: 0 }] })
    await call(b, { action: 'accept', target: a })
    await payload.update({ collection: 'users', id: a, data: { messageRetention: 'day' } })
    const first = randomUUID(),
      second = randomUUID()
    await call(a, { action: 'send', target: b, key: first, text: 'First.' })
    await call(a, { action: 'send', target: b, key: second, text: 'Second.' })
    expect(await unread()).toMatchObject({ kind: 'unread', count: 2 })
    expect(await chats()).toMatchObject({ chats: [{ unread: 2 }] })
    expect((await call(b, { action: 'read', target: a, keys: [first] })).status).toBe(200)
    expect(await unread()).toMatchObject({ kind: 'unread', count: 1 })
    expect(await chats()).toMatchObject({ chats: [{ unread: 1 }] })
    await call(b, { action: 'block', target: a })
    expect(await unread()).toMatchObject({ kind: 'unread', count: 0 })
    await call(b, { action: 'unblock', target: a })
    expect(await unread()).toMatchObject({ kind: 'unread', count: 1 })
    vi.setSystemTime(now + MEMBER_DAY_MS)
    expect(await unread()).toMatchObject({ kind: 'unread', count: 0 })
  })
})
