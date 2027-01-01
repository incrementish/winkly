'use client'

import type { JSONFieldClientComponent } from 'payload'
import { useConfig, useDocumentInfo, useField } from '@payloadcms/ui'
import { useState } from 'react'
import { GALLERY_ID_PATTERN, galleryObjectKey } from '../../../../shared/profilePhotos.mjs'

function GalleryModerationControl({
  id,
  path,
  collection,
  apiRoute,
}: {
  id?: number | string
  path: string
  collection: 'profile-galleries' | 'staff-profiles'
  apiRoute: string
}) {
  const { value, setValue } = useField<unknown[]>({ path })
  const [error, setError] = useState('')
  const [removing, setRemoving] = useState<string>()
  const images = Array.isArray(value) ? value : []

  async function remove(image: unknown) {
    if (typeof image !== 'string' || !id) return
    setError('')
    setRemoving(image)
    try {
      const response = await fetch(`${apiRoute}/gallery-moderation`, {
        method: 'POST',
        credentials: 'include',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ collection, id, image }),
      })
      if (!response.ok) {
        const body = await response.json().catch(() => null)
        throw new Error(body?.error || 'Could not remove the gallery image.')
      }
      const body = (await response.json()) as { images: unknown[] }
      setValue(body.images)
    } catch (caught) {
      setError(caught instanceof Error ? caught.message : 'Could not remove the gallery image.')
    } finally {
      setRemoving(undefined)
    }
  }

  return (
    <div className="gallery-moderation">
      {!images.length && <p>No gallery images are stored.</p>}
      <div
        style={{
          display: 'grid',
          gridTemplateColumns: 'repeat(auto-fill, minmax(180px, 1fr))',
          gap: '1rem',
        }}
      >
        {images.map((image, index) => {
          if (typeof image !== 'string') return null
          let src: string | undefined
          if (image.startsWith('data:image/webp;base64,')) src = image
          else if (GALLERY_ID_PATTERN.test(image)) {
            const name = galleryObjectKey(image).slice(8, -5)
            src = `${apiRoute}/gallery-image/${name}?size=thumbnail`
          }
          return (
            <figure key={image} style={{ margin: 0 }}>
              {src ? (
                // eslint-disable-next-line @next/next/no-img-element
                <img
                  src={src}
                  alt={`Gallery image ${index + 1}`}
                  style={{ width: '100%', aspectRatio: '1', objectFit: 'cover' }}
                  onError={() => setError('Could not load one gallery preview.')}
                />
              ) : (
                <p>Invalid or unavailable gallery image.</p>
              )}
              <button
                type="button"
                className="btn btn--style-secondary"
                disabled={!id || removing === image}
                onClick={() => void remove(image)}
              >
                {removing === image ? 'Removing...' : 'Remove image'}
              </button>
            </figure>
          )
        })}
      </div>
      {error && <p role="alert">{error}</p>}
    </div>
  )
}

export const MemberGalleryField: JSONFieldClientComponent = ({ path }) => {
  const { id } = useDocumentInfo()
  const { config } = useConfig()
  return (
    <GalleryModerationControl
      id={id}
      path={path}
      collection="profile-galleries"
      apiRoute={config.routes.api}
    />
  )
}

export const StaffGalleryField: JSONFieldClientComponent = ({ path }) => {
  const { id } = useDocumentInfo()
  const { config } = useConfig()
  return (
    <GalleryModerationControl
      id={id}
      path={path}
      collection="staff-profiles"
      apiRoute={config.routes.api}
    />
  )
}
