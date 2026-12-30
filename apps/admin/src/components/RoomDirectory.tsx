import Link from 'next/link'
import type { BeforeListServerProps } from 'payload'
import {
  ROOM_CATEGORIES,
  ROOM_CATEGORY_LABELS,
  sortCategoryRooms,
} from '../../../../shared/roomCategories.mjs'
import type { PublicRoom } from '../payload-types'

type DirectoryRoom = Pick<PublicRoom, 'id' | 'name' | 'category' | 'isRegion' | 'displayOrder'>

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
    <RoomDirectoryView rooms={docs} language={language} adminRoute={payload.config.routes.admin} />
  )
}

export function RoomDirectoryView({
  rooms,
  language,
  adminRoute,
}: {
  rooms: DirectoryRoom[]
  language: string
  adminRoute: string
}) {
  const sortedRooms = sortCategoryRooms(rooms, language)
  return (
    <details className="room-directory" open>
      <summary>
        <h2>Rooms by category</h2>
      </summary>
      <p>All rooms in website order. Search and filters below apply only to the table.</p>
      <div className="room-directory__categories">
        {ROOM_CATEGORIES.map((category) => {
          const categoryRooms = sortedRooms.filter((room) => room.category === category)
          return (
            <section key={category} className="room-directory__category">
              <h3>{ROOM_CATEGORY_LABELS[category]}</h3>
              {([false, true] as const).map((isRegion) => {
                const sectionRooms = categoryRooms.filter(
                  (room) => Boolean(room.isRegion) === isRegion,
                )
                if (!sectionRooms.length) return null
                return (
                  <div key={String(isRegion)}>
                    <h4>{isRegion ? 'Locations' : 'Rooms'}</h4>
                    <ul>
                      {sectionRooms.map((room) => (
                        <li key={room.id}>
                          <Link href={`${adminRoute}/collections/public-rooms/${room.id}`}>
                            {room.name}
                          </Link>
                        </li>
                      ))}
                    </ul>
                  </div>
                )
              })}
              {!categoryRooms.length && <p>No rooms in this category.</p>}
            </section>
          )
        })}
      </div>
    </details>
  )
}
