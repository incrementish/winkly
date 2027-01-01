import type { Access, CollectionConfig, Field } from 'payload'
import { REPORT_NOTE_LIMIT } from '../../../../shared/reportDetails.mjs'

const service: Access = ({ req }) => req.user?.role === 'service'

const member = (name: string): Field => ({
  name,
  type: 'relationship',
  relationTo: 'users',
  required: true,
  index: true,
})

const privateCollection = (slug: string, fields: Field[]): CollectionConfig => ({
  slug,
  admin: { hidden: true },
  access: { read: service, create: service, update: service, delete: service },
  fields,
})

export const MemberIntroductions = privateCollection('member-introductions', [
  member('sender'),
  { name: 'sentAt', type: 'date', required: true, index: true },
])

export const MemberFavorites = privateCollection('member-favorites', [
  { name: 'key', type: 'text', required: true, unique: true },
  member('owner'),
  member('target'),
])

export const MemberContacts = privateCollection('member-contacts', [
  { name: 'key', type: 'text', required: true, unique: true },
  member('first'),
  member('second'),
  member('initiator'),
  {
    name: 'state',
    type: 'select',
    required: true,
    options: ['pending', 'accepted', 'declined'],
  },
  { name: 'introduction', type: 'textarea', maxLength: 500 },
  { name: 'introducedAt', type: 'date', index: true },
  { name: 'introductionReadAt', type: 'date' },
  { name: 'acceptedAt', type: 'date' },
  { name: 'declinedAt', type: 'date' },
  { name: 'introductionExpiresAt', type: 'date', index: true },
  // The emoji the recipient gave the introduction, as a list of strings.
  { name: 'introductionReactions', type: 'json' },
  { name: 'hiddenFrom', type: 'json' },
  { name: 'pausedSidebar', type: 'json' },
  { name: 'messageActivityAt', type: 'date', index: true },
  { name: 'blockedBy', type: 'relationship', relationTo: 'users', hasMany: true },
  { name: 'conversationEvents', type: 'json' },
])

export const MemberMessages = privateCollection('member-messages', [
  { name: 'key', type: 'text', required: true, unique: true },
  {
    name: 'contact',
    type: 'relationship',
    relationTo: 'member-contacts',
    required: true,
    index: true,
  },
  member('sender'),
  member('recipient'),
  { name: 'text', type: 'textarea', required: true, maxLength: 2000 },
  { name: 'sentAt', type: 'date', required: true },
  { name: 'expiresAt', type: 'date', index: true },
  { name: 'readAt', type: 'date' },
  // The emoji the recipient gave the message, as a list of strings.
  { name: 'reactions', type: 'json' },
])

export const MemberMessageReports: CollectionConfig = {
  ...privateCollection('member-message-reports', [
    { name: 'banId', type: 'number', admin: { hidden: true } },
    {
      name: 'reviewStatus',
      type: 'text',
      admin: { hidden: true },
      validate: (value: string | null | undefined) =>
        value == null || ['open', 'dismissed', 'actioned'].includes(value) || 'Invalid outcome.',
    },
    {
      name: 'connections',
      type: 'ui',
      admin: { components: { Field: '/components/ReportConnections#PrivateReportConnections' } },
    },
    { name: 'key', type: 'text', required: true, unique: true },
    { name: 'reporter', type: 'number', required: true },
    { name: 'reporterTag', type: 'text', index: true, admin: { hidden: true } },
    { name: 'sender', type: 'number', required: true },
    { name: 'note', type: 'textarea', maxLength: REPORT_NOTE_LIMIT },
    { name: 'text', type: 'textarea', required: true, maxLength: 2000 },
    { name: 'sentAt', type: 'date', required: true },
    {
      name: 'reason',
      type: 'select',
      required: true,
      options: ['spam', 'harassment', 'sexual', 'illegal', 'other'],
    },
    { name: 'expiresAt', type: 'date', required: true, index: true },
  ]),
  labels: { singular: 'Private message report', plural: 'Private message reports' },
  admin: {
    group: 'Moderation records',
    useAsTitle: 'reason',
    description: 'Only message evidence explicitly submitted by a recipient. Retained for 30 days.',
  },
  hooks: {
    beforeValidate: [
      ({ data, operation }) =>
        operation === 'create' && data && data.reviewStatus === undefined
          ? { ...data, reviewStatus: 'open' }
          : data,
    ],
  },
  access: {
    read: ({ req }) =>
      req.user?.role === 'service'
        ? true
        : req.user?.role === 'super-admin'
          ? { expiresAt: { greater_than: new Date().toISOString() } }
          : false,
    create: service,
    update: service,
    delete: service,
  },
}
