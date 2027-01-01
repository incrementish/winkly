import { postgresAdapter } from '@payloadcms/db-postgres'
import { lexicalEditor } from '@payloadcms/richtext-lexical'
import path from 'path'
import { buildConfig } from 'payload'
import { fileURLToPath } from 'url'

import { Admins } from './collections/Admins'
import { StaffProviderLinks } from './collections/StaffProviderLinks'
import { MemberProviderLinks } from './collections/MemberProviderLinks'
import { PublicRooms } from './collections/PublicRooms'
import { Bans } from './collections/Bans'
import { Reports } from './collections/Reports'
import { PersonReports } from './collections/PersonReports'
import { Users } from './collections/Users'
import { ProfilePhotos } from './collections/ProfilePhotos'
import { ProfileGalleries } from './collections/ProfileGalleries'
import { StaffProfiles } from './collections/StaffProfiles'
import {
  MemberIntroductions,
  MemberContacts,
  MemberMessages,
  MemberMessageReports,
  MemberFavorites,
} from './collections/MemberFeatures'
import { Legal } from './globals/Legal'
import { RoomDirectorySettings } from './globals/RoomDirectorySettings'
import { env } from './env'
import { migrations } from './migrations'
import { memberActionsEndpoint } from './memberActions'
import { staffProfileActionsEndpoint } from './staffProfileActions'
import { reportNotesEndpoint } from './reportNotes'
import { roomDirectoryEndpoint } from './roomDirectoryActions'
import { guidedBanEndpoint } from './guidedBan'
import { moderationReviewEndpoint } from './moderationReview'
import { personModerationActionEndpoint } from './personModerationAction'
import { galleryImageEndpoint, galleryModerationEndpoint } from './galleryModeration'

const filename = fileURLToPath(import.meta.url)
const dirname = path.dirname(filename)

export default buildConfig({
  admin: {
    user: Admins.slug,
    dateFormat: 'MMMM do yyyy, HH:mm',
    dashboard: {
      widgets: [
        {
          slug: 'management-cards',
          label: 'Management cards',
          Component: '/components/DashboardCards#DashboardCards',
          minWidth: 'full',
        },
      ],
      defaultLayout: [{ widgetSlug: 'management-cards', width: 'full' }],
    },
    components: {
      beforeNavLinks: ['/components/ModerationInboxLink#ModerationInboxLink'],
      views: {
        moderationInbox: {
          Component: '/components/ModerationInbox#ModerationInbox',
          path: '/moderation-inbox',
        },
        guidedBan: {
          Component: '/components/GuidedBanPage#GuidedBanPage',
          path: '/guided-ban',
        },
        moderationCase: {
          Component: '/components/ModerationCase#ModerationCase',
          path: '/moderation-case',
        },
      },
    },
    importMap: {
      baseDir: path.resolve(dirname),
    },
  },
  collections: [
    PublicRooms,
    Bans,
    Reports,
    PersonReports,
    MemberMessageReports,
    Users,
    ProfilePhotos,
    Admins,
    StaffProviderLinks,
    MemberProviderLinks,
    ProfileGalleries,
    StaffProfiles,
    MemberIntroductions,
    MemberContacts,
    MemberMessages,
    MemberFavorites,
  ],
  globals: [Legal, RoomDirectorySettings],
  endpoints: [
    memberActionsEndpoint,
    staffProfileActionsEndpoint,
    reportNotesEndpoint,
    roomDirectoryEndpoint,
    guidedBanEndpoint,
    moderationReviewEndpoint,
    personModerationActionEndpoint,
    galleryModerationEndpoint,
    galleryImageEndpoint,
  ],
  // The languages of the web client; only fields marked `localized` differ between them.
  localization: {
    locales: [
      { label: 'English', code: 'en' },
      { label: 'Dansk', code: 'da' },
      { label: 'Deutsch', code: 'de' },
    ],
    defaultLocale: 'en',
    fallback: true,
  },
  editor: lexicalEditor(),
  secret: env.PAYLOAD_SECRET,
  typescript: {
    outputFile: path.resolve(dirname, 'payload-types.ts'),
  },
  db: postgresAdapter({
    pool: {
      connectionString: env.DATABASE_URL,
      idleTimeoutMillis: 60_000,
      keepAlive: true,
      keepAliveInitialDelayMillis: 10_000,
    },
    migrationDir: path.resolve(dirname, 'migrations'),
    // In production the schema only changes through migrations, which run when the app starts.
    prodMigrations: migrations,
  }),
  plugins: [],
})
