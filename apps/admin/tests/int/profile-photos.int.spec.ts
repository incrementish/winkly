import { beforeEach, describe, expect, it, vi } from 'vitest'
import { BasePayload, type PayloadRequest } from 'payload'
import { ProfilePhotos } from '../../src/collections/ProfilePhotos'

const remove = vi.hoisted(() => vi.fn())
vi.mock('../../src/env', () => ({ env: {} }))
vi.mock('../../../../shared/profilePhotoStorage.mjs', () => ({
  profilePhotoStorage: () => ({ bucket: 'photos', client: {} }),
  deleteProfilePhotoObject: remove,
}))

const key = `${'a'.repeat(32)}.webp`
const findByID = vi.fn()
const update = vi.fn()
const hook = ProfilePhotos.hooks!.beforeDelete![0]!
const payload = new BasePayload()
Object.assign(payload, { findByID, update })
const req = { payload } as PayloadRequest
const deletePhoto = () =>
  hook({
    id: 10,
    context: {},
    req,
  } as Parameters<typeof hook>[0])

beforeEach(() => {
  vi.resetAllMocks()
  findByID.mockResolvedValueOnce({ id: 10, key, owner: 5 })
})

describe('profile-photo moderation', () => {
  it('removes storage and clears only a matching selected picture', async () => {
    findByID.mockResolvedValueOnce({ id: 5, picture: `photo:${key}` })
    await deletePhoto()
    expect(remove).toHaveBeenCalledWith(expect.objectContaining({ bucket: 'photos' }), key)
    expect(update).toHaveBeenCalledWith(
      expect.objectContaining({
        collection: 'users',
        id: 5,
        data: { picture: null },
      }),
    )
  })

  it('does not clear another selected picture and surfaces storage deletion failures', async () => {
    findByID.mockResolvedValueOnce({ id: 5, picture: 'lorelei:abc12345' })
    await deletePhoto()
    expect(update).not.toHaveBeenCalled()
    findByID.mockResolvedValueOnce({ id: 10, key, owner: 5 })
    remove.mockRejectedValueOnce(new Error('Storage unavailable'))
    await expect(deletePhoto()).rejects.toThrow('Storage unavailable')
  })

  it.each(['moderator', undefined])('does not grant panel photo access to %s', async (role) => {
    for (const access of [ProfilePhotos.access!.read!, ProfilePhotos.access!.delete!]) {
      expect(
        await access({ req: { user: role ? { role } : null } } as Parameters<typeof access>[0]),
      ).toBe(false)
    }
  })
})
