import { beforeEach, describe, expect, it, vi } from 'vitest'
import type { Payload } from 'payload'
import { ensureSampleMember } from '@/seed/localSampleMembers'

const find = vi.fn()
const create = vi.fn()
const update = vi.fn()
const payload = { find, create, update } as unknown as Payload

beforeEach(() => {
  vi.resetAllMocks()
})

describe('local sample member providers', () => {
  it.each([
    [0, 'google'],
    [1, 'facebook'],
    [2, 'discord'],
  ])('creates sample member %i with the %s provider', async (index, provider) => {
    find.mockResolvedValue({ docs: [] })
    await ensureSampleMember(payload, index, 'Sample')
    const providerUserId = `local-sample-member-${index + 1}`
    expect(create).toHaveBeenCalledWith(
      expect.objectContaining({
        collection: 'users',
        data: expect.objectContaining({
          provider,
          providerUserId,
          identity: `${provider}:${providerUserId}`,
        }),
      }),
    )
  })

  it('updates only the provider identity of an existing legacy sample account', async () => {
    find.mockResolvedValue({
      docs: [
        {
          id: 17,
          identity: 'local-sample:member:1',
          provider: 'local-sample',
          providerUserId: '1',
        },
      ],
    })
    await ensureSampleMember(payload, 0, 'Sample')
    expect(update).toHaveBeenCalledWith({
      collection: 'users',
      id: 17,
      data: {
        identity: 'google:local-sample-member-1',
        provider: 'google',
        providerUserId: 'local-sample-member-1',
      },
    })
    expect(create).not.toHaveBeenCalled()
  })

  it('leaves migrated accounts untouched and rejects conflicting identities', async () => {
    const member = {
      id: 17,
      identity: 'google:local-sample-member-1',
      provider: 'google',
      providerUserId: 'local-sample-member-1',
    }
    find.mockResolvedValueOnce({ docs: [member] }).mockResolvedValueOnce({ docs: [member, member] })
    await expect(ensureSampleMember(payload, 0, 'Sample')).resolves.toBe(member)
    await expect(ensureSampleMember(payload, 0, 'Sample')).rejects.toThrow('Both old and new')
    expect(update).not.toHaveBeenCalled()
    expect(create).not.toHaveBeenCalled()
  })
})
