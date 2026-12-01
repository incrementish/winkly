'use client'

import { useField } from '@payloadcms/ui'
import { Avatar, Style, type StyleDefinition } from '@dicebear/core'
import { Shuffle, Upload } from 'lucide-react'
import { useEffect, useMemo, useRef, useState } from 'react'
import {
  profilePhotoKey,
  profilePhotoSrcSet,
  PROFILE_PHOTO_MAX_SOURCE_BYTES,
} from '../../../../shared/profilePhotos.mjs'
import { pictureChoices, type PictureStyle } from './pictureChoices'
import { UserPhotoCrop } from './UserPhotoCrop'

const definitions: Record<PictureStyle, () => Promise<{ default: StyleDefinition }>> = {
  lorelei: () => import('@dicebear/styles/lorelei.json') as Promise<{ default: StyleDefinition }>,
  'pixel-art': () =>
    import('@dicebear/styles/pixel-art.json') as Promise<{ default: StyleDefinition }>,
  critters: () => import('@dicebear/styles/critters.json') as Promise<{ default: StyleDefinition }>,
  thumbs: () => import('@dicebear/styles/thumbs.json') as Promise<{ default: StyleDefinition }>,
}

async function imageFor(picture: string, apiUrl?: string): Promise<string> {
  if (picture.startsWith('data:image/webp;base64,')) return picture
  const key = profilePhotoKey(picture)
  if (key) {
    if (!apiUrl) throw new Error('Photo previews are not configured.')
    return new URL(`/profile-photos/${key}`, apiUrl).href
  }
  if (!/^(lorelei|pixel-art|critters|thumbs):[a-z0-9]{6,16}$/.test(picture))
    throw new Error('The saved picture identifier is invalid.')
  const [style, seed] = picture.split(':') as [PictureStyle, string]
  const definition = await definitions[style]()
  return new Avatar(new Style(definition.default), { seed, size: 96 }).toDataUri()
}

export function UserPictureControl({
  id,
  path,
  photoApiUrl,
  initialOptions,
}: {
  id?: number | string
  path: string
  photoApiUrl?: string
  initialOptions: string[]
}) {
  const { value, initialValue, setValue } = useField<string | null>({ path })
  const [options, setOptions] = useState(initialOptions)
  const [images, setImages] = useState<Record<string, string>>({})
  const [error, setError] = useState('')
  const [source, setSource] = useState<string>()
  const [stagedPhoto, setStagedPhoto] = useState<{
    picture: string
    initial: string | null | undefined
  }>()
  const fileInput = useRef<HTMLInputElement>(null)
  const uploadedPhoto = profilePhotoKey(value)
    ? value
    : stagedPhoto?.initial === initialValue
      ? stagedPhoto?.picture
      : profilePhotoKey(initialValue)
        ? initialValue
        : undefined
  const selectedPhoto = Boolean(value && value === uploadedPhoto)
  const choices = useMemo(
    () =>
      value && !selectedPhoto && !options.includes(value)
        ? [value, ...options].slice(0, 7)
        : options,
    [value, selectedPhoto, options],
  )

  useEffect(() => {
    if (source) return () => URL.revokeObjectURL(source)
  }, [source])

  useEffect(() => {
    let active = true
    const pictures = [
      ...choices,
      ...(value ? [value] : []),
      ...(uploadedPhoto ? [uploadedPhoto] : []),
    ]
    Promise.all(
      pictures.map(async (picture) => [picture, await imageFor(picture, photoApiUrl)] as const),
    )
      .then((entries) => {
        if (active) setImages(Object.fromEntries(entries))
      })
      .catch(() => {
        if (active) setError('Could not render the profile picture.')
      })
    return () => {
      active = false
    }
  }, [value, choices, uploadedPhoto, photoApiUrl])

  async function stagePhoto(photo: Blob) {
    const picture = await new Promise<string>((resolve, reject) => {
      const reader = new FileReader()
      reader.onerror = () => reject(new Error('Could not read the cropped photo.'))
      reader.onload = () => {
        if (typeof reader.result === 'string') resolve(reader.result)
        else reject(new Error('Could not read the cropped photo.'))
      }
      reader.readAsDataURL(photo)
    })
    setStagedPhoto({ picture, initial: initialValue })
    setValue(picture)
  }

  return (
    <div className="field-type user-picture">
      <fieldset disabled={!id}>
        <legend>Picture</legend>
        <div className="user-picture__grid">
          <div className="user-picture__upload">
            {uploadedPhoto && images[uploadedPhoto] && (
              <label
                className={`user-picture__tile${selectedPhoto ? ' user-picture__selected' : ''}`}
              >
                <input
                  type="radio"
                  name="user-picture"
                  checked={selectedPhoto}
                  aria-label="Avatar 1"
                  onChange={() => setValue(uploadedPhoto)}
                />
                {/* eslint-disable-next-line @next/next/no-img-element */}
                <img
                  src={images[uploadedPhoto]}
                  srcSet={
                    profilePhotoKey(uploadedPhoto)
                      ? profilePhotoSrcSet(images[uploadedPhoto])
                      : undefined
                  }
                  sizes={
                    profilePhotoKey(uploadedPhoto) ? '(max-width: 24rem) 25vw, 86px' : undefined
                  }
                  alt="Current profile picture"
                  onError={() => setError('Could not load the current profile picture.')}
                />
              </label>
            )}
            <button
              type="button"
              className={
                uploadedPhoto
                  ? 'user-picture__upload-button user-picture__upload-button--overlay'
                  : 'user-picture__upload-button'
              }
              aria-label={uploadedPhoto ? 'Change profile photo' : 'Upload profile photo'}
              onClick={() => fileInput.current?.click()}
            >
              <Upload aria-hidden="true" size={uploadedPhoto ? 16 : 24} />
            </button>
          </div>
          {choices.map((option, index) => (
            <label
              key={option}
              className={`user-picture__tile${value === option ? ' user-picture__selected' : ''}`}
            >
              <input
                type="radio"
                name="user-picture"
                value={option}
                checked={value === option}
                aria-label={`Avatar ${index + 2}`}
                onChange={() => setValue(option)}
              />
              {images[option] && (
                // eslint-disable-next-line @next/next/no-img-element
                <img src={images[option]} alt="" />
              )}
            </label>
          ))}
        </div>
        <input
          ref={fileInput}
          type="file"
          accept="image/jpeg,image/png,image/webp"
          aria-label="Upload profile photo"
          className="user-picture__file"
          onChange={(event) => {
            const file = event.target.files?.[0]
            event.target.value = ''
            if (!file) return
            if (file.size > PROFILE_PHOTO_MAX_SOURCE_BYTES) {
              setError('Choose an image no larger than 10 MB.')
              return
            }
            if (!file.size || !['image/jpeg', 'image/png', 'image/webp'].includes(file.type)) {
              setError('Choose a valid JPEG, PNG or WebP image.')
              return
            }
            setError('')
            setSource(URL.createObjectURL(file))
          }}
        />
        <button
          className="user-picture__shuffle"
          type="button"
          onClick={() => setOptions(pictureChoices())}
        >
          <Shuffle aria-hidden="true" size={16} /> Shuffle avatars
        </button>
      </fieldset>
      {error && <p role="alert">{error}</p>}
      {source && (
        <UserPhotoCrop source={source} onClose={() => setSource(undefined)} onApply={stagePhoto} />
      )}
    </div>
  )
}
