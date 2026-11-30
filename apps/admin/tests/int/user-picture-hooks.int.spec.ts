import { beforeEach, describe, expect, it, vi } from 'vitest'
import type { PayloadRequest } from 'payload'

vi.mock('../../src/env', () => ({ env: { PROFILE_PHOTOS_API_URL: 'https://photos.example.test' } }))
import {
  removePreviousPhoto,
  removePreviousUserPhoto,
  stagePicture,
  stageUserPicture,
} from '../../src/collections/userPictureHooks'

const key = `${'a'.repeat(32)}.webp`
const find = vi.fn()
const remove = vi.fn()
const req = new Request('https://admin.example.test', {
  headers: { Cookie: 'payload-token=test-token' },
}) as PayloadRequest
Object.assign(req, {
  user: { role: 'super-admin' },
  payload: {
    config: { cookiePrefix: 'payload' },
    find,
    delete: remove,
    logger: { error: vi.fn() },
  },
})
const stage = (picture: string | null, oldPicture: string | null = null) =>
  stageUserPicture({
    collection: {} as Parameters<typeof stageUserPicture>[0]['collection'],
    context: {},
    data: { picture },
    originalDoc: { id: 5, picture: oldPicture },
    operation: 'update',
    req,
  })
const cleanup = (picture: string | null, oldPicture: string | null) =>
  removePreviousUserPhoto({
    doc: { id: 5, picture },
    previousDoc: { id: 5, picture: oldPicture },
    operation: 'update',
    context: {},
    req,
  } as Parameters<typeof removePreviousUserPhoto>[0])

beforeEach(() => {
  vi.restoreAllMocks()
  find.mockReset()
  remove.mockReset().mockResolvedValue({ docs: [], errors: [] })
})

describe('saved member picture', () => {
  it('stages a cropped upload only when the document is saved', async () => {
    const fetch = vi
      .spyOn(globalThis, 'fetch')
      .mockResolvedValue(Response.json({ picture: `photo:${key}` }))
    expect(await stage('data:image/webp;base64,Y3JvcHBlZA==')).toEqual({ picture: `photo:${key}` })
    expect(fetch).toHaveBeenCalledWith(
      new URL('https://photos.example.test/admin/users/5/photo'),
      expect.objectContaining({
        headers: { Authorization: 'JWT test-token', 'Content-Type': 'image/webp' },
      }),
    )
  })

  it('rejects selecting another member’s photo and surfaces upload errors', async () => {
    find.mockResolvedValue({ totalDocs: 0 })
    await expect(stage(`photo:${key}`)).rejects.toThrow('does not belong')
    vi.spyOn(globalThis, 'fetch').mockResolvedValue(
      Response.json({ error: 'photo_storage_full' }, { status: 409 }),
    )
    await expect(stage('data:image/webp;base64,Y3JvcHBlZA==')).rejects.toThrow('storage is full')
  })

  it('deletes the previous photo only after a changed picture is saved', async () => {
    await cleanup(`photo:${key}`, `photo:${key}`)
    expect(remove).not.toHaveBeenCalled()
    await cleanup(null, `photo:${key}`)
    expect(remove).toHaveBeenCalledWith(
      expect.objectContaining({
        collection: 'profile-photos',
        where: { and: [{ key: { equals: key } }, { owner: { equals: 5 } }] },
      }),
    )
    remove.mockResolvedValue({ errors: [{ message: 'unavailable' }] })
    await expect(cleanup(null, `photo:${key}`)).rejects.toThrow('Could not delete')
  })

  it('uses staff ownership and the staff upload endpoint for admin pictures', async () => {
    find.mockResolvedValue({ totalDocs: 0 })
    const hook = stagePicture('admins')
    const args = {
      collection: {} as Parameters<typeof hook>[0]['collection'],
      context: {},
      data: { picture: `photo:${key}` },
      originalDoc: { id: 5, picture: null },
      operation: 'update' as const,
      req,
    }
    await expect(hook(args)).rejects.toThrow('does not belong')
    expect(find).toHaveBeenCalledWith(
      expect.objectContaining({
        where: { and: [{ key: { equals: key } }, { staffOwner: { equals: 5 } }] },
      }),
    )
    const fetch = vi
      .spyOn(globalThis, 'fetch')
      .mockResolvedValue(Response.json({ picture: `photo:${key}` }))
    await hook({ ...args, data: { picture: 'data:image/webp;base64,Y3JvcHBlZA==' } })
    expect(fetch).toHaveBeenCalledWith(
      new URL('https://photos.example.test/admin/admins/5/photo'),
      expect.anything(),
    )
    await removePreviousPhoto('admins')({
      doc: { id: 5, picture: 'lorelei:abc12345' },
      previousDoc: { id: 5, picture: `photo:${key}` },
      operation: 'update',
      context: {},
      req,
    } as Parameters<ReturnType<typeof removePreviousPhoto>>[0])
    expect(remove).toHaveBeenCalledWith(
      expect.objectContaining({
        where: { and: [{ key: { equals: key } }, { staffOwner: { equals: 5 } }] },
      }),
    )
  })
})
