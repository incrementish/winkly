import { parse } from 'dotenv'
import { readFileSync } from 'node:fs'
import { fileURLToPath } from 'node:url'

export function assertLocalSeedTarget(
  databaseURL: string | undefined,
  nodeEnv: string | undefined,
  rootSettings: Record<string, string>,
) {
  if (nodeEnv === 'production') throw new Error('Local sample data cannot run in production.')
  if (!databaseURL || !rootSettings.LOCAL_ADMIN_DATABASE_URL)
    throw new Error('A configured LOCAL_ADMIN_DATABASE_URL is required for local sample data.')

  const target = new URL(databaseURL)
  const configured = new URL(rootSettings.LOCAL_ADMIN_DATABASE_URL)
  if (
    !['postgres:', 'postgresql:'].includes(target.protocol) ||
    !['localhost', '127.0.0.1', '[::1]'].includes(target.hostname) ||
    target.search ||
    target.hash ||
    target.href !== configured.href
  )
    throw new Error(
      'Local sample data requires the configured loopback database without URL options.',
    )

  const productionURL = rootSettings.PROD_ADMIN_DATABASE_URL
  if (productionURL) {
    const production = new URL(productionURL)
    if (
      production.hostname === target.hostname &&
      (production.port || '5432') === (target.port || '5432') &&
      production.pathname === target.pathname
    )
      throw new Error(
        'Local and production databases are configured identically; refusing to seed.',
      )
  }
}

export function assertConfiguredLocalSeedTarget() {
  const rootEnv = fileURLToPath(new URL('../../../../.env', import.meta.url))
  assertLocalSeedTarget(
    process.env.DATABASE_URL,
    process.env.NODE_ENV,
    parse(readFileSync(rootEnv)),
  )
}
