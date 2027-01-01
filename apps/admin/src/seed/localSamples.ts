import 'dotenv/config'
import { randomBytes, randomUUID } from 'node:crypto'
import { readFile } from 'node:fs/promises'
import { getPayload, type Payload } from 'payload'
import sharp from 'sharp'
import {
  localSamplePhotoKey,
  writeLocalSamplePhoto,
} from '../../../../shared/localSamplePhotos.mjs'
import { assertConfiguredLocalSeedTarget } from './localSafety'

const prefix = 'local-sample'
const names = [
  'Alex',
  'Bailey',
  'Casey',
  'Drew',
  'Ellis',
  'Finley',
  'Harper',
  'Jordan',
  'Morgan',
  'Riley',
]
const reasons = ['spam', 'harassment', 'sexual', 'illegal', 'other'] as const
const statuses = ['open', 'hidden', 'dismissed', 'actioned'] as const

async function sampleImages() {
  return Promise.all(
    [1, 2, 3, 4, 5].map(async (number) => {
      const source = await readFile(
        new URL(`../../../web/local-images/${number}.webp`, import.meta.url),
      )
      const image = sharp(source, { limitInputPixels: 250000, failOn: 'error' })
      const metadata = await image.metadata()
      if (
        metadata.format !== 'webp' ||
        !metadata.width ||
        !metadata.height ||
        metadata.width > 500 ||
        metadata.height > 500 ||
        (metadata.pages ?? 1) !== 1
      )
        throw new Error(`Invalid local gallery image ${number}.webp`)
      return `data:image/webp;base64,${(await image.webp().toBuffer()).toString('base64')}`
    }),
  )
}

async function ensureSamplePhoto(
  payload: Payload,
  owner: { id: number; picture?: string | null },
  kind: 'member' | 'staff',
  expectedPicture: string | null,
  image: string,
  index: number,
) {
  const key = localSamplePhotoKey(index)
  if (owner.picture !== expectedPicture && owner.picture !== `photo:${key}`) return
  const ownerField = kind === 'member' ? 'owner' : 'staffOwner'
  const existing = await payload.find({
    collection: 'profile-photos',
    where: { [ownerField]: { equals: owner.id } },
    depth: 0,
    limit: 2,
  })
  if (existing.docs.some((photo) => photo.key !== key)) return
  const bytes = await sharp(Buffer.from(image.slice('data:image/webp;base64,'.length), 'base64'))
    .resize(300, 300, { fit: 'cover' })
    .webp({ quality: 85 })
    .toBuffer()
  const storedBytes = await writeLocalSamplePhoto(key, bytes)
  if (!existing.docs.length) {
    await payload.create({
      collection: 'profile-photos',
      data: { key, bytes: storedBytes, [ownerField]: owner.id },
    })
  }
  if (owner.picture !== `photo:${key}`) {
    await payload.update({
      collection: kind === 'member' ? 'users' : 'admins',
      id: owner.id,
      data: { picture: `photo:${key}` },
    })
  }
}

async function seed(payload: Payload, images: string[]) {
  const now = new Date()
  const members: number[] = []
  for (const [index, name] of names.entries()) {
    const identity = `${prefix}:member:${index + 1}`
    let member = (
      await payload.find({
        collection: 'users',
        where: { identity: { equals: identity } },
        depth: 0,
        limit: 1,
      })
    ).docs[0]
    if (!member) {
      member = await payload.create({
        collection: 'users',
        data: {
          identity,
          provider: 'local-sample',
          providerUserId: String(index + 1),
          nickname: `LocalSample${index + 1}`,
          nicknameKey: `localsample${index + 1}`,
          displayName: `${name} (sample)`,
          email: `member${index + 1}@example.test`,
          avatar: ['male', 'female', 'other'][index % 3] as 'male' | 'female' | 'other',
          picture: index % 4 === 0 ? null : `lorelei:sample${String(index + 1).padStart(4, '0')}`,
          ...(index % 2 === 0 && {
            bio: 'Local sample profile for testing the CMS.',
            interests: ['Music', 'Travel'],
            languages: ['English'],
            cityRegion: 'Copenhagen',
          }),
        },
      })
    } else if (member.provider !== prefix || member.providerUserId !== String(index + 1)) {
      throw new Error(`The sample identity ${identity} is already in use.`)
    }
    members.push(member.id)
    if (index % 2 === 0 && index < 8) {
      const expectedPicture =
        index % 4 === 0 ? null : `lorelei:sample${String(index + 1).padStart(4, '0')}`
      await ensureSamplePhoto(
        payload,
        member,
        'member',
        expectedPicture,
        images[index % 5],
        index + 1,
      )
    }
    if (index % 3 !== 2) {
      const existing = await payload.find({
        collection: 'profile-galleries',
        where: { owner: { equals: member.id } },
        depth: 0,
        limit: 1,
      })
      if (!existing.docs.length) {
        await payload.create({
          collection: 'profile-galleries',
          data: {
            owner: member.id,
            revision: randomUUID(),
            images: images.slice(0, (index % 5) + 1),
          },
        })
      }
    }
  }

  for (let index = 1; index <= 3; index++) {
    const email = `staff${index}@example.test`
    let staff = (
      await payload.find({
        collection: 'admins',
        where: { email: { equals: email } },
        depth: 0,
        limit: 1,
      })
    ).docs[0]
    if (!staff) {
      staff = await payload.create({
        collection: 'admins',
        data: {
          email,
          password: randomBytes(32).toString('hex'),
          role: 'moderator',
          displayName: `Sample Staff ${index}`,
          avatar: 'other',
          picture: `lorelei:staff000${index}`,
        },
      })
    } else if (staff.role !== 'moderator' || staff.displayName !== `Sample Staff ${index}`) {
      throw new Error(`The sample staff address ${email} is already in use.`)
    }
    if (index === 1) {
      await ensureSamplePhoto(payload, staff, 'staff', 'lorelei:staff0001', images[4], 11)
    }
    if (index < 3) {
      const existing = await payload.find({
        collection: 'staff-profiles',
        where: { staff: { equals: staff.id } },
        depth: 0,
        limit: 1,
      })
      if (!existing.docs.length) {
        await payload.create({
          collection: 'staff-profiles',
          data: {
            staff: staff.id,
            bio: 'Local sample staff profile.',
            gallery: images.slice(0, index + 1),
            galleryRevision: randomUUID(),
          },
        })
      }
    }
  }

  for (const [index, name] of names.entries()) {
    const guest = `${prefix}-guest-${index + 1}`
    const messageId = `${prefix}-message-${index + 1}`
    const existing = await payload.find({
      collection: 'reports',
      where: { messageId: { equals: messageId } },
      depth: 0,
      limit: 1,
    })
    if (!existing.docs.length) {
      await payload.create({
        collection: 'reports',
        data: {
          messageId,
          roomSlug: 'general',
          text: `[Local sample] Reported public message ${index + 1}.`,
          nickname: `${name} Guest (sample)`,
          guestId: guest,
          senderHash: `${prefix}-hash-${index + 1}`,
          reporterCount: 1 + (index % 4),
          reasons: [reasons[index % reasons.length]],
          status: statuses[index % statuses.length],
        },
      })
    }
    if (index < 4) {
      const key = `${prefix}-person-${index + 1}`
      const person = await payload.find({
        collection: 'person-reports',
        where: { key: { equals: key } },
        depth: 0,
        limit: 1,
      })
      if (!person.docs.length) {
        await payload.create({
          collection: 'person-reports',
          data: {
            key,
            reporter: `${prefix}-reporter-${index + 1}`,
            target: guest,
            nickname: `${name} Guest (sample)`,
            reason: reasons[index % reasons.length],
            note: 'Local sample case for testing review.',
            status: index === 1 ? 'dismissed' : 'open',
            messages: [{ kind: 'room', roomSlug: 'general', key: messageId }],
          },
        })
      }
    }
  }

  for (let index = 0; index < 3; index++) {
    const message = `${prefix}-private-${index + 1}`
    const key = `${members[index]}:${message}`
    const reporterTag = `m-${String(index + 1).padStart(32, '0')}`
    const found = await payload.find({
      collection: 'member-message-reports',
      where: { key: { equals: key } },
      depth: 0,
      limit: 1,
    })
    if (!found.docs.length) {
      await payload.create({
        collection: 'member-message-reports',
        data: {
          key,
          reporter: members[index],
          sender: members[index + 1],
          reporterTag,
          text: `[Local sample] Submitted private-message evidence ${index + 1}.`,
          sentAt: now.toISOString(),
          expiresAt: new Date(now.getTime() + 30 * 24 * 60 * 60 * 1000).toISOString(),
          reason: reasons[index],
        },
      })
    }
    const personKey = `${prefix}-member-person-${index + 1}`
    const person = await payload.find({
      collection: 'person-reports',
      where: { key: { equals: personKey } },
      depth: 0,
      limit: 1,
    })
    if (!person.docs.length) {
      await payload.create({
        collection: 'person-reports',
        data: {
          key: personKey,
          reporter: reporterTag,
          target: `m-${String(index + 11).padStart(32, '0')}`,
          targetMember: members[index + 1],
          nickname: `${names[index + 1]} (sample)`,
          reason: reasons[index],
          status: 'open',
          note: 'Local sample report with submitted private-message evidence.',
          messages: [{ kind: 'private', key: message }],
        },
      })
    }
  }

  for (let index = 1; index <= 2; index++) {
    const identifierHash = `${prefix}-banned-${index}`
    const found = await payload.find({
      collection: 'bans',
      where: { identifierHash: { equals: identifierHash } },
      depth: 0,
      limit: 1,
    })
    if (!found.docs.length) {
      await payload.create({
        collection: 'bans',
        data: {
          identifierHash,
          reason: 'Local sample ban',
          ...(index === 1 && { expiresAt: new Date(now.getTime() + 86400000).toISOString() }),
        },
      })
    }
  }
}

async function main() {
  assertConfiguredLocalSeedTarget()
  const images = await sampleImages()
  const { default: config } = await import('../payload.config')
  const payload = await getPayload({ config })
  try {
    await seed(payload, images)
    payload.logger.info('Local CMS samples are ready; existing records were left unchanged.')
  } finally {
    await payload.destroy()
  }
}

main()
  .then(() => process.exit(0))
  .catch((error) => {
    console.error(error)
    process.exit(1)
  })
