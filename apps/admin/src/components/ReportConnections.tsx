import Link from 'next/link'
import type { UIFieldServerProps } from 'payload'
import {
  personReportConnections,
  privateReportConnections,
  publicReportConnections,
} from '../reportConnections'

function RelatedReports({ links }: { links: Array<{ label: string; href: string }> }) {
  if (!links.length) return <p>No stable identity is available to find related reports.</p>
  return (
    <ul>
      {links.map((link) => (
        <li key={link.href}>
          <Link href={link.href}>{link.label}</Link>
        </li>
      ))}
    </ul>
  )
}

function GuidedBanLink({
  adminRoute,
  type,
  id,
}: {
  adminRoute: string
  type: string
  id: number | string
}) {
  return (
    <p>
      <Link href={`${adminRoute}/guided-ban?type=${type}&id=${encodeURIComponent(String(id))}`}>
        Review a ban for this report
      </Link>
    </p>
  )
}

export async function PersonReportConnections({ id, req }: UIFieldServerProps) {
  if (!id || req.user?.role !== 'super-admin') return null
  const connections = await personReportConnections(req, id)
  if (!connections) return null
  return (
    <section className="report-connections">
      <GuidedBanLink adminRoute={req.payload.config.routes.admin} type="person" id={id} />
      <h3>Submitted evidence</h3>
      {connections.invalidReferences ? (
        <p>These message references could not be read. Inspect the original references below.</p>
      ) : connections.evidence.length === 0 ? (
        <p>No message evidence was selected for this report.</p>
      ) : (
        <ul>
          {connections.evidence.map((item, index) => (
            <li key={`${item.kind}-${item.key}-${index}`}>
              {item.kind === 'room' ? (
                <>
                  Public message in {item.room}:{' '}
                  {item.href ? (
                    <Link href={item.href}>Open retained report</Link>
                  ) : (
                    'No matching retained report is available.'
                  )}
                </>
              ) : (
                <>
                  Private message:{' '}
                  {item.href && item.verified ? (
                    <Link href={item.href}>Open retained private report</Link>
                  ) : item.href ? (
                    <Link href={item.href}>Search possible matching reports</Link>
                  ) : (
                    'Guest private evidence is not available in the CMS.'
                  )}
                </>
              )}
            </li>
          ))}
        </ul>
      )}
      {connections.evidence.some((item) => item.kind === 'private' && !item.verified) && (
        <p>
          Private searches match the reported member and message identifier, but cannot verify the
          reporter. Results may be unrelated. Guest private evidence is not stored in the CMS.
        </p>
      )}
      <h3>Related reports</h3>
      <p>These links find reports about the same identity; they may be separate incidents.</p>
      <RelatedReports links={connections.related} />
    </section>
  )
}

export async function PublicReportConnections({ id, req }: UIFieldServerProps) {
  if (!id || req.user?.role !== 'super-admin') return null
  const links = await publicReportConnections(req, id)
  if (!links) return null
  return (
    <section className="report-connections">
      <GuidedBanLink adminRoute={req.payload.config.routes.admin} type="public" id={id} />
      <h3>Related reports</h3>
      <p>Reports about the same identity may be separate incidents.</p>
      <RelatedReports links={links} />
    </section>
  )
}

export async function PrivateReportConnections({ id, req }: UIFieldServerProps) {
  if (!id || req.user?.role !== 'super-admin') return null
  const links = await privateReportConnections(req, id)
  if (!links) return null
  return (
    <section className="report-connections">
      <GuidedBanLink adminRoute={req.payload.config.routes.admin} type="private" id={id} />
      <h3>Review</h3>
      <p>
        Private message reports do not have a review status. Review a related person report
        separately if appropriate.
      </p>
      <h3>Related reports</h3>
      <p>
        Reports about the same member may be separate incidents. Expired private reports are
        unavailable.
      </p>
      <RelatedReports links={links} />
    </section>
  )
}
