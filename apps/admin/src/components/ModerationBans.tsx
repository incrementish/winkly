import Link from 'next/link'
import type { PayloadRequest, Where } from 'payload'
import { z } from 'zod'

export async function ModerationBans({
  req,
  params,
}: {
  req: PayloadRequest
  params: Record<string, string | string[] | undefined>
}) {
  const status = params.banStatus
    ? z.enum(['active', 'expired', 'permanent']).parse(params.banStatus)
    : undefined
  const search = params.banSearch ? z.string().trim().max(120).parse(params.banSearch) : undefined
  const page = params.page ? z.coerce.number().int().min(1).parse(params.page) : 1
  const now = new Date().toISOString()
  const conditions: Where[] = []
  if (status === 'active')
    conditions.push({
      or: [{ expiresAt: { exists: false } }, { expiresAt: { greater_than: now } }],
    })
  if (status === 'expired') conditions.push({ expiresAt: { less_than_equal: now } })
  if (status === 'permanent') conditions.push({ expiresAt: { exists: false } })
  if (search) {
    const numericId = /^\d+$/.test(search) ? Number(search) : undefined
    conditions.push({
      or: [
        { identifierHash: { like: search } },
        { reason: { like: search } },
        ...(numericId && Number.isSafeInteger(numericId)
          ? [{ memberId: { equals: numericId } }]
          : []),
      ],
    })
  }
  const bans = await req.payload.find({
    collection: 'bans',
    req,
    overrideAccess: false,
    depth: 0,
    page,
    limit: 20,
    sort: '-createdAt',
    where: conditions.length ? { and: conditions } : undefined,
  })
  const ids = bans.docs.flatMap((ban) => (ban.memberId ? [ban.memberId] : []))
  const members = ids.length
    ? await req.payload.find({
        collection: 'users',
        req,
        overrideAccess: false,
        depth: 0,
        pagination: false,
        limit: ids.length,
        where: { id: { in: ids } },
        select: { nickname: true, displayName: true },
      })
    : null
  const names = new Map(
    (members?.docs ?? []).map((member) => [member.id, member.displayName || member.nickname]),
  )
  const route = req.payload.config.routes.admin
  function pageURL(next: number) {
    const query = new URLSearchParams({ view: 'bans', page: String(next) })
    if (status) query.set('banStatus', status)
    if (search) query.set('banSearch', search)
    return `${route}/moderation-inbox?${query}`
  }
  return (
    <>
      <form method="get" action={`${route}/moderation-inbox`} className="moderation-inbox__filters">
        <input type="hidden" name="view" value="bans" />
        <label>
          Ban status
          <select name="banStatus" defaultValue={status ?? ''}>
            <option value="">All bans</option>
            <option value="active">Active (including permanent)</option>
            <option value="expired">Expired</option>
            <option value="permanent">Permanent</option>
          </select>
        </label>
        <label>
          Search identifier, member ID or reason
          <input name="banSearch" maxLength={120} defaultValue={search ?? ''} />
        </label>
        <button type="submit">Apply filters</button>
        <Link href={`${route}/moderation-inbox?view=bans`}>Clear</Link>
      </form>
      <p>
        Address bans can affect other people sharing an address.{' '}
        <Link href={`${route}/collections/bans/create`}>Create a ban</Link>
      </p>
      {bans.docs.length === 0 ? (
        <p>No bans match these filters.</p>
      ) : (
        <div className="moderation-inbox__table">
          <table>
            <thead>
              <tr>
                <th>Target</th>
                <th>Status</th>
                <th>Reason</th>
                <th>Expires</th>
              </tr>
            </thead>
            <tbody>
              {bans.docs.map((ban) => {
                const expired = ban.expiresAt && Date.parse(ban.expiresAt) <= Date.parse(now)
                const target = ban.memberId
                  ? `${names.get(ban.memberId) || `Member #${ban.memberId}`} (member)`
                  : `${ban.identifierHash || 'Unknown'} (account or address identifier)`
                return (
                  <tr key={ban.id}>
                    <td>
                      <Link href={`${route}/collections/bans/${ban.id}`}>{target}</Link>
                    </td>
                    <td>{!ban.expiresAt ? 'Permanent' : expired ? 'Expired' : 'Active'}</td>
                    <td>{ban.reason || 'Not specified'}</td>
                    <td>
                      {ban.expiresAt
                        ? `${new Date(ban.expiresAt).toISOString().replace('T', ' ').slice(0, 16)} UTC`
                        : 'Never'}
                    </td>
                  </tr>
                )
              })}
            </tbody>
          </table>
        </div>
      )}
      {bans.hasPrevPage && <Link href={pageURL(page - 1)}>← Previous page</Link>}{' '}
      {bans.hasNextPage && <Link href={pageURL(page + 1)}>Next page →</Link>}
    </>
  )
}
