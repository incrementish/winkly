import { DefaultTemplate } from '@payloadcms/next/templates'
import { Gutter } from '@payloadcms/ui'
import Link from 'next/link'
import { notFound } from 'next/navigation'
import type { AdminViewServerProps } from 'payload'
import { env } from '../env'
import { guidedBanPreview, reportTypeSchema } from '../guidedBan'
import { moderationCaseURL, parseCaseTrail } from '../moderationNavigation'
import { GuidedBanForm } from './GuidedBanForm'

export async function GuidedBanPage(props: AdminViewServerProps) {
  const { req, visibleEntities, permissions, locale } = props.initPageResult
  if (req.user?.role !== 'super-admin') notFound()
  const type = reportTypeSchema.safeParse(props.searchParams?.type)
  const id = Number(props.searchParams?.id)
  if (!type.success || !Number.isSafeInteger(id) || id < 1) notFound()
  const preview = await guidedBanPreview(req, type.data, id)
  if (!preview) notFound()
  const adminRoute = req.payload.config.routes.admin
  const backHref = moderationCaseURL(
    adminRoute,
    { type: type.data, id },
    parseCaseTrail(props.searchParams?.trail),
  )
  const disabled = preview.target?.kind === 'member' && env.MEMBER_BANS_ENABLED !== 'true'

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
        <div className="guided-ban">
          <h1>Ban reported {preview.target?.kind === 'member' ? 'member' : 'sender'}</h1>
          <p>
            Report subject: <strong>{preview.label}</strong>
          </p>
          {disabled ? (
            <p>Member bans are not enabled for this deployment. Contact an operator.</p>
          ) : !preview.target ? (
            <p>{preview.unavailable}</p>
          ) : (
            <GuidedBanForm
              type={type.data}
              id={id}
              updatedAt={preview.updatedAt}
              target={preview.target}
              apiRoute={req.payload.config.routes.api}
              adminRoute={adminRoute}
              backHref={backHref}
            />
          )}
          <p>
            <Link href={backHref}>Back to report</Link>
          </p>
        </div>
      </Gutter>
    </DefaultTemplate>
  )
}
