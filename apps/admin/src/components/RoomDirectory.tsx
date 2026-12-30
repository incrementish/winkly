import type { BeforeListServerProps } from 'payload'
import { categoryOrderSchema } from '../globals/RoomDirectorySettings'
import { RoomDirectoryView } from './RoomDirectoryView'

export async function RoomDirectory({ locale, payload, user }: BeforeListServerProps) {
  const language = locale?.code === 'da' || locale?.code === 'de' ? locale.code : 'en'
  const [{ docs }, settings] = await Promise.all([
    payload.find({
      collection: 'public-rooms',
      depth: 0,
      locale: language,
      overrideAccess: false,
      pagination: false,
      user,
    }),
    payload.findGlobal({
      slug: 'room-directory-settings',
      overrideAccess: false,
      user,
    }),
  ])
  return (
    <RoomDirectoryView
      rooms={docs}
      categoryOrder={categoryOrderSchema.parse(settings.categoryOrder)}
      language={language}
      adminRoute={payload.config.routes.admin}
      apiRoute={payload.config.routes.api}
    />
  )
}
