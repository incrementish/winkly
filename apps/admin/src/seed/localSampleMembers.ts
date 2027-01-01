import type { Payload } from 'payload'

const providers = ['google', 'facebook', 'discord'] as const

export async function ensureSampleMember(payload: Payload, index: number, name: string) {
  const number = index + 1
  const provider = providers[index % providers.length]
  const providerUserId = `local-sample-member-${number}`
  const identity = `${provider}:${providerUserId}`
  const oldIdentity = `local-sample:member:${number}`
  const found = await payload.find({
    collection: 'users',
    where: { or: [{ identity: { equals: identity } }, { identity: { equals: oldIdentity } }] },
    depth: 0,
    limit: 2,
  })
  if (found.docs.length > 1)
    throw new Error(`Both old and new sample identities exist for member ${number}.`)

  const member = found.docs[0]
  if (!member) {
    return payload.create({
      collection: 'users',
      data: {
        identity,
        provider,
        providerUserId,
        nickname: `LocalSample${number}`,
        nicknameKey: `localsample${number}`,
        displayName: `${name} (sample)`,
        email: `member${number}@example.test`,
        avatar: ['male', 'female', 'other'][index % 3] as 'male' | 'female' | 'other',
        picture: index % 4 === 0 ? null : `lorelei:sample${String(number).padStart(4, '0')}`,
        ...(index % 2 === 0 && {
          bio: 'Local sample profile for testing the CMS.',
          interests: ['Music', 'Travel'],
          languages: ['English'],
          cityRegion: 'Copenhagen',
        }),
      },
    })
  }
  if (member.identity === oldIdentity) {
    if (member.provider !== 'local-sample' || member.providerUserId !== String(number))
      throw new Error(`The old sample identity for member ${number} is already in use.`)
    return payload.update({
      collection: 'users',
      id: member.id,
      data: { identity, provider, providerUserId },
    })
  }
  if (member.provider !== provider || member.providerUserId !== providerUserId)
    throw new Error(`The sample identity for member ${number} is already in use.`)
  return member
}
