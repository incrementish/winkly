'use client'

import { useRouter } from 'next/navigation'
import { useState, type FormEvent } from 'react'
import type { ReportType } from '../guidedBan'

export function ModerationReviewForm({
  type,
  id,
  updatedAt,
  status,
  apiRoute,
  isEvidence = false,
}: {
  type: ReportType
  id: number
  updatedAt: string
  status: string | null | undefined
  apiRoute: string
  isEvidence?: boolean
}) {
  const router = useRouter()
  const [outcome, setOutcome] = useState(status === 'hidden' ? 'open' : status || '')
  const [busy, setBusy] = useState(false)
  const [message, setMessage] = useState('')

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    if (busy) return
    setBusy(true)
    setMessage('')
    try {
      const response = await fetch(`${apiRoute}/moderation-review`, {
        method: 'POST',
        credentials: 'same-origin',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ type, id, updatedAt, status: outcome }),
      })
      if (response.status === 409)
        setMessage('This report changed or expired. Reload it before saving.')
      else if (response.status === 423) setMessage('Another administrator is editing this report.')
      else if (!response.ok) setMessage('Could not save the review outcome.')
      else {
        setMessage('Review outcome saved.')
        router.refresh()
      }
    } catch {
      setMessage('The request did not complete. Reload the report before retrying.')
    } finally {
      setBusy(false)
    }
  }

  return (
    <form
      aria-label={isEvidence ? 'Evidence report review' : 'Report review'}
      className="moderation-review"
      onSubmit={submit}
    >
      <label>
        Review outcome
        <select value={outcome} onChange={(event) => setOutcome(event.target.value)} required>
          <option value="" disabled>
            No recorded outcome
          </option>
          <option value="open">Needs review</option>
          <option value="dismissed">Dismissed</option>
          <option value="actioned">Actioned separately</option>
        </select>
      </label>
      <button disabled={busy || !outcome} type="submit">
        {busy ? 'Saving…' : isEvidence ? 'Save evidence outcome' : 'Save outcome'}
      </button>
      <p>Saving an outcome does not issue a ban or change message visibility.</p>
      {message && <p role="status">{message}</p>}
    </form>
  )
}
