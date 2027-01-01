import { DefaultTemplate } from '@payloadcms/next/templates'
import { Gutter } from '@payloadcms/ui'
import Link from 'next/link'
import { notFound } from 'next/navigation'
import type { AdminViewServerProps } from 'payload'
import { env } from '../env'
import { reportTypeSchema } from '../guidedBan'
import { reportReasonLabel } from '../moderationInbox'
import { getPersonModerationCase, type PersonCaseReport } from '../personModeration'
import { personReportConnections } from '../reportConnections'
import { PersonModerationForm } from './PersonModerationForm'

function date(value: string) {
  return `${new Date(value).toISOString().replace('T', ' ').slice(0, 16)} UTC`
}

function status(report: PersonCaseReport) {
  const value = report.type === 'private' ? report.doc.reviewStatus : report.doc.status
  return value === 'open' || value === 'hidden'
    ? 'Needs review'
    : value === 'dismissed'
      ? 'Dismissed'
      : value === 'actioned'
        ? 'Actioned'
        : 'No recorded outcome'
}

const typeLabels = { public: 'Public message', person: 'Person', private: 'Private message' }

export async function ModerationCase(props: AdminViewServerProps) {
  const { req, visibleEntities, permissions, locale } = props.initPageResult
  if (req.user?.role !== 'super-admin') notFound()
  const parsed = reportTypeSchema.safeParse(props.searchParams?.type)
  const id = Number(props.searchParams?.id)
  if (!parsed.success || !Number.isSafeInteger(id) || id < 1) notFound()
  const type = parsed.data
  const personCase = await getPersonModerationCase(req, type, id)
  if (!personCase) notFound()
  const adminRoute = req.payload.config.routes.admin
  const connections = new Map<number, Awaited<ReturnType<typeof personReportConnections>>>()
  for (const report of personCase.reports) {
    if (report.type === 'person')
      connections.set(report.doc.id, await personReportConnections(req, report.doc.id))
  }
  const included = new Set(personCase.reports.map((report) => `${report.type}:${report.doc.id}`))
  const reportSnapshots = personCase.reports.map(({ type: reportType, doc }) => ({
    type: reportType,
    id: doc.id,
    updatedAt: doc.updatedAt,
  }))

  return (
    <DefaultTemplate
      {...props}
      req={req}
      visibleEntities={visibleEntities}
      permissions={permissions}
      locale={locale}
    >
      <Gutter>
        <main className="moderation-inbox moderation-case">
          <Link className="moderation-case__back" href={`${adminRoute}/moderation-inbox`}>
            ← Back to moderation
          </Link>
          <header className="moderation-case__header">
            <div>
              <p className="moderation-case__eyebrow">Person moderation case</p>
              <h1>{personCase.label}</h1>
              <p className="moderation-case__meta">
                {personCase.reports.length} {personCase.reports.length === 1 ? 'report' : 'reports'}{' '}
                · All available matched reports and retained evidence
              </p>
            </div>
          </header>
          {personCase.ambiguous && (
            <p className="moderation-case__warning" role="alert">
              These records link to more than one member account. No shared decision or ban is
              available until the identity conflict is resolved.
            </p>
          )}
          {!personCase.hasStableIdentity && (
            <p className="moderation-case__warning">
              No stable identity is available. Only this report can be shown and reviewed.
            </p>
          )}
          <div className="moderation-case__grid">
            <div className="moderation-case__content">
              <section className="moderation-case__panel" aria-labelledby="case-reports">
                <h2 id="case-reports">Reports and evidence</h2>
                <p className="moderation-case__hint">
                  Reports are matched by recorded identity, not name or shared address. Different
                  reports may describe separate incidents. Expired private evidence is not shown.
                  Other reports may not be linkable to this identity.
                </p>
                <div className="moderation-case__report-list">
                  {personCase.reports.map((report) => {
                    const { doc } = report
                    const evidence = report.type === 'person' ? connections.get(doc.id) : null
                    const collection =
                      report.type === 'person'
                        ? 'person-reports'
                        : report.type === 'public'
                          ? 'reports'
                          : 'member-message-reports'
                    return (
                      <article
                        className="moderation-case__report"
                        id={`case-report-${report.type}-${doc.id}`}
                        key={`${report.type}-${doc.id}`}
                      >
                        <div className="moderation-case__report-header">
                          <div>
                            <h3>{typeLabels[report.type]} report</h3>
                            <p className="moderation-case__hint">
                              <time dateTime={doc.createdAt}>{date(doc.createdAt)}</time> · #
                              {doc.id}
                            </p>
                          </div>
                          <span className="moderation-case__status">{status(report)}</span>
                        </div>
                        <dl className="moderation-case__details">
                          <div>
                            <dt>{report.type === 'public' ? 'Reasons' : 'Reason'}</dt>
                            <dd>
                              {report.type === 'public'
                                ? report.doc.reasons?.map(reportReasonLabel).join(', ') ||
                                  'Not specified'
                                : reportReasonLabel(report.doc.reason)}
                            </dd>
                          </div>
                          {report.type === 'public' && (
                            <>
                              <div>
                                <dt>Room</dt>
                                <dd>{report.doc.roomSlug}</dd>
                              </div>
                              <div>
                                <dt>Reporting addresses</dt>
                                <dd>{report.doc.reporterCount}</dd>
                              </div>
                              <div>
                                <dt>Visibility when last reported</dt>
                                <dd>{report.doc.visibilityAtReport || 'Unknown'}</dd>
                              </div>
                            </>
                          )}
                          {report.type === 'private' && (
                            <div>
                              <dt>Evidence expires</dt>
                              <dd>{date(report.doc.expiresAt)}</dd>
                            </div>
                          )}
                        </dl>
                        {(report.type === 'public' || report.type === 'private') && (
                          <div className="moderation-case__evidence">
                            <h4>Reported message</h4>
                            <blockquote>{report.doc.text}</blockquote>
                          </div>
                        )}
                        {report.type !== 'public' && report.doc.note && (
                          <div className="moderation-case__explanation">
                            <h4>Explanation</h4>
                            <p>{report.doc.note}</p>
                          </div>
                        )}
                        {report.type === 'public' && report.doc.notes?.length ? (
                          <div className="moderation-case__explanation">
                            <h4>Explanations</h4>
                            <ul>
                              {report.doc.notes.map((note) => (
                                <li key={note.id}>
                                  {reportReasonLabel(note.reason)}: {note.note}
                                </li>
                              ))}
                            </ul>
                          </div>
                        ) : null}
                        {evidence?.invalidReferences ? (
                          <p>Submitted message references could not be read.</p>
                        ) : evidence?.evidence.length ? (
                          <div className="moderation-case__explanation">
                            <h4>Submitted messages</h4>
                            <ul>
                              {evidence.evidence.map((item, index) => {
                                const match = item.href?.match(
                                  /\/collections\/(reports|member-message-reports)\/(\d+)$/,
                                )
                                const refType = match?.[1] === 'reports' ? 'public' : 'private'
                                const ref = match ? `${refType}:${match[2]}` : ''
                                const label =
                                  item.kind === 'room'
                                    ? `Public message in ${item.room}`
                                    : 'Private message'
                                return (
                                  <li key={`${item.kind}-${item.key}-${index}`}>
                                    {match &&
                                    included.has(ref) &&
                                    (item.kind !== 'private' || item.verified) ? (
                                      <a href={`#case-report-${refType}-${match[2]}`}>
                                        {label} — view in this case
                                      </a>
                                    ) : item.kind === 'private' && !item.verified ? (
                                      item.href ? (
                                        <Link
                                          href={item.href}
                                          target="_blank"
                                          rel="noopener noreferrer"
                                        >
                                          {label} — search possible matches (not verified; opens in
                                          a new tab)
                                        </Link>
                                      ) : (
                                        `${label} — not verified; retained evidence unavailable.`
                                      )
                                    ) : (
                                      `${label} — retained evidence unavailable.`
                                    )}
                                  </li>
                                )
                              })}
                            </ul>
                          </div>
                        ) : report.type === 'person' ? (
                          <p className="moderation-case__hint">No selected message evidence.</p>
                        ) : null}
                        <details className="moderation-case__more">
                          <summary>Original record</summary>
                          <Link
                            href={`${adminRoute}/collections/${collection}/${doc.id}`}
                            target="_blank"
                            rel="noopener noreferrer"
                          >
                            Open original record in a new tab
                          </Link>
                        </details>
                      </article>
                    )
                  })}
                </div>
              </section>
            </div>
            <aside className="moderation-case__actions" aria-label="Person moderation actions">
              <section className="moderation-case__panel">
                <h2>Existing bans</h2>
                {personCase.bans.length ? (
                  <>
                    <p className="moderation-case__hint">
                      Review these before choosing whether to keep or update one. Identifier bans
                      may affect people sharing an address.
                    </p>
                    <ul className="moderation-case__ban-list">
                      {personCase.bans.map((ban) => (
                        <li key={ban.id}>
                          <strong>
                            #{ban.id} · {ban.memberId ? 'Member' : 'Identifier'}
                          </strong>
                          <p>
                            {!ban.expiresAt
                              ? 'Permanent'
                              : Date.parse(ban.expiresAt) <= personCase.asOf
                                ? `Expired ${date(ban.expiresAt)}`
                                : `Expires ${date(ban.expiresAt)}`}
                          </p>
                          {ban.reason && <p>Reason: {ban.reason}</p>}
                        </li>
                      ))}
                    </ul>
                  </>
                ) : (
                  <p>No matching bans found.</p>
                )}
              </section>
              <section className="moderation-case__panel">
                <h2>Decision for this person</h2>
                {personCase.ambiguous ? (
                  <p>Resolve the identity conflict before applying a decision.</p>
                ) : (
                  <PersonModerationForm
                    key={`${type}-${id}`}
                    type={type}
                    id={id}
                    apiRoute={req.payload.config.routes.api}
                    reports={reportSnapshots}
                    bans={personCase.bans}
                    target={personCase.target}
                    hashes={personCase.hashes}
                    memberBansEnabled={env.MEMBER_BANS_ENABLED === 'true'}
                    asOf={personCase.asOf}
                  />
                )}
              </section>
            </aside>
          </div>
        </main>
      </Gutter>
    </DefaultTemplate>
  )
}
