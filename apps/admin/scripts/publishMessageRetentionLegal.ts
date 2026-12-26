import 'dotenv/config'
import { getPayload } from 'payload'
import config from '../src/payload.config'
import { publishMessageRetentionLegal } from '../src/publishMessageRetentionLegal'

if (process.env.NODE_ENV === 'production')
  throw new Error('Run this publisher outside production mode to prevent automatic migrations')

process.env.PAYLOAD_MIGRATING = 'true'

async function main() {
  const payload = await getPayload({ config })
  try {
    await publishMessageRetentionLegal(payload)
    payload.logger.info('Published updated message-retention disclosures.')
  } finally {
    await payload.destroy()
  }
}

main().then(
  () => process.exit(0),
  (error: unknown) => {
    console.error(error)
    process.exit(1)
  },
)
