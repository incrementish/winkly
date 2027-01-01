import Link from 'next/link'
import type { UIFieldServerProps } from 'payload'

function photoURL(adminRoute: string, field: 'owner' | 'staffOwner', id: number | string) {
  const query = new URLSearchParams({ [`where[and][0][${field}][equals]`]: String(id) })
  return `${adminRoute}/collections/profile-photos?${query}`
}

function galleryURL(
  adminRoute: string,
  collection: 'profile-galleries' | 'staff-profiles',
  id: number | string,
) {
  const field = collection === 'profile-galleries' ? 'owner' : 'staff'
  const query = new URLSearchParams({ [`where[and][0][${field}][equals]`]: String(id) })
  return `${adminRoute}/collections/${collection}?${query}`
}

export function MemberListGuidance() {
  return (
    <details className="dashboard-guide" open>
      <summary>Managing member accounts</summary>
      <p>
        Members sign in to chat, not this admin panel. Member accounts are created through chat.
      </p>
      <p>
        Deletion removes the account and requests cleanup of contacts, messages and profile data.
        Submitted reports and bans can remain; gallery storage cleanup is attempted separately.
      </p>
    </details>
  )
}

export function StaffListGuidance() {
  return (
    <details className="dashboard-guide" open>
      <summary>Managing staff and service accounts</summary>
      <p>
        Super-admins can use this panel; moderators sign in to chat. Service accounts connect the
        chat server to the CMS.
      </p>
      <p>
        Deleting a service account can interrupt the chat server. Deleting staff also removes their
        linked profile and photos; gallery storage cleanup is attempted separately.
      </p>
    </details>
  )
}

export function MemberAccountGuidance({ id, req }: UIFieldServerProps) {
  if (!id || req.user?.role !== 'super-admin') return null
  const adminRoute = req.payload.config.routes.admin
  const reports = new URLSearchParams({ 'where[and][0][targetMember][equals]': String(id) })
  return (
    <details className="dashboard-guide" open>
      <summary>Before deleting this member</summary>
      <p>
        Deletion removes the account and requests cleanup of linked sign-ins, contacts, messages and
        profile data. Submitted reports and bans can remain. Private-message evidence keeps its
        existing expiry. Gallery storage cleanup is attempted separately; failures are logged.
      </p>
      <p>Connected sessions are checked on the next member sync, not necessarily immediately.</p>
      <p>
        <Link href={photoURL(adminRoute, 'owner', id)}>View profile photos</Link>
        {' · '}
        <Link href={galleryURL(adminRoute, 'profile-galleries', id)}>View gallery</Link>
        {' · '}
        <Link href={`${adminRoute}/collections/person-reports?${reports}`}>
          View person reports
        </Link>
      </p>
    </details>
  )
}

export function StaffAccountGuidance({ id, req }: UIFieldServerProps) {
  if (!id || req.user?.role !== 'super-admin') return null
  const adminRoute = req.payload.config.routes.admin
  return (
    <details className="dashboard-guide" open>
      <summary>Before deleting this staff or service account</summary>
      <p>
        Deletion removes linked sign-ins, the staff profile and profile photos. Gallery storage
        cleanup is attempted separately; failures are logged. Removing a service account can
        interrupt the chat server. Deleting your own account or the last super-admin can lock you
        out of this panel.
      </p>
      <p>
        <Link href={photoURL(adminRoute, 'staffOwner', id)}>View profile photos</Link>
        {' · '}
        <Link href={galleryURL(adminRoute, 'staff-profiles', id)}>View gallery</Link>
      </p>
    </details>
  )
}
