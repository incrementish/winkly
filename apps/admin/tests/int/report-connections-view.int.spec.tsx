import { cleanup, render, screen } from '@testing-library/react'
import type { UIFieldServerProps } from 'payload'
import type { ReactNode } from 'react'
import { afterEach, expect, it, vi } from 'vitest'
import { PersonReportConnections, PrivateReportConnections } from '@/components/ReportConnections'
import { personReportConnections, privateReportConnections } from '@/reportConnections'

vi.mock('next/link', () => ({
  default: ({ children, href }: { children: ReactNode; href: string }) => (
    <a href={href}>{children}</a>
  ),
}))
vi.mock('@/reportConnections', () => ({
  personReportConnections: vi.fn(),
  publicReportConnections: vi.fn(),
  privateReportConnections: vi.fn(),
}))

afterEach(cleanup)

it('distinguishes retained public evidence from unverified private matches', async () => {
  vi.mocked(personReportConnections).mockResolvedValue({
    invalidReferences: false,
    evidence: [
      { kind: 'room', key: 'one', room: 'general', href: '/admin/collections/reports/1' },
      { kind: 'room', key: 'two', room: 'general', href: undefined },
      {
        kind: 'private',
        key: 'three',
        verified: false,
        href: '/admin/collections/member-message-reports?search',
      },
      {
        kind: 'private',
        key: 'four',
        verified: true,
        href: '/admin/collections/member-message-reports/4',
      },
    ],
    related: [{ label: 'Related reports', href: '/admin/collections/person-reports?filter' }],
  })
  const props = {
    id: 1,
    req: { user: { role: 'super-admin' }, payload: { config: { routes: { admin: '/admin' } } } },
  } as unknown as UIFieldServerProps
  render(await PersonReportConnections(props))
  expect(screen.getByRole('link', { name: 'Open moderation case' }).getAttribute('href')).toBe(
    '/admin/moderation-case?type=person&id=1',
  )
  expect(screen.getByRole('link', { name: 'Open retained report' }).getAttribute('href')).toBe(
    '/admin/collections/reports/1',
  )
  expect(screen.getByText(/No matching retained report is available/)).toBeDefined()
  expect(screen.getByRole('link', { name: 'Search possible matching reports' })).toBeDefined()
  expect(
    screen.getByRole('link', { name: 'Open retained private report' }).getAttribute('href'),
  ).toBe('/admin/collections/member-message-reports/4')
  expect(screen.getByText(/cannot verify the reporter/)).toBeDefined()
})

it('links private message reports to the moderation case', async () => {
  vi.mocked(privateReportConnections).mockResolvedValue([])
  const props = {
    id: 1,
    req: { user: { role: 'super-admin' }, payload: { config: { routes: { admin: '/admin' } } } },
  } as unknown as UIFieldServerProps
  render(await PrivateReportConnections(props))
  expect(screen.getByRole('link', { name: 'Open moderation case' }).getAttribute('href')).toBe(
    '/admin/moderation-case?type=private&id=1',
  )
})
