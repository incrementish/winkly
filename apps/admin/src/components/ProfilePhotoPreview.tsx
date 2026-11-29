import type { FieldServerComponent, DefaultServerCellComponentProps } from 'payload'
import Link from 'next/link'
import Image from 'next/image'
import { PROFILE_PHOTO_KEY_PATTERN } from '../../../../shared/profilePhotos.mjs'
import { env } from '../env'

function Preview({ photoKey, small = false }: { photoKey: unknown; small?: boolean }) {
  if (typeof photoKey !== 'string' || !PROFILE_PHOTO_KEY_PATTERN.test(photoKey)) return null
  if (!env.PROFILE_PHOTOS_API_URL)
    return <p>Configure PROFILE_PHOTOS_API_URL to preview uploaded photos.</p>
  const src = new URL(`/profile-photos/${photoKey}`, env.PROFILE_PHOTOS_API_URL).href
  return (
    <Image
      src={src}
      alt="Uploaded profile photo"
      width={small ? 64 : 300}
      height={small ? 64 : 300}
      loading="lazy"
      unoptimized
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
