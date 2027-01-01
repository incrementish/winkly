import { APIError, type CollectionConfig } from 'payload'
import { PROFILE_PHOTO_KEY_PATTERN } from '../../../../shared/profilePhotos.mjs'
import {
  deleteProfilePhotoObject,
  profilePhotoStorage,
} from '../../../../shared/profilePhotoStorage.mjs'
import {
  deleteLocalSamplePhoto,
  isLocalSamplePhoto,
} from '../../../../shared/localSamplePhotos.mjs'
import { env } from '../env'

export const ProfilePhotos: CollectionConfig = {
  slug: 'profile-photos',
  admin: {
    group: 'Members & media',
    useAsTitle: 'key',
    defaultColumns: ['key', 'owner', 'staffOwner', 'bytes', 'createdAt'],
    description:
      'Uploaded 300x300 profile photos, including pending profile changes. Deleting a photo also removes its stored file.',
  },
  access: {
    read: ({ req }) => req.user?.role === 'service' || req.user?.role === 'super-admin',
    create: ({ req }) => req.user?.role === 'service',
    update: () => false,
    delete: ({ req }) => req.user?.role === 'service' || req.user?.role === 'super-admin',
  },
  hooks: {
    beforeValidate: [
      ({ data, originalDoc }) => {
        const owner = data?.owner === undefined ? originalDoc?.owner : data.owner
        const staffOwner =
          data?.staffOwner === undefined ? originalDoc?.staffOwner : data.staffOwner
        if ((owner == null) === (staffOwner == null))
          throw new APIError('A profile photo must have exactly one owner.', 400)
        return data
      },
    ],
    beforeDelete: [
      async ({ id, req }) => {
        const photo = await req.payload.findByID({
          collection: 'profile-photos',
          id,
          req,
          depth: 0,
        })
        const collection = photo.staffOwner ? 'admins' : 'users'
        const relation = photo.staffOwner ?? photo.owner
        if (!relation) throw new Error('Profile photo has no owner.')
        const ownerId = typeof relation === 'number' ? relation : relation.id
        if (isLocalSamplePhoto(photo.key, process.env.NODE_ENV)) {
          await deleteLocalSamplePhoto(photo.key)
        } else {
          const storage = profilePhotoStorage(env)
          if (!storage)
            throw new Error('Profile-photo storage is not configured; the photo was not deleted.')
          await deleteProfilePhotoObject(storage, photo.key)
        }
        const owner = await req.payload.findByID({
          collection,
          id: ownerId,
          req,
          depth: 0,
        })
        if (owner.picture === `photo:${photo.key}`)
          await req.payload.update({
            collection,
            id: ownerId,
            data: { picture: null },
            context: { skipProfilePhotoCleanup: true },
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
      index: true,
      admin: { readOnly: true },
    },
    {
      name: 'staffOwner',
      type: 'relationship',
      relationTo: 'admins',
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
