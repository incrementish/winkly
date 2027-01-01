import { Button, Locked } from '@payloadcms/ui'
import { getGlobalData, getNavGroups, getVisibleEntities } from '@payloadcms/ui/shared'
import Link from 'next/link'
import { EntityType, type WidgetServerProps } from 'payload'
import { formatAdminURL } from 'payload/shared'
import { getModerationCounts } from '../moderationInbox'

const descriptions: Record<string, string> = {
  'public-rooms': 'Manage room names, categories, display order and chat settings.',
  users: 'Manage member accounts, profiles and preferences.',
  'profile-photos': 'Review uploaded profile photos. Gallery images are stored separately.',
  'profile-galleries': 'Review member galleries and remove individual images.',
  admins: 'Manage staff accounts and the chat server service account.',
  'staff-profiles': 'Manage public staff profiles.',
  legal: 'Edit translated terms and privacy documents, drafts and published versions.',
}

const moderationRecords = new Set(['bans', 'reports', 'person-reports', 'member-message-reports'])

export async function DashboardCards({ req, permissions }: WidgetServerProps) {
  const { payload, i18n, user } = req
  const adminRoute = payload.config.routes.admin
  const groups = getNavGroups(permissions, getVisibleEntities({ req }), payload.config, i18n)
    .map((group) => ({
      ...group,
      entities: group.entities.filter((entity) => !moderationRecords.has(entity.slug)),
    }))
    .filter((group) => group.entities.length > 0)
  const [globalData, moderation] = await Promise.all([
    getGlobalData(req),
    user?.role === 'super-admin' ? getModerationCounts(req) : null,
  ])

  return (
    <div className="dashboard-cards">
      {moderation && (
        <section className="dashboard-cards__group">
          <h2>Moderation</h2>
          <ul className="dashboard-cards__list">
            <li className="dashboard-card">
              <div>
                <h3>
                  <Link href={`${adminRoute}/moderation-inbox`}>Moderation</Link>
                </h3>
                <p>Review reports and manage bans together.</p>
                <p className="dashboard-card__count">{moderation.needs} in the review queue</p>
              </div>
            </li>
          </ul>
        </section>
      )}
      {groups.map(({ label: groupLabel, entities }) => (
        <section className="dashboard-cards__group" key={groupLabel}>
          <h2>{groupLabel}</h2>
          <ul className="dashboard-cards__list">
            {entities.map(({ slug, type, label }) => {
              const title =
                typeof label === 'string'
                  ? label
                  : (label[i18n.language] ??
                    (Array.isArray(i18n.fallbackLanguage)
                      ? i18n.fallbackLanguage.map((language) => label[language]).find(Boolean)
                      : label[i18n.fallbackLanguage]) ??
                    Object.values(label)[0])
              const isCollection = type === EntityType.collection
              const path: `/${string}` = isCollection ? `/collections/${slug}` : `/globals/${slug}`
              const globalLock = !isCollection && globalData.find((global) => global.slug === slug)
              const editing = globalLock && globalLock.data._userEditing
              const lockExpired =
                globalLock &&
                globalLock.lockDuration !== undefined &&
                Date.now() >
                  new Date(globalLock.data._lastEditedAt).getTime() + globalLock.lockDuration * 1000
              const lockedByAnother =
                globalLock &&
                globalLock.data._isLocked &&
                !lockExpired &&
                editing &&
                typeof editing === 'object' &&
                user?.id !== editing.id

              return (
                <li className="dashboard-card" id={`card-${slug}`} key={`${type}-${slug}`}>
                  <div>
                    <h3>
                      <Link href={formatAdminURL({ adminRoute, path })}>{title}</Link>
                    </h3>
                    {descriptions[slug] && <p>{descriptions[slug]}</p>}
                  </div>
                  <div className="dashboard-card__actions">
                    {lockedByAnother ? (
                      <Locked user={editing} />
                    ) : isCollection && permissions?.collections?.[slug]?.create ? (
                      <Button
                        aria-label={i18n.t('general:createNewLabel', { label: title })}
                        buttonStyle="icon-label"
                        el="link"
                        icon="plus"
                        iconStyle="with-border"
                        round
                        to={formatAdminURL({ adminRoute, path: `${path}/create` })}
                      />
                    ) : null}
                  </div>
                </li>
              )
            })}
          </ul>
        </section>
      ))}
    </div>
  )
}
