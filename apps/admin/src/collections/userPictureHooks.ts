import { APIError, type CollectionAfterChangeHook, type CollectionBeforeChangeHook } from 'payload'
import { parseCookies } from 'payload/shared'
import {
  PROFILE_PHOTO_MAX_UPLOAD_BYTES,
  profilePhotoKey,
} from '../../../../shared/profilePhotos.mjs'
import { env } from '../env'

const generatedPicture = /^(lorelei|pixel-art|critters|thumbs):[a-z0-9]{6,16}$/
const dataPrefix = 'data:image/webp;base64,'

export const stagePicture =
  (collection: 'users' | 'admins'): CollectionBeforeChangeHook =>
  async ({ data, originalDoc, req, operation }) => {
    if (
      operation !== 'update' ||
      (collection === 'users' && req.user?.role !== 'super-admin') ||
      data.picture === undefined
    )
      return data
    const picture: unknown = data.picture
    if (picture === originalDoc?.picture || picture === null) return data
    if (typeof picture !== 'string') throw new APIError('Invalid picture.', 400)
    if (generatedPicture.test(picture)) return data

    const key = profilePhotoKey(picture)
    if (key) {
      const photos = await req.payload.find({
        collection: 'profile-photos',
        where: {
          and: [
            { key: { equals: key } },
            { [collection === 'users' ? 'owner' : 'staffOwner']: { equals: originalDoc.id } },
          ],
        },
        limit: 1,
        depth: 0,
        req,
      })
      if (photos.totalDocs === 1) return data
      throw new APIError('The selected photo does not belong to this user.', 400)
    }

    if (req.user?.role !== 'super-admin') throw new APIError('Invalid picture.', 400)
    const encoded = picture.startsWith(dataPrefix) ? picture.slice(dataPrefix.length) : ''
    if (
      !encoded ||
      encoded.length > Math.ceil(PROFILE_PHOTO_MAX_UPLOAD_BYTES / 3) * 4 ||
      !/^[A-Za-z0-9+/]+={0,2}$/.test(encoded)
    )
      throw new APIError('Invalid profile photo.', 400)
    const bytes = Buffer.from(encoded, 'base64')
    if (!bytes.length || bytes.length > PROFILE_PHOTO_MAX_UPLOAD_BYTES)
      throw new APIError('Invalid profile photo.', 400)
    if (!env.PROFILE_PHOTOS_API_URL)
      throw new APIError('Profile-photo storage is not configured.', 503)
    const token = parseCookies(req.headers).get(`${req.payload.config.cookiePrefix}-token`)
    if (!token) throw new APIError('Your admin session has expired. Please sign in again.', 401)

    let response: Response
    try {
      response = await fetch(
        new URL(`/admin/${collection}/${originalDoc.id}/photo`, env.PROFILE_PHOTOS_API_URL),
        {
          method: 'POST',
          headers: { Authorization: `JWT ${token}`, 'Content-Type': 'image/webp' },
          body: bytes,
          signal: AbortSignal.timeout(30_000),
          redirect: 'error',
        },
      )
    } catch (error) {
      req.payload.logger.error({ err: error }, 'Failed to stage profile photo')
      throw new APIError('Could not upload the profile photo. Please try again.', 503)
    }
    if (!response.ok) {
      if (response.status === 409) throw new APIError('Profile-photo storage is full.', 409)
      if (response.status === 400) throw new APIError('Invalid profile photo.', 400)
      throw new APIError('Could not upload the profile photo. Please try again.', 503)
    }
    const result: unknown = await response.json()
    if (
      !result ||
      typeof result !== 'object' ||
      !('picture' in result) ||
      !profilePhotoKey(result.picture)
    )
      throw new APIError('Photo service returned an invalid response.', 503)
    return { ...data, picture: result.picture }
  }

export const removePreviousPhoto =
  (collection: 'users' | 'admins'): CollectionAfterChangeHook =>
  async ({ doc, previousDoc, req, operation, context }) => {
    if (
      operation !== 'update' ||
      (req.user?.role !== 'super-admin' &&
        !(collection === 'admins' && ['service', 'moderator'].includes(req.user?.role ?? ''))) ||
      context.skipProfilePhotoCleanup ||
      doc.picture === previousDoc?.picture
    )
      return doc
    const key = profilePhotoKey(previousDoc?.picture)
    if (!key) return doc
    const result = await req.payload.delete({
      collection: 'profile-photos',
      where: {
        and: [
          { key: { equals: key } },
          { [collection === 'users' ? 'owner' : 'staffOwner']: { equals: doc.id } },
        ],
      },
      req,
    })
    if (result.errors.length)
      throw new APIError('Could not delete the previous profile photo.', 503)
    return doc
  }

export const stageUserPicture = stagePicture('users')
export const removePreviousUserPhoto = removePreviousPhoto('users')
