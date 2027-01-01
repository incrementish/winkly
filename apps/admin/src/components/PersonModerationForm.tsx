'use client'

import { useRouter } from 'next/navigation'
import { useEffect, useState, type FormEvent } from 'react'
import type { ReportType } from '../guidedBan'
import type { Ban } from '../payload-types'
import type { PersonCaseTarget } from '../personModeration'

type Props = {
  type: ReportType
  id: number
  apiRoute: string
  reports: { type: ReportType; id: number; updatedAt: string }[]
  bans: Pick<Ban, 'id' | 'updatedAt' | 'expiresAt' | 'reason' | 'memberId' | 'identifierHash'>[]
  target: PersonCaseTarget | null
  hashes: string[]
  memberBansEnabled: boolean
  asOf: number
}

const errors: Record<string, string> = {
  case_changed: 'Reports or bans changed. Reload this case and review the updated list.',
  report_locked: 'Another administrator is editing a report or ban. Nothing was changed.',
  member_bans_disabled: 'Member bans are not enabled for this deployment.',
  member_not_found: 'This member account no longer exists.',
  ban_not_matching: 'This historical ban no longer matches the reported identity.',
  confirm_expired:
    'The existing ban has expired. Confirm that keeping it will not ban this person.',
  confirm_shorter: 'Confirm that you want to shorten the existing ban.',
  forbidden: 'Your session cannot perform this action.',
  invalid_request: 'Check the action, duration and confirmation.',
}

function banDescription(ban: Props['bans'][number], now: number) {
  const status = !ban.expiresAt
    ? 'Permanent'
    : Date.parse(ban.expiresAt) <= now
      ? 'Expired'
      : 'Active'
  return `Ban #${ban.id} · ${ban.memberId ? 'member' : 'identifier'} · ${status}${
    ban.expiresAt
      ? ` · ${new Date(ban.expiresAt).toISOString().replace('T', ' ').slice(0, 16)} UTC`
      : ''
  }`
}

export function PersonModerationForm({
  type,
  id,
  apiRoute,
  reports,
  bans,
  target,
  hashes,
  memberBansEnabled,
  asOf,
}: Props) {
  const router = useRouter()
  const [now, setNow] = useState(asOf)
  useEffect(() => {
    const timer = setInterval(() => setNow(Date.now()), 1000)
    return () => clearInterval(timer)
  }, [])
  const [action, setAction] = useState('')
  const [banId, setBanId] = useState('')
  const [mode, setMode] = useState('')
  const [permanent, setPermanent] = useState(false)
  const [days, setDays] = useState('1')
  const [reason, setReason] = useState('')
  const [confirmed, setConfirmed] = useState(false)
  const [confirmExpired, setConfirmExpired] = useState(false)
  const [confirmShorter, setConfirmShorter] = useState(false)
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')
  const [completed, setCompleted] = useState<number | null>(null)
  const existing = bans.find((ban) => ban.id === Number(banId))
  const matches = (ban: Props['bans'][number]) =>
    Boolean(
      (ban.memberId && target?.kind === 'member' && ban.memberId === target.value) ||
      (ban.identifierHash && hashes.includes(ban.identifierHash)),
    )
  const expired = Boolean(existing?.expiresAt && Date.parse(existing.expiresAt) <= now)
  const duration = permanent ? 'permanent' : Number(days)
  const shorter =
    mode === 'update' &&
    existing &&
    duration !== 'permanent' &&
    Number.isInteger(duration) &&
    (!existing.expiresAt || now + duration * 86400000 < Date.parse(existing.expiresAt))
  const needsDuration = action === 'ban' && (!bans.length || mode === 'update')
  const canBan = bans.length
    ? bans.some(matches)
    : target && (target.kind !== 'member' || memberBansEnabled)
  const validBan =
    action !== 'ban' ||
    (canBan &&
      (!bans.length || (existing && (mode === 'keep' || mode === 'update'))) &&
      (!needsDuration ||
        permanent ||
        (typeof duration === 'number' &&
          Number.isInteger(duration) &&
          duration >= 1 &&
          duration <= 36500)) &&
      (!(mode === 'keep' && expired) || confirmExpired) &&
      (!shorter || confirmShorter) &&
      !(mode === 'update' && existing?.memberId && !memberBansEnabled))

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    if (busy || !confirmed || !action || !validBan) return
    const ban =
      action !== 'ban'
        ? undefined
        : !bans.length
          ? { mode: 'create', duration, reason }
          : mode === 'keep'
            ? { mode: 'keep', id: Number(banId), confirmExpired }
            : { mode: 'update', id: Number(banId), duration, reason, confirmShorter }
    setBusy(true)
    setError('')
    try {
      const response = await fetch(`${apiRoute}/person-moderation-action`, {
        method: 'POST',
        credentials: 'same-origin',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          type,
          id,
          reports,
          bans: bans.map(({ id: banID, updatedAt }) => ({ id: banID, updatedAt })),
          action,
          ban,
          confirmed,
        }),
      })
      const body: { count?: number; error?: string } = await response.json()
      if (!response.ok) {
        setError(errors[body.error ?? ''] ?? 'The action failed. Reload the case before retrying.')
      } else if (typeof body.count !== 'number') {
        setError('The server returned an unexpected response. Reload the case before retrying.')
      } else {
        setCompleted(body.count)
        router.refresh()
      }
    } catch {
      setError(
        'The request did not complete. Reload the case before retrying; the result may be unknown.',
      )
    } finally {
      setBusy(false)
    }
  }

  if (completed !== null)
    return (
      <div role="status">
        <p>
          Updated {completed} {completed === 1 ? 'report' : 'reports'}.
        </p>
        <button
          type="button"
          onClick={() => {
            setCompleted(null)
            setAction('')
            setConfirmed(false)
          }}
        >
          Make another decision
        </button>
      </div>
    )

  return (
    <form className="person-moderation-form" onSubmit={submit}>
      <label>
        Decision for all {reports.length} {reports.length === 1 ? 'report' : 'reports'}
        <select
          value={action}
          onChange={(event) => {
            setAction(event.target.value)
            setConfirmed(false)
          }}
          required
        >
          <option value="" disabled>
            Choose a decision
          </option>
          <option value="dismiss">Dismiss all reports</option>
          <option value="action">Mark all actioned without a ban</option>
          <option value="ban" disabled={!canBan}>
            Ban and mark all actioned
          </option>
        </select>
      </label>
      <p>This replaces previous outcomes for every report shown. New reports are not included.</p>
      {action === 'ban' && (
        <>
          {bans.length > 0 ? (
            <>
              <label>
                Existing ban
                <select
                  value={banId}
                  onChange={(event) => {
                    setBanId(event.target.value)
                    setMode('')
                    setReason(
                      bans.find((ban) => ban.id === Number(event.target.value))?.reason || '',
                    )
                    setConfirmExpired(false)
                    setConfirmShorter(false)
                    setConfirmed(false)
                  }}
                  required
                >
                  <option value="" disabled>
                    Choose an existing ban
                  </option>
                  {bans.map((ban) => (
                    <option key={ban.id} value={ban.id} disabled={!matches(ban)}>
                      {banDescription(ban, now)}
                      {!matches(ban) ? ' · historical, no longer matches' : ''}
                    </option>
                  ))}
                </select>
              </label>
              {existing && (
                <fieldset>
                  <legend>What should happen to this ban?</legend>
                  <label>
                    <input
                      type="radio"
                      name="ban-mode"
                      checked={mode === 'keep'}
                      onChange={() => {
                        setMode('keep')
                        setConfirmExpired(false)
                        setConfirmed(false)
                      }}
                    />{' '}
                    Keep it unchanged
                  </label>
                  <label>
                    <input
                      type="radio"
                      name="ban-mode"
                      checked={mode === 'update'}
                      onChange={() => {
                        setMode('update')
                        setConfirmShorter(false)
                        setConfirmed(false)
                      }}
                    />{' '}
                    Update its duration and reason
                  </label>
                </fieldset>
              )}
              {mode === 'keep' && expired && (
                <label className="person-moderation-form__confirmation">
                  <input
                    type="checkbox"
                    checked={confirmExpired}
                    onChange={(event) => setConfirmExpired(event.target.checked)}
                  />{' '}
                  I understand this ban has expired and keeping it will not ban this person.
                </label>
              )}
              {mode === 'update' && existing?.memberId && !memberBansEnabled && (
                <p>
                  Member bans are not enabled for this deployment, so this ban cannot be updated.
                </p>
              )}
            </>
          ) : (
            <p>
              {target?.kind === 'member'
                ? `A new ban will target member #${target.value}.`
                : 'A new identifier ban may also affect people sharing an address; the identifier may be outdated.'}
            </p>
          )}
          {needsDuration && (
            <>
              <label>
                Reason (optional)
                <textarea
                  value={reason}
                  maxLength={1000}
                  onChange={(event) => {
                    setReason(event.target.value)
                    setConfirmed(false)
                  }}
                />
              </label>
              <fieldset>
                <legend>Ban duration</legend>
                <label>
                  <input
                    type="radio"
                    name="duration"
                    checked={!permanent}
                    onChange={() => {
                      setPermanent(false)
                      setConfirmShorter(false)
                      setConfirmed(false)
                    }}
                  />{' '}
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
                      onChange={(event) => {
                        setDays(event.target.value)
                        setConfirmShorter(false)
                        setConfirmed(false)
                      }}
                    />
                  </label>
                )}
                <label>
                  <input
                    type="radio"
                    name="duration"
                    checked={permanent}
                    onChange={() => {
                      setPermanent(true)
                      setConfirmShorter(false)
                      setConfirmed(false)
                    }}
                  />{' '}
                  Permanent
                </label>
              </fieldset>
              {shorter && (
                <label className="person-moderation-form__confirmation">
                  <input
                    type="checkbox"
                    checked={confirmShorter}
                    onChange={(event) => setConfirmShorter(event.target.checked)}
                  />{' '}
                  I confirm this shortens the existing ban.
                </label>
              )}
            </>
          )}
        </>
      )}
      {!canBan && <p>A ban is unavailable because there is no unambiguous enabled target.</p>}
      <label className="person-moderation-form__confirmation">
        <input
          type="checkbox"
          checked={confirmed}
          onChange={(event) => setConfirmed(event.target.checked)}
        />{' '}
        I confirm this decision for all {reports.length}{' '}
        {reports.length === 1 ? 'report' : 'reports'}.
      </label>
      {error && <p role="alert">{error}</p>}
      <button type="submit" disabled={!action || !confirmed || !validBan || busy}>
        {busy ? 'Applying…' : 'Apply decision'}
      </button>
    </form>
  )
}
