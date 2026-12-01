import type { FieldServerComponent, DefaultServerCellComponentProps } from 'payload'
import Link from 'next/link'
import { PROFILE_PHOTO_KEY_PATTERN, profilePhotoSrcSet } from '../../../../shared/profilePhotos.mjs'
import { env } from '../env'

function Preview({ photoKey, small = false }: { photoKey: unknown; small?: boolean }) {
  if (typeof photoKey !== 'string' || !PROFILE_PHOTO_KEY_PATTERN.test(photoKey)) return null
  if (!env.PROFILE_PHOTOS_API_URL)
    return <p>Configure PROFILE_PHOTOS_API_URL to preview uploaded photos.</p>
  const src = new URL(`/profile-photos/${photoKey}`, env.PROFILE_PHOTOS_API_URL).href
  return (
    // eslint-disable-next-line @next/next/no-img-element
    <img
      src={src}
      srcSet={profilePhotoSrcSet(src)}
      sizes={small ? '64px' : '(max-width: 300px) 100vw, 300px'}
      alt="Uploaded profile photo"
      width={small ? 64 : 300}
      height={small ? 64 : 300}
      loading="lazy"
      style={{ objectFit: 'cover', maxWidth: '100%' }}
    />
  )
}

export const ProfilePhotoField: FieldServerComponent = ({ data }) => <Preview photoKey={data.key} />
export function ProfilePhotoCell({ rowData }: DefaultServerCellComponentProps) {
  return (
    <Link href={`/admin/collections/profile-photos/${rowData.id}`}>
      <Preview photoKey={rowData.key} small />
      {rowData.key}
    </Link>
  )
}
