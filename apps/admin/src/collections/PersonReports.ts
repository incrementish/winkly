import type { CollectionConfig } from 'payload'
import {
  REPORT_NOTE_LIMIT,
  REPORT_MESSAGE_LIMIT,
  reportMessageReferenceSchema,
} from '../../../../shared/reportDetails.mjs'

export const PersonReports: CollectionConfig = {
  slug: 'person-reports',
  admin: {
    group: 'Moderation',
    useAsTitle: 'nickname',
    defaultColumns: ['status', 'nickname', 'reason', 'createdAt'],
    description:
      'Reports about people, optionally referencing selected message evidence. Retained until withdrawn.',
  },
  access: {
    read: ({ req }) => req.user?.role === 'service' || req.user?.role === 'super-admin',
    create: ({ req }) => req.user?.role === 'service',
    update: ({ req }) => req.user?.role === 'service' || req.user?.role === 'super-admin',
    delete: ({ req }) => req.user?.role === 'service',
  },
  fields: [
    {
      name: 'connections',
      type: 'ui',
      admin: { components: { Field: '/components/ReportConnections#PersonReportConnections' } },
    },
    { name: 'key', type: 'text', required: true, unique: true, admin: { readOnly: true } },
    { name: 'reporter', type: 'text', required: true, index: true, admin: { readOnly: true } },
    { name: 'target', type: 'text', required: true, admin: { readOnly: true } },
    { name: 'targetMember', type: 'number', admin: { readOnly: true } },
    { name: 'nickname', type: 'text', required: true, admin: { readOnly: true } },
    {
      name: 'reason',
      type: 'select',
      required: true,
      options: ['spam', 'harassment', 'sexual', 'illegal', 'other'],
      admin: { readOnly: true },
    },
    { name: 'note', type: 'textarea', maxLength: REPORT_NOTE_LIMIT, admin: { readOnly: true } },
    {
      name: 'messages',
      type: 'json',
      admin: {
        readOnly: true,
        description: 'Message references only; evidence uses its existing retention window.',
      },
      validate: (value) =>
        value == null ||
        (Array.isArray(value) &&
          value.length <= REPORT_MESSAGE_LIMIT &&
          value.every((item) => reportMessageReferenceSchema.safeParse(item).success)) ||
        'Invalid reported messages.',
    },
    {
      name: 'status',
      type: 'select',
      required: true,
      defaultValue: 'open',
      options: ['open', 'dismissed', 'actioned'],
    },
    { name: 'expiresAt', type: 'date', index: true, admin: { readOnly: true, hidden: true } },
  ],
}
