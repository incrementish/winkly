import type { CollectionConfig } from 'payload'
import { PROFILE_PHOTO_KEY_PATTERN } from '../../../../shared/profilePhotos.mjs'
import {
  deleteProfilePhotoObject,
  profilePhotoStorage,
} from '../../../../shared/profilePhotoStorage.mjs'
import { env } from '../env'

export const ProfilePhotos: CollectionConfig = {
  slug: 'profile-photos',
  admin: {
    useAsTitle: 'key',
    defaultColumns: ['key', 'owner', 'bytes', 'createdAt'],
    description:
      'Uploaded 300x300 profile photos, including pending profile changes. Deleting a photo also removes its R2 object.',
  },
  access: {
    read: ({ req }) => req.user?.role === 'service' || req.user?.role === 'super-admin',
    create: ({ req }) => req.user?.role === 'service',
    update: () => false,
    delete: ({ req }) => req.user?.role === 'service' || req.user?.role === 'super-admin',
  },
  hooks: {
    beforeDelete: [
      async ({ id, req }) => {
        const photo = await req.payload.findByID({
          collection: 'profile-photos',
          id,
          req,
          depth: 0,
        })
        const storage = profilePhotoStorage(env)
        if (!storage)
          throw new Error('Profile-photo storage is not configured; the photo was not deleted.')
        await deleteProfilePhotoObject(storage, photo.key)
        const ownerId = typeof photo.owner === 'number' ? photo.owner : photo.owner.id
        const owner = await req.payload.findByID({
          collection: 'users',
          id: ownerId,
          req,
          depth: 0,
        })
        if (owner.picture === `photo:${photo.key}`)
          await req.payload.update({
            collection: 'users',
            id: ownerId,
            data: { picture: null },
            req,
          })
      },
    ],
  },
  fields: [
    {
      name: 'key',
      type: 'text',
      required: true,
      unique: true,
      validate: (value: unknown) =>
        (typeof value === 'string' && PROFILE_PHOTO_KEY_PATTERN.test(value)) ||
        'Invalid profile-photo key.',
      admin: {
        readOnly: true,
        components: {
          Cell: '/components/ProfilePhotoPreview#ProfilePhotoCell',
        },
      },
    },
    {
      name: 'preview',
      type: 'ui',
      admin: { components: { Field: '/components/ProfilePhotoPreview#ProfilePhotoField' } },
    },
    {
      name: 'owner',
      type: 'relationship',
      relationTo: 'users',
      required: true,
      index: true,
      admin: { readOnly: true },
    },
    {
      name: 'bytes',
      type: 'number',
      required: true,
      min: 1,
      max: 1_000_000,
      admin: { readOnly: true },
    },
  ],
}
