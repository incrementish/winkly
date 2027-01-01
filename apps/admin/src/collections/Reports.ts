import type { CollectionConfig } from 'payload'
import { REPORT_NOTE_LIMIT } from '../../../../shared/reportDetails.mjs'

// What the chat-server keeps of a message that guests reported, so a super-admin can judge it after the room's
// history has expired. The chat-server (service API key) writes and prunes; only super-admins read and decide.
// The guided ban action uses the retained sender identifier without inferring an address or account.
export const Reports: CollectionConfig = {
  slug: 'reports',
  labels: { singular: 'Public message report', plural: 'Public message reports' },
  admin: {
    group: 'Moderation records',
    useAsTitle: 'messageId',
    defaultColumns: ['status', 'roomSlug', 'nickname', 'reporterCount', 'createdAt'],
    description:
      'Messages reported by guests. A message is hidden for everybody once enough different people report it. Deleted automatically after the retention period.',
  },
  hooks: {
    beforeValidate: [
      ({ data, operation, originalDoc, req }) => {
        if (!data) return data
        if (originalDoc?.visibilityAtReport === 'hidden') {
          data.visibilityAtReport = 'hidden'
          return data
        }
        if (data.visibilityAtReport) return data
        if (req.user?.role === 'service' && data.status === 'hidden')
          data.visibilityAtReport = 'hidden'
        else if (req.user?.role === 'service' && operation === 'create' && data.status === 'open')
          data.visibilityAtReport = 'visible'
        return data
      },
    ],
  },
  access: {
    read: ({ req }) => req.user?.role === 'service' || req.user?.role === 'super-admin',
    create: ({ req }) => req.user?.role === 'service',
    update: ({ req }) => req.user?.role === 'service' || req.user?.role === 'super-admin',
    delete: ({ req }) => req.user?.role === 'service' || req.user?.role === 'super-admin',
  },
  fields: [
    { name: 'banId', type: 'number', admin: { hidden: true } },
    {
      name: 'visibilityAtReport',
      type: 'text',
      admin: { hidden: true },
      access: {
        create: ({ req }) => req.user?.role === 'service',
        update: ({ req }) => req.user?.role === 'service',
      },
      validate: (value: string | null | undefined) =>
        value == null || ['visible', 'hidden'].includes(value) || 'Invalid visibility.',
    },
    {
      name: 'connections',
      type: 'ui',
      admin: { components: { Field: '/components/ReportConnections#PublicReportConnections' } },
    },
    {
      name: 'status',
      type: 'select',
      label: 'Review outcome',
      required: true,
      defaultValue: 'open',
      admin: {
        components: { Field: '/components/ReportReviewStatus#ReportReviewStatus' },
        description:
          'Choose an outcome and Save. This records the decision; it does not create a ban or hide or restore a message.',
      },
      options: [
        { label: 'Open (reported, still visible)', value: 'open' },
        { label: 'Hidden (waiting for review)', value: 'hidden' },
        { label: 'Dismissed (nothing wrong)', value: 'dismissed' },
        { label: 'Actioned (sender banned or warned)', value: 'actioned' },
      ],
    },
    {
      name: 'messageId',
      type: 'text',
      required: true,
      unique: true,
      admin: { readOnly: true },
    },
    { name: 'roomSlug', type: 'text', required: true, admin: { readOnly: true } },
    {
      name: 'text',
      type: 'textarea',
      required: true,
      admin: { readOnly: true, description: 'The message as it was written.' },
    },
    { name: 'nickname', type: 'text', required: true, admin: { readOnly: true } },
    { name: 'guestId', type: 'text', admin: { readOnly: true } },
    {
      name: 'senderHash',
      type: 'text',
      admin: {
        readOnly: true,
        description:
          "The sender's salted account or address identifier. Empty for a moderator's message.",
      },
    },
    {
      name: 'reporterCount',
      type: 'number',
      required: true,
      defaultValue: 1,
      admin: { readOnly: true, description: 'How many different addresses reported it.' },
    },
    {
      name: 'reasons',
      type: 'select',
      hasMany: true,
      options: [
        { label: 'Spam', value: 'spam' },
        { label: 'Harassment or hate', value: 'harassment' },
        { label: 'Sexual content', value: 'sexual' },
        { label: 'Illegal content', value: 'illegal' },
        { label: 'Something else', value: 'other' },
      ],
      admin: { readOnly: true },
    },
    {
      name: 'notes',
      type: 'array',
      admin: { readOnly: true, description: 'Optional explanations submitted with reports.' },
      fields: [
        {
          name: 'reason',
          type: 'select',
          required: true,
          options: ['spam', 'harassment', 'sexual', 'illegal', 'other'],
        },
        { name: 'note', type: 'textarea', required: true, maxLength: REPORT_NOTE_LIMIT },
      ],
    },
  ],
}
