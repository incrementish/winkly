import type { CollectionAfterChangeHook, CollectionAfterDeleteHook } from 'payload'
import { GALLERY_ID_PATTERN } from '../../../../shared/profilePhotos.mjs'
import {
  deleteGalleryImages,
  profilePhotoStorage,
} from '../../../../shared/profilePhotoStorage.mjs'
import { env } from '../env'

const storedIds = (value: unknown): string[] =>
  Array.isArray(value)
    ? value.filter(
        (item): item is string => typeof item === 'string' && GALLERY_ID_PATTERN.test(item),
      )
    : []

// A failure leaves an unused object behind; it must not undo the save or keep an account from being deleted.
async function remove(ids: string[], log: (message: string) => void) {
  if (!ids.length) return
  try {
    const storage = profilePhotoStorage(env)
    if (!storage) throw new Error('Profile-photo storage is not configured.')
    await deleteGalleryImages(storage, ids)
  } catch (error) {
    log(`Failed to remove gallery images ${ids.join(', ')} from R2: ${String(error)}`)
  }
}

export const removeReplacedGalleryImages =
  (field: string): CollectionAfterChangeHook =>
  async ({ doc, previousDoc, req }) => {
    const kept = new Set(storedIds(doc[field]))
    await remove(
      storedIds(previousDoc?.[field]).filter((id) => !kept.has(id)),
      (message) => req.payload.logger.error(message),
    )
    return doc
  }

export const removeGalleryImages =
  (field: string): CollectionAfterDeleteHook =>
  async ({ doc, req }) => {
    await remove(storedIds(doc[field]), (message) => req.payload.logger.error(message))
    return doc
  }
