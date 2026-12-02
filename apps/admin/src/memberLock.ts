import { sql } from '@payloadcms/db-postgres'
import type { PayloadRequest } from 'payload'

export async function lockMembers(
  req: PayloadRequest,
  ids: number[],
  mode: 'contact' | 'delete' = 'contact',
): Promise<void> {
  const transaction = await req.transactionID
  const session = transaction == null ? undefined : req.payload.db.sessions?.[transaction]
  if (
    !session ||
    typeof session.db !== 'object' ||
    session.db === null ||
    !('execute' in session.db) ||
    typeof session.db.execute !== 'function'
  )
    throw new Error('Member operations require a database transaction')
  // Bulk account deletion can visit IDs in any order; exclude contact transactions before taking its ID locks.
  await session.db.execute(
    mode === 'delete'
      ? sql`SELECT pg_advisory_xact_lock(980030)`
      : sql`SELECT pg_advisory_xact_lock_shared(980030)`,
  )
  // Every contact write and account deletion takes these same locks in this order.
  for (const id of [...new Set(ids)].sort((a, b) => a - b)) {
    if (!Number.isInteger(id) || id <= 0 || id > 2147483647)
      throw new Error('Invalid member account identity')
    await session.db.execute(sql`SELECT pg_advisory_xact_lock(980031, ${id})`)
  }
}
