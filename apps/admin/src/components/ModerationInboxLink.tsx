import Link from 'next/link'
import type { ServerProps } from 'payload'

export function ModerationInboxLink({ payload, user }: ServerProps) {
  if (user?.role !== 'super-admin') return null
  return (
    <Link
      className="moderation-inbox-link"
      href={`${payload.config.routes.admin}/moderation-inbox`}
    >
      Moderation inbox
    </Link>
  )
}
