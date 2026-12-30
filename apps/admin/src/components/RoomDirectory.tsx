import type { BeforeListServerProps } from 'payload'
import { RoomDirectoryView } from './RoomDirectoryView'

export async function RoomDirectory({ locale, payload, user }: BeforeListServerProps) {
  const language = locale?.code === 'da' || locale?.code === 'de' ? locale.code : 'en'
  const { docs } = await payload.find({
    collection: 'public-rooms',
    depth: 0,
    locale: language,
    overrideAccess: false,
    pagination: false,
    user,
  })
  return (
    <RoomDirectoryView
      rooms={docs}
      language={language}
      adminRoute={payload.config.routes.admin}
      apiRoute={payload.config.routes.api}
    />
  )
}
