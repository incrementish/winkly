import { APIError, type CollectionConfig } from 'payload'
import { env } from '../env'

export const Bans: CollectionConfig = {
  slug: 'bans',
  admin: {
    group: 'Moderation records',
    defaultColumns: ['identifierHash', 'memberId', 'reason', 'expiresAt'],
    description:
      'Block an account or address. Address bans also affect people sharing that address.',
  },
  access: {
    // Only chat-server (service API key) or a super-admin may read the ban list; never public.
    read: ({ req }) => req.user?.role === 'service' || req.user?.role === 'super-admin',
    create: ({ req }) => req.user?.role === 'super-admin',
    update: ({ req }) => req.user?.role === 'super-admin',
    delete: ({ req }) => req.user?.role === 'super-admin',
  },
  hooks: {
    beforeValidate: [
      ({ data, originalDoc }) => {
        const hash =
          data?.identifierHash === undefined ? originalDoc?.identifierHash : data.identifierHash
        const memberId = data?.memberId === undefined ? originalDoc?.memberId : data.memberId
        if ((typeof hash === 'string' && hash.trim().length > 0) === (memberId != null))
          throw new APIError('A ban must have exactly one target.', 400)
        if (memberId != null && env.MEMBER_BANS_ENABLED !== 'true')
          throw new APIError('Member bans are not enabled for this deployment.', 503)
        return data
      },
    ],
  },
  fields: [
    {
      name: 'identifierHash',
      type: 'text',
      unique: true,
      admin: { description: 'The salted identifier from a public message report.' },
      validate: (value: string | null | undefined) =>
        value == null || value.trim().length > 0 || 'Enter a non-empty identifier.',
    },
    {
      name: 'memberId',
      type: 'number',
      unique: true,
      min: 1,
      admin: {
        readOnly: true,
        description: 'Member account ID. Requires member bans to be enabled after deployment.',
      },
      validate: (value: number | null | undefined) =>
        value == null || (Number.isSafeInteger(value) && value > 0) || 'Enter a valid member ID.',
    },
    {
      name: 'reason',
      type: 'text',
    },
    {
      name: 'expiresAt',
      type: 'date',
      admin: {
        description: 'Leave empty for a permanent ban.',
      },
    },
  ],
}
