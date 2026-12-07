import type { CollectionConfig } from 'payload'
import { REPORT_NOTE_LIMIT } from '../../../../shared/reportDetails.mjs'

export const PersonReports: CollectionConfig = {
  slug: 'person-reports',
  admin: {
    useAsTitle: 'nickname',
    defaultColumns: ['status', 'nickname', 'reason', 'createdAt'],
    description: 'Reports about people without message evidence. Retained for 30 days.',
  },
  access: {
    read: ({ req }) =>
      req.user?.role === 'service'
        ? true
        : req.user?.role === 'super-admin'
          ? { expiresAt: { greater_than: new Date().toISOString() } }
          : false,
    create: ({ req }) => req.user?.role === 'service',
    update: ({ req }) => req.user?.role === 'service' || req.user?.role === 'super-admin',
    delete: ({ req }) => req.user?.role === 'service',
  },
  fields: [
    { name: 'key', type: 'text', required: true, unique: true, admin: { readOnly: true } },
    { name: 'reporter', type: 'text', required: true, admin: { readOnly: true } },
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
      name: 'status',
      type: 'select',
      required: true,
      defaultValue: 'open',
      options: ['open', 'dismissed', 'actioned'],
    },
    { name: 'expiresAt', type: 'date', required: true, index: true, admin: { readOnly: true } },
  ],
}
