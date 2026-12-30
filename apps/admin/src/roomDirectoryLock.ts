import { sql } from '@payloadcms/db-postgres'
import type { PayloadRequest } from 'payload'

export async function lockRoomDirectory(req: PayloadRequest, includeCategories = false) {
  const transaction = await req.transactionID
  const session = transaction === undefined ? undefined : req.payload.db.sessions?.[transaction]
  if (
    !session ||
    typeof session.db !== 'object' ||
    session.db === null ||
    !('execute' in session.db) ||
    typeof session.db.execute !== 'function'
  )
    throw new Error('Room updates require a database transaction')

  await session.db.execute(
    includeCategories
      ? sql`LOCK TABLE "public_rooms", "room_directory_settings" IN SHARE ROW EXCLUSIVE MODE`
      : sql`LOCK TABLE "public_rooms" IN SHARE ROW EXCLUSIVE MODE`,
  )
}
