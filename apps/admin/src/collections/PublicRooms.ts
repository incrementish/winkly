import type { CollectionConfig } from 'payload'
import { ROOM_CATEGORIES, type RoomCategory } from '../../../../shared/roomCategories.mjs'

const categoryLabels: Record<RoomCategory, string> = {
  casual: 'Casual',
  dating: 'Dating',
  naughty: 'Naughty',
  men: 'Men',
  women: 'Women',
  trans: 'Trans & non-binary',
}

// The chat-server rejects a rooms response it cannot read, so these must be whole numbers of 1 or more.
const wholeNumberFrom1 = (value: unknown) =>
  value == null ||
  (typeof value === 'number' && Number.isInteger(value) && value >= 1) ||
  'Use a whole number of 1 or more, or leave the field empty.'

// Curated by super-admins; read via API key by chat-server, never exposed to the public directly.
export const PublicRooms: CollectionConfig = {
  slug: 'public-rooms',
  admin: {
    group: 'Rooms',
    useAsTitle: 'name',
    description: 'Manage public chat rooms, their categories, ordering, and chat settings.',
  },
  access: {
    // Public endpoint: the web lobby lists rooms without authenticating.
    read: () => true,
    create: ({ req }) => req.user?.role === 'super-admin',
    update: ({ req }) => req.user?.role === 'super-admin',
    delete: ({ req }) => req.user?.role === 'super-admin',
  },
  fields: [
    {
      name: 'name',
      type: 'text',
      required: true,
      // Written in each language of the web client; a language left empty shows the English one.
      localized: true,
    },
    {
      name: 'slug',
      type: 'text',
      required: true,
      unique: true,
    },
    {
      name: 'category',
      type: 'select',
      required: true,
      defaultValue: 'casual',
      options: ROOM_CATEGORIES.map((value) => ({ value, label: categoryLabels[value] })),
    },
    {
      name: 'isRegion',
      type: 'checkbox',
      defaultValue: false,
      admin: {
        description: 'Show this room in the location group below the divider.',
      },
    },
    {
      name: 'displayOrder',
      type: 'number',
      min: 1,
      validate: wholeNumberFrom1,
      admin: {
        description:
          'Lower numbers appear first within the regular or location group. Rooms without an order follow alphabetically.',
      },
    },
    {
      name: 'maxMembers',
      type: 'number',
      min: 1,
      validate: wholeNumberFrom1,
      admin: {
        description: 'Leave empty for no limit.',
      },
    },
    {
      name: 'slowModeSeconds',
      type: 'number',
      min: 1,
      defaultValue: 10,
      validate: wholeNumberFrom1,
      admin: {
        description:
          "Seconds a guest must wait between messages. Leave empty to use the chat server's default (10 seconds unless it is configured otherwise).",
      },
    },
    {
      name: 'description',
      type: 'textarea',
      localized: true,
    },
  ],
}
