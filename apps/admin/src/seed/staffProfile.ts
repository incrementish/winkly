import 'dotenv/config'
import { randomUUID } from 'node:crypto'
import { readFile } from 'node:fs/promises'
import sharp from 'sharp'
import { createLocalReq, getPayload } from 'payload'
import { z } from 'zod'

import { memberCommandSchema } from '../../../../shared/memberProtocol.mjs'
import config from '../payload.config'
import { lockStaffProfile } from '../staffProfileActions'

async function main() {
  const email = z.email().parse(process.env.SEED_ADMIN_EMAIL?.trim())
  const images = await Promise.all(
    [1, 2, 3, 4, 5].map(async (number) => {
      const bytes = await readFile(
        new URL(`../../../web/prototype/local-images/${number}.webp`, import.meta.url),
      )
      const image = sharp(bytes, { limitInputPixels: 250000, failOn: 'error' })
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
  memberCommandSchema.parse({ action: 'save-gallery', revision: null, images })
  const details = {
    bio: 'Curious about people, good conversations, music and exploring new places.',
    interests: [
      'Music',
      'Coffee',
      'Travel',
      'Cooking',
      'Photography',
      'Film',
      'Nature',
      'Gaming',
      'Art',
      'Books',
    ],
    languages: ['Danish', 'English', 'German'],
    cityRegion: 'Copenhagen',
    country: 'Denmark',
    openTo: ['Chat', 'Friendship', 'Dating', 'Relationship'],
    interestedIn: ['Men', 'Women', 'Non-binary people', 'Trans people'],
    sexualInterests: ['Flirting', 'Kissing', 'Cuddling', 'Sensual touch', 'Roleplay'],
  }
  memberCommandSchema.parse({ action: 'save-profile', ...details })
  const payload = await getPayload({ config })
  const admins = await payload.find({
    collection: 'admins',
    where: { email: { equals: email } },
    depth: 0,
    limit: 2,
  })
  const staff = admins.docs[0]
  if (admins.docs.length !== 1 || !staff || !['moderator', 'super-admin'].includes(staff.role))
    throw new Error('Configured seed admin was not found or is not staff')
  const transaction = await payload.db.beginTransaction()
  if (transaction === null) throw new Error('Staff profile seed requires a transaction')
  const req = await createLocalReq({}, payload)
  req.transactionID = transaction
  try {
    await lockStaffProfile(req, staff.id)
    const existing = (
      await payload.find({
        collection: 'staff-profiles',
        where: { staff: { equals: staff.id } },
        depth: 0,
        limit: 1,
        req,
      })
    ).docs[0]
    const data = { staff: staff.id, ...details, gallery: images, galleryRevision: randomUUID() }
    if (existing) await payload.update({ collection: 'staff-profiles', id: existing.id, data, req })
    else await payload.create({ collection: 'staff-profiles', data, req })
    await payload.db.commitTransaction(transaction)
  } catch (error) {
    await payload.db.rollbackTransaction(transaction)
    throw error
  }
  payload.logger.info('Seed admin profile populated with five gallery images.')
  process.exit(0)
}

main().catch((error) => {
  console.error(error)
  process.exit(1)
})
