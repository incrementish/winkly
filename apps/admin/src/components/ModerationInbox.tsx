import { DefaultTemplate } from '@payloadcms/next/templates'
import { Gutter } from '@payloadcms/ui'
import Link from 'next/link'
import { notFound } from 'next/navigation'
import type { AdminViewServerProps } from 'payload'
import {
  getModerationCounts,
  getModerationInbox,
  inboxURL,
  parseInboxFilters,
} from '../moderationInbox'
import { ModerationBans } from './ModerationBans'

const labels = {
  public: 'Public message',
  person: 'Person',
  private: 'Private message',
}
export async function ModerationInbox(props: AdminViewServerProps) {
  const { req, visibleEntities, permissions, locale } = props.initPageResult
  if (req.user?.role !== 'super-admin') notFound()
  const params = props.searchParams ?? {}
  const view = params.view === 'bans' ? 'bans' : params.view === 'all' ? 'all' : 'needs'
  const filters = parseInboxFilters(params)
  if (view === 'needs') filters.status = 'needs'
  const [counts, result] = await Promise.all([
    getModerationCounts(req),
    view === 'bans' ? null : getModerationInbox(req, filters),
  ])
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
          <h1>Moderation</h1>
          <nav aria-label="Moderation sections" className="moderation-inbox__tabs">
            <Link
              aria-current={view === 'needs' ? 'page' : undefined}
              href={inboxURL(adminRoute, {})}
            >
              Needs review ({counts.needs})
            </Link>
            <Link
              aria-current={view === 'all' ? 'page' : undefined}
              href={`${adminRoute}/moderation-inbox?view=all`}
            >
              All reports ({counts.all})
            </Link>
            <Link
              aria-current={view === 'bans' ? 'page' : undefined}
              href={`${adminRoute}/moderation-inbox?view=bans`}
            >
              Bans ({counts.bans})
            </Link>
          </nav>
          {view === 'bans' ? (
            <ModerationBans req={req} params={params} />
          ) : (
            result && (
              <>
                <p>
                  Review reports from public rooms, people and submitted private-message evidence.
                  {view === 'needs' && ' This includes private reports with no recorded outcome.'}
                </p>
                <form
                  method="get"
                  action={`${adminRoute}/moderation-inbox`}
                  className="moderation-inbox__filters"
                >
                  <input type="hidden" name="view" value={view} />
                  <label>
                    Search person or room
                    <input name="search" maxLength={120} defaultValue={filters.search ?? ''} />
                  </label>
                  <label>
                    Report type
                    <select name="type" defaultValue={filters.type ?? ''}>
                      <option value="">All types</option>
                      <option value="public">Public message</option>
                      <option value="person">Person</option>
                      <option value="private">Private message</option>
                    </select>
                  </label>
                  {view === 'all' && (
                    <label>
                      Status
                      <select name="status" defaultValue={filters.status ?? ''}>
                        <option value="">All statuses</option>
                        <option value="open">Open</option>
                        <option value="dismissed">Dismissed</option>
                        <option value="actioned">Actioned</option>
                        <option value="unknown">No recorded outcome (private)</option>
                      </select>
                    </label>
                  )}
                  <button type="submit">Apply filters</button>
                  <Link href={`${adminRoute}/moderation-inbox${view === 'all' ? '?view=all' : ''}`}>
                    Clear
                  </Link>
                </form>
                {result.items.length === 0 ? (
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
                          <th>Reporting addresses</th>
                        </tr>
                      </thead>
                      <tbody>
                        {result.items.map((item) => (
                          <tr key={`${item.type}-${item.id}`}>
                            <td>
                              <time dateTime={item.createdAt}>
                                {new Date(item.createdAt)
                                  .toISOString()
                                  .replace('T', ' ')
                                  .slice(0, 16)}{' '}
                                UTC
                              </time>
                            </td>
                            <td>{labels[item.type]}</td>
                            <td>
                              <Link
                                href={`${adminRoute}/moderation-case?type=${item.type}&id=${item.id}`}
                              >
                                {item.subject}
                              </Link>
                            </td>
                            <td>{item.reason}</td>
                            <td>{item.status}</td>
                            <td>{item.reporterCount ?? '—'}</td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                )}
                {result.next && (
                  <p>
                    <Link
                      href={`${inboxURL(adminRoute, { ...filters, cursor: result.next })}&view=${view}`}
                    >
                      Older reports &rarr;
                    </Link>
                  </p>
                )}
                {filters.cursor && (
                  <p>
                    <Link
                      href={`${inboxURL(adminRoute, { ...filters, cursor: undefined })}${filters.type || filters.status || filters.search ? '&' : '?'}view=${view}`}
                    >
                      Back to newest reports
                    </Link>
                  </p>
                )}
              </>
            )
          )}
        </div>
      </Gutter>
    </DefaultTemplate>
  )
}
