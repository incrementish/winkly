'use client'

import Link from 'next/link'
import { useState, type FormEvent } from 'react'
import type { ReportType } from '../guidedBan'

type Props = {
  type: ReportType
  id: number
  updatedAt: string
  target: { kind: 'identifier'; value: string } | { kind: 'member'; value: number }
  apiRoute: string
  adminRoute: string
  backHref: string
}

const errors: Record<string, string> = {
  invalid_request: 'Check the duration, reason and confirmation.',
  member_bans_disabled: 'Member bans are not enabled for this deployment.',
  member_not_found: 'This member account no longer exists.',
  report_changed:
    'The report or its target changed or is no longer available. Return to the report and review it again.',
  report_locked: 'Another administrator is editing this report. Try again after they finish.',
  ban_exists:
    'A ban for this target already exists. Review it in Bans instead of creating another.',
  forbidden: 'Your session cannot create bans. Sign in as a super-admin.',
}

export function GuidedBanForm({
  type,
  id,
  updatedAt,
  target,
  apiRoute,
  adminRoute,
  backHref,
}: Props) {
  const [permanent, setPermanent] = useState(false)
  const [days, setDays] = useState('1')
  const [reason, setReason] = useState('')
  const [confirmed, setConfirmed] = useState(false)
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')
  const [banId, setBanId] = useState<number | null>(null)

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    if (busy) return
    setBusy(true)
    setError('')
    try {
      const response = await fetch(`${apiRoute}/guided-ban`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        credentials: 'same-origin',
        body: JSON.stringify({
          type,
          id,
          updatedAt,
          target,
          reason,
          duration: permanent ? 'permanent' : Number(days),
          confirmed,
        }),
      })
      const body: { id?: number; error?: string } = await response.json()
      if (!response.ok) {
        setError(
          errors[body.error ?? ''] ?? 'The ban could not be saved. Check Bans before retrying.',
        )
        return
      }
      if (typeof body.id !== 'number') {
        setError('The server returned an unexpected response. Check Bans before retrying.')
        return
      }
      setBanId(body.id)
    } catch {
      setError(
        'The request did not complete. Check Bans before retrying; the result may be unknown.',
      )
    } finally {
      setBusy(false)
    }
  }

  if (banId !== null)
    return (
      <p role="status">
        Ban saved{type === 'private' ? '.' : ' and report marked actioned.'}{' '}
        <Link href={`${adminRoute}/collections/bans/${banId}`}>View ban</Link>
        {' · '}
        <Link href={backHref}>View report</Link>
      </p>
    )

  return (
    <form className="guided-ban__form" onSubmit={submit}>
      {target.kind === 'identifier' ? (
        <p>
          Target identifier: <code>{target.value}</code>. This may be an account or a network
          address; address bans also affect other people sharing that address. An address in a
          retained report may no longer be current.
        </p>
      ) : (
        <p>
          Target member:{' '}
          <Link href={`${adminRoute}/collections/users/${target.value}`}>ID {target.value}</Link>. A
          separate existing identifier ban may also apply to this account.
        </p>
      )}
      <label>
        Reason (optional)
        <textarea
          value={reason}
          maxLength={1000}
          onChange={(event) => setReason(event.target.value)}
        />
      </label>
      <fieldset>
        <legend>Duration</legend>
        <label>
          <input
            type="radio"
            name="duration"
            checked={!permanent}
            onChange={() => setPermanent(false)}
          />
          Temporary
        </label>
        {!permanent && (
          <label>
            Days
            <input
              type="number"
              min="1"
              max="36500"
              step="1"
              required
              value={days}
              onChange={(event) => setDays(event.target.value)}
            />
          </label>
        )}
        <label>
          <input
            type="radio"
            name="duration"
            checked={permanent}
            onChange={() => setPermanent(true)}
          />
          Permanent
        </label>
      </fieldset>
      {type !== 'private' && <p>Creating the ban also marks this report actioned.</p>}
      <label>
        <input
          type="checkbox"
          checked={confirmed}
          onChange={(event) => setConfirmed(event.target.checked)}
        />
        I confirm this ban and its target.
      </label>
      {error && (
        <p role="alert">
          {error} <Link href={`${adminRoute}/collections/bans`}>Open Bans</Link>
        </p>
      )}
      <button type="submit" disabled={!confirmed || busy}>
        {busy ? 'Saving…' : 'Confirm ban'}
      </button>
    </form>
  )
}
