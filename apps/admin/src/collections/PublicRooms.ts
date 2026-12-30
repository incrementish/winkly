import { APIError, type CollectionConfig } from 'payload'
import { ROOM_CATEGORIES, ROOM_CATEGORY_LABELS } from '../../../../shared/roomCategories.mjs'
import { lockRoomDirectory } from '../roomDirectoryLock'

function roomEditSnapshot(room: {
  updatedAt?: string | null
  name?: string | null
  slug?: string | null
  category?: string | null
  isRegion?: boolean | null
  displayOrder?: number | null
  maxMembers?: number | null
  slowModeSeconds?: number | null
  description?: string | null
}) {
  return JSON.stringify([
    room.updatedAt ?? null,
    room.name ?? null,
    room.slug ?? null,
    room.category ?? null,
    Boolean(room.isRegion),
    room.displayOrder ?? null,
    room.maxMembers ?? null,
    room.slowModeSeconds ?? null,
    room.description ?? null,
  ])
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
    components: { beforeListTable: ['/components/RoomDirectory#RoomDirectory'] },
  },
  access: {
    // Public endpoint: the web lobby lists rooms without authenticating.
    read: () => true,
    create: ({ req }) => req.user?.role === 'super-admin',
    update: ({ req }) => req.user?.role === 'super-admin',
    delete: ({ req }) => req.user?.role === 'super-admin',
  },
  hooks: {
    afterRead: [({ doc }) => ({ ...doc, editSnapshot: roomEditSnapshot(doc) })],
    beforeOperation: [
      async ({ operation, req }) => {
        if (operation === 'update') await lockRoomDirectory(req)
      },
    ],
    beforeValidate: [
      ({ data, operation, originalDoc }) => {
        if (
          operation === 'update' &&
          data?.editSnapshot != null &&
          originalDoc &&
          data.editSnapshot !== roomEditSnapshot(originalDoc)
        )
          throw new APIError(
            'This room changed while you were editing it. Copy your changes, then reload before saving.',
            409,
          )
        return data
      },
    ],
  },
  fields: [
    {
      name: 'editSnapshot',
      type: 'text',
      virtual: true,
      admin: { hidden: true },
    },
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
      options: ROOM_CATEGORIES.map((value) => ({ value, label: ROOM_CATEGORY_LABELS[value] })),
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
