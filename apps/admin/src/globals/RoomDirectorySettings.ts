import type { GlobalConfig } from 'payload'
import { z } from 'zod'
import { ROOM_CATEGORIES } from '../../../../shared/roomCategories.mjs'

export const categoryOrderSchema = z
  .array(z.enum(ROOM_CATEGORIES))
  .length(ROOM_CATEGORIES.length)
  .refine((categories) => new Set(categories).size === ROOM_CATEGORIES.length)

export const RoomDirectorySettings: GlobalConfig = {
  slug: 'room-directory-settings',
  admin: { hidden: true },
  access: {
    read: () => true,
    update: ({ req }) => req.user?.role === 'super-admin',
  },
  fields: [
    {
      name: 'categoryOrder',
      type: 'json',
      required: true,
      defaultValue: [...ROOM_CATEGORIES],
      validate: (value) =>
        categoryOrderSchema.safeParse(value).success || 'Include each room category exactly once.',
    },
  ],
}
