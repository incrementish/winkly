import { beforeEach, describe, expect, it, vi } from 'vitest'
import type { PayloadRequest } from 'payload'
import { ProfileGalleries } from '@/collections/ProfileGalleries'
import { StaffProfiles } from '@/collections/StaffProfiles'
import { galleryModerationEndpoint } from '@/galleryModeration'

vi.mock('@/env', () => ({ env: {} }))
vi.mock('../../../../shared/profilePhotoStorage.mjs', () => ({
  profilePhotoStorage: () => undefined,
}))

const findByID = vi.fn()
const update = vi.fn()

function request(role: string | undefined, body: unknown) {
  return {
    user: role ? { role } : null,
    json: vi.fn().mockResolvedValue(body),
    payload: { findByID, update },
  } as unknown as PayloadRequest
}

beforeEach(() => {
  vi.resetAllMocks()
  update.mockResolvedValue({})
})

describe('gallery moderation', () => {
  it('exposes galleries only to service and super-admin CMS roles', async () => {
    for (const collection of [ProfileGalleries, StaffProfiles]) {
      for (const access of [
        collection.access!.read!,
        collection.access!.update!,
        collection.access!.delete!,
      ]) {
        expect(
          await access({ req: { user: { role: 'super-admin' } } } as Parameters<typeof access>[0]),
        ).toBe(true)
        expect(
          await access({ req: { user: { role: 'service' } } } as Parameters<typeof access>[0]),
        ).toBe(true)
        expect(
          await access({ req: { user: { role: 'moderator' } } } as Parameters<typeof access>[0]),
        ).toBe(false)
      }
    }
  })

  it('rejects gallery removal by non-super-admin users', async () => {
    const response = await galleryModerationEndpoint.handler!(
      request('moderator', {}) as PayloadRequest,
    )
    expect(response.status).toBe(403)
  })

  it('removes one member image and invalidates the member gallery revision', async () => {
    findByID.mockResolvedValue({
      id: 12,
      revision: 'old',
      images: ['r2:' + 'a'.repeat(32), 'r2:' + 'b'.repeat(32)],
    })
    const response = await galleryModerationEndpoint.handler!(
      request('super-admin', {
        collection: 'profile-galleries',
        id: 12,
        image: 'r2:' + 'a'.repeat(32),
      }) as PayloadRequest,
    )
    expect(response.status).toBe(200)
    expect(update).toHaveBeenCalledWith(
      expect.objectContaining({
        collection: 'profile-galleries',
        id: 12,
        data: {
          images: ['r2:' + 'b'.repeat(32)],
          revision: expect.any(String),
        },
      }),
    )
  })

  it('removes one staff image and invalidates the staff gallery revision', async () => {
    findByID.mockResolvedValue({
      id: 7,
      galleryRevision: 'old',
      gallery: ['r2:' + 'c'.repeat(32)],
    })
    const response = await galleryModerationEndpoint.handler!(
      request('super-admin', {
        collection: 'staff-profiles',
        id: 7,
        image: 'r2:' + 'c'.repeat(32),
      }) as PayloadRequest,
    )
    expect(response.status).toBe(200)
    expect(update).toHaveBeenCalledWith(
      expect.objectContaining({
        collection: 'staff-profiles',
        id: 7,
        data: {
          gallery: [],
          galleryRevision: expect.any(String),
        },
      }),
    )
  })
})
