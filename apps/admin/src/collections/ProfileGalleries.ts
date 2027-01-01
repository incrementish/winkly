import type { CollectionConfig } from 'payload'
import { removeGalleryImages, removeReplacedGalleryImages } from './galleryImageHooks'

export const ProfileGalleries: CollectionConfig = {
  slug: 'profile-galleries',
  admin: {
    group: 'Members & media',
    useAsTitle: 'revision',
    defaultColumns: ['revision', 'owner', 'updatedAt'],
    description:
      'Member galleries. Super-admins can preview and remove individual gallery images; storage cleanup is logged if R2 is unavailable.',
  },
  hooks: {
    afterChange: [removeReplacedGalleryImages('images')],
    afterDelete: [removeGalleryImages('images')],
  },
  access: {
    read: ({ req }) => req.user?.role === 'service' || req.user?.role === 'super-admin',
    create: ({ req }) => req.user?.role === 'service',
    update: ({ req }) => req.user?.role === 'service' || req.user?.role === 'super-admin',
    delete: ({ req }) => req.user?.role === 'service' || req.user?.role === 'super-admin',
  },
  fields: [
    {
      name: 'owner',
      type: 'relationship',
      relationTo: 'users',
      required: true,
      unique: true,
      admin: { readOnly: true },
    },
    { name: 'revision', type: 'text', required: true },
    {
      name: 'images',
      type: 'json',
      required: true,
      admin: {
        components: {
          Field: '/components/GalleryModeration#MemberGalleryField',
        },
      },
    },
  ],
}
