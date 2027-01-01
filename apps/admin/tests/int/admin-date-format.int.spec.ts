// @vitest-environment node
import { initI18n } from '@payloadcms/translations'
import { formatDate } from '@payloadcms/ui/shared'
import { expect, it } from 'vitest'
import config from '@/payload.config'

it('formats CMS timestamps in 24-hour time', async () => {
  const { admin, i18n: options } = await config
  const i18n = await initI18n({ config: options, context: 'api', language: 'en' })

  for (const [date, expected] of [
    ['2027-01-01T00:05:00Z', 'January 1st 2027, 00:05'],
    ['2027-01-01T12:05:00Z', 'January 1st 2027, 12:05'],
    ['2027-01-01T23:05:00Z', 'January 1st 2027, 23:05'],
  ]) {
    expect(formatDate({ date, i18n, pattern: admin.dateFormat, timezone: 'UTC' })).toBe(expected)
  }
})
