'use client'

import { useEffect, useRef, useState } from 'react'
import Cropper, { type Area } from 'react-easy-crop'
import { cropProfilePhoto } from '../../../../shared/profilePhotoCrop'

export function UserPhotoCrop({
  source,
  onClose,
  onApply,
}: {
  source: string
  onClose: () => void
  onApply: (photo: Blob) => Promise<void>
}) {
  const dialog = useRef<HTMLDialogElement>(null)
  const [position, setPosition] = useState({ x: 0, y: 0 })
  const [zoom, setZoom] = useState(1)
  const [area, setArea] = useState<Area>()
  const [error, setError] = useState('')
  const [busy, setBusy] = useState(false)

  useEffect(() => {
    dialog.current?.showModal()
  }, [])

  return (
    <dialog
      ref={dialog}
      className="user-photo-crop"
      aria-labelledby="user-photo-crop-title"
      onCancel={(event) => {
        event.preventDefault()
        if (!busy) onClose()
      }}
    >
      <h2 id="user-photo-crop-title">Crop profile photo</h2>
      <div className="user-photo-crop__image">
        <Cropper
          image={source}
          crop={position}
          zoom={zoom}
          aspect={1}
          maxZoom={8}
          onCropChange={setPosition}
          onZoomChange={setZoom}
          onCropComplete={(_percentage, pixels) => setArea(pixels)}
          mediaProps={{ onError: () => setError('Could not open this image.') }}
          cropperProps={{ 'aria-label': 'Crop profile photo', tabIndex: 0 }}
        />
      </div>
      <label className="user-photo-crop__zoom">
        Zoom
        <input
          type="range"
          min={1}
          max={8}
          step={0.01}
          value={zoom}
          disabled={busy}
          onChange={(event) => setZoom(Number(event.target.value))}
        />
      </label>
      {error && <p role="alert">{error}</p>}
      <div className="user-photo-crop__actions">
        <button
          type="button"
          disabled={busy}
          onClick={() => {
            setPosition({ x: 0, y: 0 })
            setZoom(1)
          }}
        >
          Reset
        </button>
        <button type="button" disabled={busy} onClick={onClose}>
          Cancel
        </button>
        <button
          type="button"
          disabled={busy || !area || Boolean(error)}
          onClick={async () => {
            if (!area || busy) return
            setBusy(true)
            try {
              const photo = await cropProfilePhoto(source, area)
              await onApply(photo)
              onClose()
            } catch {
              setError('Could not crop this image. Choose a valid JPEG, PNG or WebP.')
            } finally {
              setBusy(false)
            }
          }}
        >
          Apply crop
        </button>
      </div>
    </dialog>
  )
}
