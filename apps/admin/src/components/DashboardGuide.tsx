export function DashboardGuide() {
  return (
    <details className="dashboard-guide" open>
      <summary>What can I manage here?</summary>
      <dl>
        <div>
          <dt>Public Rooms</dt>
          <dd>Room names, categories, display order and chat settings.</dd>
        </div>
        <div>
          <dt>Bans</dt>
          <dd>Restrictions on people entering chat.</dd>
        </div>
        <div>
          <dt>Moderation inbox</dt>
          <dd>Review reports of all types together, with filters for type and status.</dd>
        </div>
        <div>
          <dt>Public message reports</dt>
          <dd>Reports submitted about messages in public rooms.</dd>
        </div>
        <div>
          <dt>Person Reports</dt>
          <dd>Reports about people, which may reference selected messages.</dd>
        </div>
        <div>
          <dt>Private message reports</dt>
          <dd>Reports and submitted evidence from private conversations.</dd>
        </div>
        <div>
          <dt>Members</dt>
          <dd>Member accounts, profiles and account preferences.</dd>
        </div>
        <div>
          <dt>Profile Photos</dt>
          <dd>
            Uploaded profile pictures. Gallery images are stored separately and not shown here.
          </dd>
        </div>
        <div>
          <dt>Admins</dt>
          <dd>Staff accounts and the chat server service account.</dd>
        </div>
        <div>
          <dt>Terms and privacy</dt>
          <dd>Translated legal documents, drafts and published versions.</dd>
        </div>
      </dl>
    </details>
  )
}
