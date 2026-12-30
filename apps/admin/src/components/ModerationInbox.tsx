import { DefaultTemplate } from '@payloadcms/next/templates'
import { Gutter } from '@payloadcms/ui'
import Link from 'next/link'
import { notFound } from 'next/navigation'
import type { AdminViewServerProps } from 'payload'
import { getModerationInbox, inboxURL, parseInboxFilters } from '../moderationInbox'

const labels = {
  public: 'Public message',
  person: 'Person',
  private: 'Private message',
}
const collections = {
  public: 'reports',
  person: 'person-reports',
  private: 'member-message-reports',
}

export async function ModerationInbox(props: AdminViewServerProps) {
  const { req, visibleEntities, permissions, locale } = props.initPageResult
  if (req.user?.role !== 'super-admin') notFound()
  const filters = parseInboxFilters(props.searchParams ?? {})
  const { items, next } = await getModerationInbox(req, filters)
  const adminRoute = req.payload.config.routes.admin

  return (
    <DefaultTemplate
      {...props}
      req={req}
      visibleEntities={{
        collections: visibleEntities.collections,
        globals: visibleEntities.globals,
      }}
      permissions={permissions}
      locale={locale}
    >
      <Gutter>
        <div className="moderation-inbox">
          <h1>Moderation inbox</h1>
          <p>
            Reports from public rooms, people and submitted private-message evidence. Private
            reports do not have a review status.
          </p>
          <form
            method="get"
            action={`${adminRoute}/moderation-inbox`}
            className="moderation-inbox__filters"
          >
            <label>
              Report type
              <select name="type" defaultValue={filters.type ?? ''}>
                <option value="">All types</option>
                <option value="public">Public message</option>
                <option value="person">Person</option>
                <option value="private">Private message</option>
              </select>
            </label>
            <label>
              Status
              <select name="status" defaultValue={filters.status ?? ''}>
                <option value="">All statuses</option>
                <option value="open">Open</option>
                <option value="hidden">Hidden</option>
                <option value="dismissed">Dismissed</option>
                <option value="actioned">Actioned</option>
                <option value="unreviewed">No review status (private)</option>
              </select>
            </label>
            <button type="submit">Apply filters</button>
            <Link href={inboxURL(adminRoute, {})}>Clear</Link>
          </form>
          {items.length === 0 ? (
            <p>No reports match these filters.</p>
          ) : (
            <div className="moderation-inbox__table">
              <table>
                <thead>
                  <tr>
                    <th>Reported</th>
                    <th>Type</th>
                    <th>Subject</th>
                    <th>Reason</th>
                    <th>Status</th>
                  </tr>
                </thead>
                <tbody>
                  {items.map((item) => (
                    <tr key={`${item.type}-${item.id}`}>
                      <td>
                        <time dateTime={item.createdAt}>
                          {new Date(item.createdAt).toISOString().replace('T', ' ').slice(0, 16)}{' '}
                          UTC
                        </time>
                      </td>
                      <td>{labels[item.type]}</td>
                      <td>
                        <Link
                          href={`${adminRoute}/collections/${collections[item.type]}/${item.id}`}
                        >
                          {item.subject}
                        </Link>
                      </td>
                      <td>{item.reason}</td>
                      <td>{item.status}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
          {next && (
            <p>
              <Link href={inboxURL(adminRoute, { ...filters, cursor: next })}>
                Older reports &rarr;
              </Link>
            </p>
          )}
          {filters.cursor && (
            <p>
              <Link href={inboxURL(adminRoute, { type: filters.type, status: filters.status })}>
                Back to newest reports
              </Link>
            </p>
          )}
        </div>
      </Gutter>
    </DefaultTemplate>
  )
}
