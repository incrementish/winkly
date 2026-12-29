import type { CollectionConfig } from 'payload'
import { removeGalleryImages, removeReplacedGalleryImages } from './galleryImageHooks'

export const StaffProfiles: CollectionConfig = {
  slug: 'staff-profiles',
  admin: { hidden: true },
  hooks: {
    afterChange: [removeReplacedGalleryImages('gallery')],
    afterDelete: [removeGalleryImages('gallery')],
  },
  access: {
    read: ({ req }) => req.user?.role === 'service',
    create: ({ req }) => req.user?.role === 'service',
    update: ({ req }) => req.user?.role === 'service',
    delete: ({ req }) => req.user?.role === 'service',
  },
  fields: [
    { name: 'staff', type: 'relationship', relationTo: 'admins', required: true, unique: true },
    { name: 'bio', type: 'textarea', maxLength: 1000 },
    { name: 'interests', type: 'text', hasMany: true, maxLength: 40 },
    { name: 'languages', type: 'text', hasMany: true, maxLength: 40 },
    { name: 'cityRegion', type: 'text', maxLength: 80 },
    { name: 'country', type: 'text', maxLength: 100 },
    { name: 'openTo', type: 'text', hasMany: true, maxLength: 40 },
    { name: 'interestedIn', type: 'text', hasMany: true, maxLength: 40 },
    { name: 'sexualInterests', type: 'text', hasMany: true, maxLength: 40 },
    { name: 'galleryRevision', type: 'text' },
    { name: 'gallery', type: 'json' },
  ],
}
