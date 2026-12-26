import 'dotenv/config'
import { getPayload } from 'payload'

import config from '../payload.config'
import { seedPrototypeRooms } from './prototypeRooms'

async function main() {
  const payload = await getPayload({ config })
  await seedPrototypeRooms(payload)
  process.exit(0)
}

main().catch((error) => {
  console.error(error)
  process.exit(1)
})
