import { beforeEach, describe, expect, it, vi } from 'vitest'
import { BasePayload, type PayloadRequest } from 'payload'
import { ProfilePhotos } from '../../src/collections/ProfilePhotos'

const remove = vi.hoisted(() => vi.fn())
const removeLocal = vi.hoisted(() => vi.fn())
vi.mock('../../src/env', () => ({ env: {} }))
vi.mock('../../../../shared/localSamplePhotos.mjs', async (importOriginal) => ({
  ...(await importOriginal<typeof import('../../../../shared/localSamplePhotos.mjs')>()),
  deleteLocalSamplePhoto: removeLocal,
}))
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
  it('requires exactly one member or staff owner', async () => {
    const validate = ProfilePhotos.hooks!.beforeValidate![0]!
    const args = { req, operation: 'create', context: {} } as Parameters<typeof validate>[0]
    await expect(async () => validate({ ...args, data: {} })).rejects.toThrow('exactly one owner')
    await expect(async () =>
      validate({ ...args, data: { owner: 5, staffOwner: 5 } }),
    ).rejects.toThrow('exactly one owner')
    expect(await validate({ ...args, data: { owner: 5 } })).toEqual({ owner: 5 })
    expect(await validate({ ...args, data: { staffOwner: 5 } })).toEqual({ staffOwner: 5 })
  })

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

  it('clears a staff photo from the staff account, not a member with the same id', async () => {
    findByID.mockReset()
    findByID.mockResolvedValueOnce({ id: 10, key, staffOwner: 5 })
    findByID.mockResolvedValueOnce({ id: 5, picture: `photo:${key}` })
    await deletePhoto()
    expect(update).toHaveBeenCalledWith(
      expect.objectContaining({
        collection: 'admins',
        id: 5,
        data: { picture: null },
        context: { skipProfilePhotoCleanup: true },
      }),
    )
  })

  it('deletes local sample photos without touching R2', async () => {
    findByID.mockReset()
    const sampleKey = 'c05a5a6ec05a5a6ec05a5a6e00000001.webp'
    findByID.mockResolvedValueOnce({ id: 10, key: sampleKey, owner: 5 })
    findByID.mockResolvedValueOnce({ id: 5, picture: `photo:${sampleKey}` })
    await deletePhoto()
    expect(removeLocal).toHaveBeenCalledWith(sampleKey)
    expect(remove).not.toHaveBeenCalled()
    expect(update).toHaveBeenCalledWith(expect.objectContaining({ data: { picture: null } }))
  })

  it.each(['moderator', undefined])('does not grant panel photo access to %s', async (role) => {
    for (const access of [ProfilePhotos.access!.read!, ProfilePhotos.access!.delete!]) {
      expect(
        await access({ req: { user: role ? { role } : null } } as Parameters<typeof access>[0]),
      ).toBe(false)
    }
  })
})
