import { APIError, type Endpoint, type PayloadRequest, type Where } from 'payload'
import { z } from 'zod'
import {
  MEMBER_DAY_MS,
  MEMBER_DECLINED_RETRY_MS,
  MEMBER_INTRODUCTION_QUOTA,
  MEMBER_INTRODUCTION_WINDOW_MS,
  MEMBER_REACTION_KINDS,
  SIDEBAR_UNREAD_EXACT_LIMIT,
  memberCommandSchema,
  memberReplySchema,
  appendMemberEvent,
  memberEventsFor,
  latestMemberEvent,
  type MemberCommand,
  type MemberProfile,
  type MemberReply,
  type MemberConversationEvent,
} from '../../../shared/memberProtocol.mjs'
import type { MemberContact, User } from './payload-types'
import { lockMembers } from './memberLock'
import {
  messageExpiresAt,
  messageRetentionSchema,
  type MessageRetention,
} from '../../../shared/messageRetention.mjs'

const idOf = (value: number | User) => (typeof value === 'number' ? value : value.id)
const expires = (time: number) => new Date(time).toISOString()
const deadline = (retention: MessageRetention | undefined, now: number) => {
  const value = messageExpiresAt(retention ?? 'never', now)
  return value === null ? null : expires(value)
}
const liveMessage = (now: number): Where => ({
  or: [{ expiresAt: { exists: false } }, { expiresAt: { greater_than: expires(now) } }],
})
const liveRequest = (now: number): Where => ({
  and: [
    { introduction: { exists: true } },
    {
      or: [
        { introductionExpiresAt: { exists: false } },
        { introductionExpiresAt: { greater_than: expires(now) } },
      ],
    },
  ],
})
const introductionIsLive = (contact: MemberContact, now: number) =>
  Boolean(contact.introduction) &&
  (!contact.introductionExpiresAt || Date.parse(contact.introductionExpiresAt) > now)
const unavailable = () => new APIError('member_contact_unavailable', 409)
const participant = (contact: MemberContact, actor: number) =>
  idOf(contact.first) === actor || idOf(contact.second) === actor
const blocked = (contact: MemberContact) => Boolean(contact.blockedBy?.length)
// Block-only records have no real introduction, even if an older client reopened one.
const blockOnly = (contact: MemberContact) => !contact.introducedAt
const other = (contact: MemberContact, actor: number) =>
  idOf(contact.first) === actor ? idOf(contact.second) : idOf(contact.first)
function checkBulk(result: { errors: unknown[] }) {
  if (result.errors.length) throw new Error('Member storage operation failed')
}
const reactionsOf = (value: unknown): string[] =>
  Array.isArray(value)
    ? value
        .filter((emoji): emoji is string => typeof emoji === 'string')
        .slice(0, MEMBER_REACTION_KINDS)
    : []
const pausedSidebarSchema = z.record(
  z.string().regex(/^[1-9]\d*$/),
  z.object({
    id: z.number().int().positive(),
    sentAt: z.string().datetime(),
    expiresAt: z.string().datetime().nullable(),
  }),
)
const pausedSidebarOf = (contact: MemberContact) =>
  pausedSidebarSchema.parse(contact.pausedSidebar ?? {})

async function perform(
  req: PayloadRequest,
  actor: number,
  command: MemberCommand,
  reporterTag?: string,
): Promise<MemberReply> {
  const { payload } = req
  const transaction = await payload.db.beginTransaction()
  if (transaction === null) throw new Error('Member features require database transactions')
  req.transactionID = transaction
  try {
    const target =
      'target' in command ? (command.target === 'self' ? actor : command.target) : actor
    if (typeof target !== 'number') throw new APIError('invalid_member_target', 400)
    await lockMembers(req, [actor, target])
    const now = Date.now()
    const ok: MemberReply = { kind: 'ok', now }
    const user = await payload.findByID({
      collection: 'users',
      id: actor,
      depth: 0,
      req,
      disableErrors: true,
    })
    if (!user) throw new APIError('invalid_token', 401)
    const key = `${Math.min(actor, target)}:${Math.max(actor, target)}`
    const findContact = async (a = actor, b = target) =>
      (
        await payload.find({
          collection: 'member-contacts',
          where: { key: { equals: `${Math.min(a, b)}:${Math.max(a, b)}` } },
          limit: 1,
          depth: 0,
          req,
        })
      ).docs[0]
    const retryAt = (value: MemberContact) =>
      Date.parse(value.declinedAt ?? value.updatedAt) + MEMBER_DECLINED_RETRY_MS
    const canRetry = (value: MemberContact) =>
      value.state === 'declined' &&
      idOf(value.initiator) === actor &&
      !blocked(value) &&
      retryAt(value) <= now
    const profile = async (id: number): Promise<MemberProfile> => {
      const member =
        id === actor
          ? user
          : await payload.findByID({ collection: 'users', id, depth: 0, req, disableErrors: true })
      if (!member) throw new APIError('member_not_found', 404)
      const contact = id === actor ? undefined : await findContact(actor, id)
      const favorite =
        id !== actor &&
        (
          await payload.count({
            collection: 'member-favorites',
            where: { key: { equals: `${actor}:${id}` } },
            req,
          })
        ).totalDocs > 0
      return {
        id: String(id),
        nickname: member.displayName || member.nickname,
        avatar: member.avatar ?? null,
        picture: member.picture ?? null,
        age: member.age ?? null,
        bio: member.bio ?? '',
        interests: member.interests ?? [],
        languages: member.languages ?? [],
        cityRegion: member.cityRegion ?? '',
        country: member.country ?? '',
        openTo: member.openTo ?? [],
        interestedIn: member.interestedIn ?? [],
        sexualInterests: member.sexualInterests ?? [],
        owner: id === actor,
        blocked: Boolean(contact?.blockedBy?.some((value) => idOf(value) === actor)),
        favorite,
        favoritable: id !== actor,
        canReopen: Boolean(
          contact?.state === 'declined' &&
          !blockOnly(contact) &&
          idOf(contact.initiator) !== actor &&
          !blocked(contact),
        ),
        pendingIntroduction:
          contact?.state === 'pending' &&
          !blockOnly(contact) &&
          idOf(contact.initiator) === actor &&
          introductionIsLive(contact, now) &&
          !blocked(contact)
            ? (contact.introduction ?? null)
            : null,
        contact:
          contact && blocked(contact)
            ? 'unavailable'
            : !contact || blockOnly(contact) || canRetry(contact)
              ? 'none'
              : contact.state === 'accepted'
                ? 'accepted'
                : contact.state === 'pending' &&
                    idOf(contact.initiator) !== actor &&
                    introductionIsLive(contact, now)
                  ? 'incoming'
                  : 'unavailable',
      }
    }
    const contact = actor === target ? undefined : await findContact()
    const clearPausedSidebar = async (value: MemberContact) => {
      const paused = pausedSidebarOf(value)
      if (!paused[String(actor)]) return
      delete paused[String(actor)]
      await payload.update({
        collection: 'member-contacts',
        id: value.id,
        data: { pausedSidebar: Object.keys(paused).length ? paused : null },
        req,
      })
    }
    const unreadMessageWhere = (value: MemberContact): Where => ({
      and: [
        { contact: { equals: value.id } },
        { recipient: { equals: actor } },
        { readAt: { exists: false } },
        liveMessage(now),
      ],
    })
    const unreadMessages = async (value: MemberContact) =>
      (
        await payload.count({
          collection: 'member-messages',
          where: unreadMessageWhere(value),
          req,
        })
      ).totalDocs
    const sidebarUnreadMessages = async (value: MemberContact) =>
      (
        await payload.find({
          collection: 'member-messages',
          where: unreadMessageWhere(value),
          depth: 0,
          limit: SIDEBAR_UNREAD_EXACT_LIMIT + 1,
          pagination: false,
          sort: ['sentAt', 'id'],
          select: { key: true },
          req,
        })
      ).docs
    const ownMessageReports = async (keys?: string[]) => {
      const reports = await payload.find({
        collection: 'member-message-reports',
        where: {
          and: [
            { reporter: { equals: actor } },
            { sender: { equals: target } },
            { expiresAt: { greater_than: expires(now) } },
            ...(keys ? [{ key: { in: keys.map((key) => `${actor}:${key}`) } }] : []),
          ],
        },
        depth: 0,
        pagination: false,
        limit: 0,
        req,
      })
      return reports.docs.map((report) => ({
        key: report.key.slice(`${actor}:`.length),
        text: report.text,
        sentAt: report.sentAt,
        reason: report.reason,
        note: report.note ?? null,
        reportedAt: report.createdAt,
      }))
    }
    const requireContact = () => {
      if (!contact || blockOnly(contact) || !participant(contact, actor)) throw unavailable()
      return contact
    }
    const removeFavorite = async () =>
      checkBulk(
        await payload.delete({
          collection: 'member-favorites',
          where: { key: { equals: `${actor}:${target}` } },
          req,
        }),
      )
    const setBlocked = async (
      value: MemberContact,
      on: boolean,
      event: MemberConversationEvent['event'] = on ? 'blocked' : 'unblocked',
    ) => {
      const ids = value.blockedBy?.map(idOf) ?? []
      const changed =
        ids.includes(actor) !== on ||
        (event === 'reported' &&
          memberEventsFor(value.conversationEvents, String(actor), now)
            .reverse()
            .find((value) => value.own)?.event !== event)
      await payload.update({
        collection: 'member-contacts',
        id: value.id,
        req,
        data: {
          blockedBy: on ? [...new Set([...ids, actor])] : ids.filter((id) => id !== actor),
          ...(changed
            ? {
                conversationEvents: appendMemberEvent(
                  value.conversationEvents,
                  String(actor),
                  event,
                  now,
                ),
              }
            : {}),
          ...(on && value.state === 'pending'
            ? { state: 'declined' as const, introduction: null }
            : {}),
        },
      })
      if (on) await removeFavorite()
    }
    const introduction = (value: MemberContact) => ({
      key: `intro-${value.id}`,
      text: value.introduction ?? '',
      own: idOf(value.initiator) === actor,
      sentAt: value.introducedAt ?? value.createdAt,
      expiresAt: value.introductionExpiresAt ?? null,
      reactions: reactionsOf(value.introductionReactions),
    })
    let reply: MemberReply = ok
    switch (command.action) {
      case 'message-reports':
        reply = { kind: 'message-reports', reports: await ownMessageReports(command.keys), now }
        break
      case 'profile':
        reply = {
          kind: 'profile',
          profile: await profile(target),
          reports: await ownMessageReports(),
          now,
        }
        break
      case 'unread': {
        const [requests, messages] = await Promise.all([
          payload.count({
            collection: 'member-contacts',
            where: {
              and: [
                { or: [{ first: { equals: actor } }, { second: { equals: actor } }] },
                { state: { equals: 'pending' } },
                { introducedAt: { exists: true } },
                { initiator: { not_equals: actor } },
                { introductionReadAt: { exists: false } },
                { blockedBy: { exists: false } },
                liveRequest(now),
              ],
            },
            req,
          }),
          payload.count({
            collection: 'member-messages',
            where: {
              and: [
                { recipient: { equals: actor } },
                { readAt: { exists: false } },
                liveMessage(now),
                { 'contact.blockedBy': { exists: false } },
                { 'contact.state': { equals: 'accepted' } },
                { 'contact.introducedAt': { exists: true } },
              ],
            },
            req,
          }),
        ])
        reply = { kind: 'unread', count: requests.totalDocs + messages.totalDocs, now }
        break
      }
      case 'save-profile':
        await payload.update({
          collection: 'users',
          id: actor,
          req,
          data: {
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
          },
        })
        // Read the saved values, not the owner snapshot loaded before the update.
        reply = {
          kind: 'profile',
          profile: {
            ...(await profile(actor)),
            bio: command.bio,
            interests: command.interests,
            languages: command.languages,
            cityRegion: command.cityRegion,
            country: command.country ?? user.country ?? '',
            openTo: command.openTo ?? user.openTo ?? [],
            interestedIn: command.interestedIn ?? user.interestedIn ?? [],
            sexualInterests: command.sexualInterests ?? user.sexualInterests ?? [],
          },
          now,
        }
        break
      case 'gallery':
      case 'save-gallery': {
        if (command.action === 'gallery' && target !== actor) {
          const member = await payload.findByID({
            collection: 'users',
            id: target,
            depth: 0,
            req,
            disableErrors: true,
          })
          if (!member) throw new APIError('member_not_found', 404)
        }
        const gallery = (
          await payload.find({
            collection: 'profile-galleries',
            where: { owner: { equals: target } },
            limit: 1,
            depth: 0,
            req,
          })
        ).docs[0]
        if (command.action === 'save-gallery') {
          if ((gallery?.revision ?? null) !== command.revision)
            throw new APIError('gallery_changed', 409)
          const revision = crypto.randomUUID()
          const data = { owner: actor, revision, images: command.images }
          if (gallery)
            await payload.update({ collection: 'profile-galleries', id: gallery.id, data, req })
          else await payload.create({ collection: 'profile-galleries', data, req })
          reply = { kind: 'gallery', revision, images: command.images, now }
        } else {
          reply = {
            kind: 'gallery',
            revision: gallery?.revision ?? null,
            images: z
              .array(z.string())
              .max(5)
              .parse(gallery?.images ?? []),
            now,
          }
        }
        break
      }
      case 'introduction': {
        if (
          actor === target ||
          (contact && (blocked(contact) || (!blockOnly(contact) && !canRetry(contact))))
        )
          throw unavailable()
        await profile(target)
        const count = await payload.count({
          collection: 'member-introductions',
          where: {
            and: [
              { sender: { equals: actor } },
              { sentAt: { greater_than: expires(now - MEMBER_INTRODUCTION_WINDOW_MS) } },
            ],
          },
          req,
        })
        if (count.totalDocs >= MEMBER_INTRODUCTION_QUOTA)
          throw new APIError('member_introduction_limit', 429)
        const data = {
          initiator: actor,
          state: 'pending' as const,
          introduction: command.text,
          introducedAt: expires(now),
          introductionReadAt: null,
          messageActivityAt: expires(now),
          hiddenFrom: [],
          pausedSidebar: null,
          acceptedAt: null,
          declinedAt: null,
          introductionReactions: [],
          introductionExpiresAt: deadline(
            messageRetentionSchema.parse(user.messageRetention ?? 'never'),
            now,
          ),
        }
        if (contact)
          await payload.update({ collection: 'member-contacts', id: contact.id, data, req })
        else
          await payload.create({
            collection: 'member-contacts',
            data: { key, first: Math.min(actor, target), second: Math.max(actor, target), ...data },
            req,
          })
        await payload.create({
          collection: 'member-introductions',
          data: { sender: actor, sentAt: expires(now) },
          req,
        })
        break
      }
      case 'accept':
      case 'decline':
      case 'reopen': {
        const value = requireContact()
        if (
          idOf(value.initiator) === actor ||
          blocked(value) ||
          (command.action !== 'reopen' && !introductionIsLive(value, now)) ||
          (command.action === 'reopen' ? value.state !== 'declined' : value.state !== 'pending')
        )
          throw unavailable()
        await payload.update({
          collection: 'member-contacts',
          id: value.id,
          req,
          data:
            command.action === 'decline'
              ? {
                  state: 'declined',
                  declinedAt: expires(now),
                  conversationEvents: appendMemberEvent(
                    value.conversationEvents,
                    String(actor),
                    'declined',
                    now,
                  ),
                }
              : {
                  state: 'accepted',
                  acceptedAt: expires(now),
                  ...(command.action === 'reopen' &&
                  value.declinedAt &&
                  !memberEventsFor(value.conversationEvents, String(actor), now).some(
                    (event) => event.event === 'declined' && event.sentAt === value.declinedAt,
                  )
                    ? {
                        conversationEvents: appendMemberEvent(
                          value.conversationEvents,
                          String(actor),
                          'declined',
                          Date.parse(value.declinedAt),
                        ),
                      }
                    : {}),
                  declinedAt: null,
                },
        })
        break
      }
      case 'block':
      case 'unblock':
      case 'report-person':
      case 'withdraw-person-report': {
        if (actor === target) throw new APIError('invalid_member_target', 400)
        if (command.action === 'unblock' && (await ownMessageReports()).length)
          throw new APIError('person_report_active', 409)
        if (command.action !== 'withdraw-person-report') await profile(target)
        else
          checkBulk(
            await payload.delete({
              collection: 'member-message-reports',
              where: { and: [{ reporter: { equals: actor } }, { sender: { equals: target } }] },
              req,
            }),
          )
        const on = command.action === 'block' || command.action === 'report-person'
        const event =
          command.action === 'report-person'
            ? 'reported'
            : command.action === 'withdraw-person-report'
              ? 'report-withdrawn'
              : on
                ? 'blocked'
                : 'unblocked'
        if (!contact) {
          if (on) {
            await payload.create({
              collection: 'member-contacts',
              data: {
                key,
                first: Math.min(actor, target),
                second: Math.max(actor, target),
                initiator: target,
                state: 'declined',
                blockedBy: [actor],
                conversationEvents: appendMemberEvent([], String(actor), event, now),
              },
              req,
            })
            await removeFavorite()
          }
        } else await setBlocked(contact, on, event)
        break
      }
      case 'favorite':
      case 'unfavorite': {
        if (actor === target) throw new APIError('invalid_member_target', 400)
        await profile(target)
        if (
          command.action === 'favorite' &&
          ((contact && blocked(contact)) || (await ownMessageReports()).length)
        )
          throw unavailable()
        const key = `${actor}:${target}`
        const existing = (
          await payload.find({
            collection: 'member-favorites',
            where: { key: { equals: key } },
            limit: 1,
            depth: 0,
            req,
          })
        ).docs[0]
        if (command.action === 'favorite' && !existing)
          await payload.create({
            collection: 'member-favorites',
            data: { key, owner: actor, target },
            req,
          })
        if (command.action === 'unfavorite' && existing)
          await payload.delete({ collection: 'member-favorites', id: existing.id, req })
        break
      }
      case 'favorites': {
        const favorites = await payload.find({
          collection: 'member-favorites',
          where: { owner: { equals: actor } },
          depth: 0,
          limit: 25,
          page: command.page,
          sort: '-createdAt',
          req,
        })
        reply = {
          kind: 'favorites',
          people: await Promise.all(
            favorites.docs.map((favorite) => profile(idOf(favorite.target))),
          ),
          nextPage: favorites.hasNextPage,
          now,
        }
        break
      }
      case 'person-reports': {
        const reports = await payload.find({
          collection: 'member-message-reports',
          where: {
            and: [{ reporter: { equals: actor } }, { expiresAt: { greater_than: expires(now) } }],
          },
          depth: 0,
          limit: 25,
          page: command.page,
          sort: '-createdAt',
          req,
        })
        reply = {
          kind: 'person-reports',
          reports: await Promise.all(
            reports.docs.map(async (report) => {
              const sender = await payload.findByID({
                collection: 'users',
                id: report.sender,
                depth: 0,
                disableErrors: true,
                req,
              })
              return {
                target: String(report.sender),
                nickname: sender?.displayName || sender?.nickname || 'Former member',
                reason: report.reason,
                note: report.note ?? null,
                reportedAt: report.createdAt,
                legacy: true,
                messages: [
                  {
                    kind: 'private',
                    key: report.key.slice(`${actor}:`.length),
                    text: report.text,
                    sentAt: report.sentAt,
                  },
                ],
              }
            }),
          ),
          nextPage: reports.hasNextPage,
          now,
        }
        break
      }
      case 'inbox': {
        const contacts = await payload.find({
          collection: 'member-contacts',
          req,
          depth: 0,
          limit: 25,
          page: command.page,
          sort: '-updatedAt',
          where: {
            and: [
              { or: [{ first: { equals: actor } }, { second: { equals: actor } }] },
              { introducedAt: { exists: true } },
              {
                or: [
                  { state: { equals: 'accepted' } },
                  {
                    and: [
                      { state: { equals: 'pending' } },
                      { initiator: { not_equals: actor } },
                      liveRequest(now),
                    ],
                  },
                ],
              },
            ],
          },
        })
        const visible = contacts.docs.filter((value) => !blocked(value))
        const requests = visible.filter((value) => value.state === 'pending')
        const conversations = visible.filter((value) => value.state === 'accepted')
        reply = {
          kind: 'inbox',
          requests: await Promise.all(
            requests.map(async (value) => ({
              profile: await profile(other(value, actor)),
              message: introduction(value),
            })),
          ),
          conversations: await Promise.all(
            conversations.map(async (value) => ({
              ...(await profile(other(value, actor))),
              unread: await unreadMessages(value),
            })),
          ),
          nextPage: contacts.hasNextPage,
          now,
        }
        break
      }
      case 'private-chats': {
        const contacts = await payload.find({
          collection: 'member-contacts',
          req,
          depth: 0,
          limit: 25,
          page: command.page,
          sort: '-messageActivityAt',
          where: {
            and: [
              { or: [{ first: { equals: actor } }, { second: { equals: actor } }] },
              { introducedAt: { exists: true } },
              {
                or: [
                  { state: { equals: 'accepted' } },
                  { and: [{ state: { equals: 'pending' } }, liveRequest(now)] },
                ],
              },
            ],
          },
        })
        const visible = contacts.docs.filter(
          (value) =>
            !blocked(value) &&
            !(Array.isArray(value.hiddenFrom) && value.hiddenFrom.includes(actor)),
        )
        reply = {
          kind: 'private-chats',
          chats: await Promise.all(
            visible.map(async (value) => {
              const pause =
                value.state === 'accepted' && command.cappedUnread && command.pauseSaturatedPreviews
              const saved = pause ? pausedSidebarOf(value) : undefined
              let paused = saved?.[String(actor)]
              const sidebarUnread =
                value.state === 'accepted' && command.cappedUnread && !paused
                  ? await sidebarUnreadMessages(value)
                  : undefined
              const unread =
                value.state === 'pending'
                  ? Number(idOf(value.initiator) !== actor && !value.introductionReadAt)
                  : paused
                    ? SIDEBAR_UNREAD_EXACT_LIMIT + 1
                    : sidebarUnread
                      ? sidebarUnread.length
                      : await unreadMessages(value)
              const pausedMessage =
                pause && !paused && sidebarUnread?.length === SIDEBAR_UNREAD_EXACT_LIMIT + 1
                  ? sidebarUnread[SIDEBAR_UNREAD_EXACT_LIMIT]
                  : undefined
              const pausedId = paused?.id ?? pausedMessage?.id
              const pausedPreview =
                pausedId && (!paused?.expiresAt || Date.parse(paused.expiresAt) > now)
                  ? await payload.findByID({
                      collection: 'member-messages',
                      id: pausedId,
                      depth: 0,
                      select: { text: true, sentAt: true, expiresAt: true },
                      disableErrors: true,
                      req,
                    })
                  : undefined
              if (pausedMessage && !pausedPreview)
                throw new Error('Paused sidebar message is unavailable')
              if (pausedMessage && pausedPreview && saved) {
                paused = {
                  id: pausedMessage.id,
                  sentAt: pausedPreview.sentAt,
                  expiresAt: pausedPreview.expiresAt ?? null,
                }
                saved[String(actor)] = paused
                await payload.update({
                  collection: 'member-contacts',
                  id: value.id,
                  data: { pausedSidebar: saved },
                  req,
                })
              }
              const livePausedPreview =
                pausedPreview &&
                (!pausedPreview.expiresAt || Date.parse(pausedPreview.expiresAt) > now)
                  ? pausedPreview
                  : undefined
              const latest =
                value.state === 'accepted' && !paused
                  ? (
                      await payload.find({
                        collection: 'member-messages',
                        where: { and: [{ contact: { equals: value.id } }, liveMessage(now)] },
                        depth: 0,
                        limit: 1,
                        sort: '-sentAt',
                        req,
                      })
                    ).docs[0]
                  : undefined
              const intro = introductionIsLive(value, now) ? introduction(value) : undefined
              const lastMessage = paused
                ? livePausedPreview
                  ? {
                      text: livePausedPreview.text,
                      own: false,
                      sentAt: livePausedPreview.sentAt,
                      expiresAt: livePausedPreview.expiresAt ?? null,
                    }
                  : undefined
                : latest && (!intro || latest.sentAt >= intro.sentAt)
                  ? {
                      text: latest.text,
                      own: idOf(latest.sender) === actor,
                      sentAt: latest.sentAt,
                      expiresAt: latest.expiresAt ?? null,
                    }
                  : intro
                    ? { ...intro, introduction: true }
                    : undefined
              const lastEvent = latestMemberEvent(
                value.conversationEvents,
                String(actor),
                now,
                value.state === 'accepted' && value.acceptedAt
                  ? { own: idOf(value.initiator) !== actor, sentAt: value.acceptedAt }
                  : undefined,
              )
              return {
                profile: await profile(other(value, actor)),
                activityAt:
                  paused?.sentAt ??
                  value.messageActivityAt ??
                  value.introducedAt ??
                  value.updatedAt,
                unread,
                ...(lastMessage ? { lastMessage } : {}),
                ...(lastEvent ? { lastEvent } : {}),
              }
            }),
          ),
          nextPage: contacts.hasNextPage,
          now,
        }
        break
      }
      case 'hide-chat': {
        const value = requireContact()
        await clearPausedSidebar(value)
        const hidden = Array.isArray(value.hiddenFrom)
          ? value.hiddenFrom.filter((id): id is number => typeof id === 'number')
          : []
        await payload.update({
          collection: 'member-contacts',
          id: value.id,
          data: { hiddenFrom: [...new Set([...hidden, actor])] },
          req,
        })
        break
      }
      case 'blocked': {
        const contacts = await payload.find({
          collection: 'member-contacts',
          where: { blockedBy: { in: [actor] } },
          depth: 0,
          limit: 25,
          page: command.page,
          sort: '-updatedAt',
          req,
        })
        reply = {
          kind: 'blocked',
          people: await Promise.all(
            contacts.docs.map(async (value) => {
              const id = other(value, actor)
              const report = (
                await payload.find({
                  collection: 'member-message-reports',
                  where: {
                    and: [
                      { reporter: { equals: actor } },
                      { sender: { equals: id } },
                      { expiresAt: { greater_than: expires(now) } },
                    ],
                  },
                  depth: 0,
                  limit: 1,
                  sort: '-createdAt',
                  req,
                })
              ).docs[0]
              const hidden = Array.isArray(value.hiddenFrom) && value.hiddenFrom.includes(actor)
              const paused = pausedSidebarOf(value)?.[String(actor)]
              const intro =
                !hidden && !paused && !blockOnly(value) && introductionIsLive(value, now)
                  ? introduction(value)
                  : undefined
              const latest =
                !hidden && value.state === 'accepted'
                  ? paused
                    ? !paused.expiresAt || Date.parse(paused.expiresAt) > now
                      ? await payload.findByID({
                          collection: 'member-messages',
                          id: paused.id,
                          depth: 0,
                          disableErrors: true,
                          req,
                        })
                      : undefined
                    : (
                        await payload.find({
                          collection: 'member-messages',
                          where: { and: [{ contact: { equals: value.id } }, liveMessage(now)] },
                          depth: 0,
                          limit: 1,
                          sort: '-sentAt',
                          req,
                        })
                      ).docs[0]
                  : undefined
              const lastMessage =
                latest && (!intro || latest.sentAt >= intro.sentAt)
                  ? {
                      text: latest.text,
                      own: idOf(latest.sender) === actor,
                      sentAt: latest.sentAt,
                      expiresAt: latest.expiresAt ?? null,
                    }
                  : intro
              const lastEvent = latestMemberEvent(
                value.conversationEvents,
                String(actor),
                now,
                value.state === 'accepted' && value.acceptedAt
                  ? { own: idOf(value.initiator) !== actor, sentAt: value.acceptedAt }
                  : undefined,
              )
              return {
                profile: await profile(id),
                ...(lastMessage ? { lastMessage } : {}),
                ...(lastEvent ? { lastEvent } : {}),
                report: report
                  ? {
                      reason: report.reason,
                      note: report.note ?? null,
                      reportedAt: report.createdAt,
                    }
                  : null,
              }
            }),
          ),
          nextPage: contacts.hasNextPage,
          now,
        }
        break
      }
      case 'conversation': {
        if (target === actor) throw unavailable()
        if (contact) await clearPausedSidebar(contact)
        const status = {
          events: memberEventsFor(contact?.conversationEvents, String(actor), now),
          blockedBy: Boolean(contact?.blockedBy?.some((value) => idOf(value) !== actor)),
          reports: await ownMessageReports(),
          ...(command.page === 1 &&
          contact?.introducedAt &&
          (contact.state === 'pending' ||
            contact.state === 'accepted' ||
            contact.state === 'declined')
            ? {
                request: {
                  own: idOf(contact.initiator) === actor,
                  sentAt: contact.introducedAt,
                  messageKey: introductionIsLive(contact, now) ? `intro-${contact.id}` : null,
                  acceptedAt: contact.acceptedAt ?? null,
                  ...(contact.state === 'declined' && idOf(contact.initiator) !== actor
                    ? { declinedAt: contact.declinedAt ?? contact.updatedAt }
                    : {}),
                  ...(contact.state === 'declined' && idOf(contact.initiator) === actor
                    ? { retryAt: expires(retryAt(contact)) }
                    : {}),
                },
              }
            : {}),
        }
        if (!contact || blockOnly(contact) || contact.state !== 'accepted') {
          reply = {
            kind: 'conversation',
            ...status,
            profile: await profile(target),
            messages:
              command.page === 1 &&
              (contact?.state === 'pending' || contact?.state === 'declined') &&
              !blockOnly(contact) &&
              introductionIsLive(contact, now)
                ? [introduction(contact)]
                : [],
            nextPage: false,
            now,
          }
          break
        }
        const value = requireContact()
        if (value.state !== 'accepted') throw unavailable()
        const messages = await payload.find({
          collection: 'member-messages',
          where: {
            and: [{ contact: { equals: value.id } }, liveMessage(now)],
          },
          depth: 0,
          limit: 50,
          page: command.page,
          sort: '-sentAt',
          req,
        })
        const intro =
          command.page === 1 && introductionIsLive(value, now) ? [introduction(value)] : []
        reply = {
          kind: 'conversation',
          ...status,
          profile: await profile(target),
          messages: [
            ...intro,
            ...messages.docs.map((message) => ({
              key: message.key,
              text: message.text,
              own: idOf(message.sender) === actor,
              sentAt: message.sentAt,
              expiresAt: message.expiresAt ?? null,
              reactions: reactionsOf(message.reactions),
            })),
          ].sort((a, b) => Date.parse(a.sentAt) - Date.parse(b.sentAt)),
          nextPage: messages.hasNextPage,
          now,
        }
        break
      }
      case 'send': {
        const value = requireContact()
        if (value.state !== 'accepted' || blocked(value)) throw unavailable()
        const previous = (
          await payload.find({
            collection: 'member-messages',
            where: { key: { equals: command.key } },
            depth: 0,
            limit: 1,
            req,
          })
        ).docs[0]
        if (previous) {
          if (
            idOf(previous.sender) !== actor ||
            idOf(previous.recipient) !== target ||
            previous.text !== command.text
          )
            throw unavailable()
          break
        }
        const count = await payload.count({
          collection: 'member-messages',
          where: {
            and: [{ sender: { equals: actor } }, { sentAt: { greater_than: expires(now - 5000) } }],
          },
          req,
        })
        if (count.totalDocs >= 5) throw new APIError('member_message_limit', 429)
        await payload.create({
          collection: 'member-messages',
          data: {
            key: command.key,
            contact: value.id,
            sender: actor,
            recipient: target,
            text: command.text,
            sentAt: expires(now),
            expiresAt: deadline(
              messageRetentionSchema.parse(user.messageRetention ?? 'never'),
              now,
            ),
          },
          req,
        })
        await payload.update({
          collection: 'member-contacts',
          id: value.id,
          data: { state: 'accepted', hiddenFrom: [], messageActivityAt: expires(now) },
          req,
        })
        break
      }
      case 'react': {
        const value = requireContact()
        if (value.state !== 'accepted' || blocked(value)) throw unavailable()
        // Only the recipient reacts, as in the rooms, where nobody reacts to their own message.
        if (command.key === `intro-${value.id}`) {
          if (idOf(value.initiator) === actor || !introductionIsLive(value, now))
            throw unavailable()
          const current = reactionsOf(value.introductionReactions)
          if (!current.includes(command.emoji) && current.length >= MEMBER_REACTION_KINDS)
            throw new APIError('invalid_member_request', 400)
          await payload.update({
            collection: 'member-contacts',
            id: value.id,
            data: {
              introductionReactions: current.includes(command.emoji)
                ? current.filter((emoji) => emoji !== command.emoji)
                : [...current, command.emoji],
            },
            req,
          })
          break
        }
        const message = (
          await payload.find({
            collection: 'member-messages',
            where: {
              and: [
                { key: { equals: command.key } },
                { contact: { equals: value.id } },
                { recipient: { equals: actor } },
                liveMessage(now),
              ],
            },
            depth: 0,
            limit: 1,
            req,
          })
        ).docs[0]
        if (!message) throw unavailable()
        const current = reactionsOf(message.reactions)
        if (!current.includes(command.emoji) && current.length >= MEMBER_REACTION_KINDS)
          throw new APIError('invalid_member_request', 400)
        await payload.update({
          collection: 'member-messages',
          id: message.id,
          data: {
            reactions: current.includes(command.emoji)
              ? current.filter((emoji) => emoji !== command.emoji)
              : [...current, command.emoji],
          },
          req,
        })
        break
      }
      case 'read': {
        const value = requireContact()
        if (value.state === 'pending' && !blocked(value) && idOf(value.initiator) !== actor) {
          if (!introductionIsLive(value, now)) throw unavailable()
          if (!value.introductionReadAt && command.keys.includes(`intro-${value.id}`))
            await payload.update({
              collection: 'member-contacts',
              id: value.id,
              data: { introductionReadAt: expires(now) },
              req,
            })
          break
        }
        if (value.state !== 'accepted' || blocked(value)) throw unavailable()
        await clearPausedSidebar(value)
        if (command.keys.length)
          checkBulk(
            await payload.update({
              collection: 'member-messages',
              where: {
                and: [
                  { key: { in: command.keys } },
                  { contact: { equals: value.id } },
                  { recipient: { equals: actor } },
                  { readAt: { exists: false } },
                  liveMessage(now),
                ],
              },
              data: { readAt: expires(now) },
              req,
            }),
          )
        break
      }
      case 'report': {
        const value = requireContact()
        const reportKey = `${actor}:${command.key}`
        const existing = (
          await payload.find({
            collection: 'member-message-reports',
            where: { key: { equals: reportKey } },
            depth: 0,
            limit: 1,
            showHiddenFields: true,
            req,
          })
        ).docs[0]
        if (existing) {
          if (existing.sender !== target) throw unavailable()
          if (reporterTag && !existing.reporterTag)
            await payload.update({
              collection: 'member-message-reports',
              id: existing.id,
              data: { reporterTag },
              req,
            })
          await setBlocked(value, true, 'reported')
          break
        }
        const intro = introduction(value)
        let evidence: { text: string; sentAt: string; sender: number } | undefined
        if (
          command.key === intro.key &&
          !intro.own &&
          intro.text &&
          (!intro.expiresAt || Date.parse(intro.expiresAt) > now)
        )
          evidence = { text: intro.text, sentAt: intro.sentAt, sender: idOf(value.initiator) }
        else {
          const message = (
            await payload.find({
              collection: 'member-messages',
              where: {
                and: [
                  { key: { equals: command.key } },
                  { contact: { equals: value.id } },
                  { recipient: { equals: actor } },
                  liveMessage(now),
                ],
              },
              depth: 0,
              limit: 1,
              req,
            })
          ).docs[0]
          if (message)
            evidence = { text: message.text, sentAt: message.sentAt, sender: idOf(message.sender) }
        }
        if (!evidence) throw unavailable()
        await payload.create({
          collection: 'member-message-reports',
          data: {
            ...evidence,
            key: reportKey,
            reporter: actor,
            ...(reporterTag ? { reporterTag } : {}),
            reason: command.reason,
            note: command.note || null,
            expiresAt: expires(now + 30 * MEMBER_DAY_MS),
          },
          req,
        })
        await setBlocked(value, true, 'reported')
        break
      }
      case 'prune':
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

export const memberActionsEndpoint: Endpoint = {
  path: '/member-actions',
  method: 'post',
  handler: async (req) => {
    if (req.user?.role !== 'service') return Response.json({ error: 'forbidden' }, { status: 403 })
    try {
      const body = z
        .object({
          actor: z.number().int().positive().optional(),
          command: memberCommandSchema,
          reporterTag: z
            .string()
            .regex(/^m-[a-f0-9]{32}$/)
            .optional(),
        })
        .safeParse(await req.json?.())
      if (!body.success) return Response.json({ error: 'invalid_member_request' }, { status: 400 })
      if (body.data.command.action === 'prune') {
        const now = Date.now()
        checkBulk(
          await req.payload.delete({
            collection: 'member-messages',
            where: { expiresAt: { less_than_equal: expires(now) } },
            req,
          }),
        )
        checkBulk(
          await req.payload.delete({
            collection: 'member-message-reports',
            where: { expiresAt: { less_than_equal: expires(now) } },
            req,
          }),
        )
        checkBulk(
          await req.payload.delete({
            collection: 'member-introductions',
            where: { sentAt: { less_than_equal: expires(now - 2 * MEMBER_DAY_MS) } },
            req,
          }),
        )
        checkBulk(
          await req.payload.update({
            collection: 'member-contacts',
            where: {
              and: [
                { introductionExpiresAt: { less_than_equal: expires(now) } },
                { introduction: { exists: true } },
              ],
            },
            data: { introduction: null },
            req,
          }),
        )
        return Response.json({ kind: 'ok', now })
      }
      if (!body.data.actor) return Response.json({ error: 'invalid_token' }, { status: 401 })
      return Response.json(
        await perform(req, body.data.actor, body.data.command, body.data.reporterTag),
      )
    } catch (error) {
      if (error instanceof APIError)
        return Response.json({ error: error.message }, { status: error.status })
      req.payload.logger.error({ err: error }, 'Member request failed')
      return Response.json({ error: 'unavailable' }, { status: 503 })
    }
  },
}
