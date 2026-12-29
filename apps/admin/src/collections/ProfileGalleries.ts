import type { CollectionConfig } from 'payload'
import { removeGalleryImages, removeReplacedGalleryImages } from './galleryImageHooks'

export const ProfileGalleries: CollectionConfig = {
  slug: 'profile-galleries',
  admin: { hidden: true },
  hooks: {
    afterChange: [removeReplacedGalleryImages('images')],
    afterDelete: [removeGalleryImages('images')],
  },
  access: {
    read: ({ req }) => req.user?.role === 'service',
    create: ({ req }) => req.user?.role === 'service',
    update: ({ req }) => req.user?.role === 'service',
    delete: ({ req }) => req.user?.role === 'service',
  },
  fields: [
    { name: 'owner', type: 'relationship', relationTo: 'users', required: true, unique: true },
    { name: 'revision', type: 'text', required: true },
    { name: 'images', type: 'json', required: true },
  ],
}
