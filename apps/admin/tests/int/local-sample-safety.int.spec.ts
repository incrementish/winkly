import { describe, expect, it } from 'vitest'
import { assertLocalSeedTarget } from '@/seed/localSafety'

const local = 'postgres://sample:password@127.0.0.1:5432/chatter'
const settings = { LOCAL_ADMIN_DATABASE_URL: local }

describe('local sample seed safety', () => {
  it('accepts only the explicitly configured loopback database', () => {
    expect(() => assertLocalSeedTarget(local, 'development', settings)).not.toThrow()
    expect(() => assertLocalSeedTarget(local, 'production', settings)).toThrow()
    expect(() =>
      assertLocalSeedTarget('postgres://sample:password@remote:5432/chatter', undefined, settings),
    ).toThrow()
    expect(() => assertLocalSeedTarget(`${local}?host=remote`, undefined, settings)).toThrow()
    expect(() => assertLocalSeedTarget(local, undefined, {})).toThrow()
    expect(() =>
      assertLocalSeedTarget(local, undefined, {
        ...settings,
        PROD_ADMIN_DATABASE_URL: 'postgres://other:other@127.0.0.1:5432/chatter',
      }),
    ).toThrow()
  })
})
