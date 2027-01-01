import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react'
import type { AdminViewServerProps } from 'payload'
import type { ReactNode } from 'react'
import { afterEach, expect, it, vi } from 'vitest'
import { ModerationCase } from '@/components/ModerationCase'
import { PersonModerationForm } from '@/components/PersonModerationForm'
import { getPersonModerationCase } from '@/personModeration'
import { personReportConnections } from '@/reportConnections'

vi.mock('@payloadcms/next/templates', () => ({
  DefaultTemplate: ({ children }: { children: ReactNode }) => <>{children}</>,
}))
vi.mock('@payloadcms/ui', () => ({
  Gutter: ({ children }: { children: ReactNode }) => <>{children}</>,
}))
vi.mock('next/link', () => ({
  default: ({ children, href }: { children: ReactNode; href: string }) => (
    <a href={href}>{children}</a>
  ),
}))
vi.mock('next/navigation', () => ({
  notFound: () => {
    throw new Error('not found')
  },
  useRouter: () => ({ refresh: vi.fn() }),
}))
vi.mock('@/personModeration', () => ({ getPersonModerationCase: vi.fn() }))
vi.mock('@/reportConnections', () => ({ personReportConnections: vi.fn() }))

const createdAt = '2027-01-01T10:00:00.000Z'
const props = {
  initPageResult: {
    req: {
      user: { role: 'super-admin' },
      payload: { config: { routes: { admin: '/admin', api: '/api' } } },
    },
    visibleEntities: { collections: [], globals: [] },
    permissions: {},
  },
  searchParams: { type: 'person', id: '1' },
} as unknown as AdminViewServerProps

afterEach(() => {
  cleanup()
  vi.resetAllMocks()
  vi.unstubAllGlobals()
})

it('shows matched reports and evidence together and submits one confirmed decision', async () => {
  vi.mocked(getPersonModerationCase).mockResolvedValue({
    label: 'Reported person',
    asOf: Date.parse(createdAt),
    ambiguous: false,
    hasStableIdentity: true,
    hashes: [],
    target: { kind: 'member', value: 10 },
    bans: [],
    reports: [
      {
        type: 'person',
        doc: {
          id: 1,
          key: 'person-1',
          reporter: 'reporter',
          target: 'identity',
          nickname: 'Reported person',
          createdAt,
          updatedAt: createdAt,
          reason: 'spam',
          status: 'dismissed',
          note: 'Context',
        },
      },
      {
        type: 'private',
        doc: {
          id: 2,
          key: 'private-2',
          reporter: 20,
          sender: 10,
          sentAt: createdAt,
          createdAt,
          updatedAt: createdAt,
          reason: 'harassment',
          reviewStatus: 'open',
          text: 'Private evidence',
          expiresAt: '2099-01-01T10:00:00.000Z',
        },
      },
    ],
  } as Awaited<ReturnType<typeof getPersonModerationCase>>)
  vi.mocked(personReportConnections).mockResolvedValue({
    invalidReferences: false,
    evidence: [
      {
        kind: 'private',
        key: 'one',
        verified: true,
        href: '/admin/collections/member-message-reports/2',
      },
      {
        kind: 'private',
        key: 'two',
        verified: false,
        href: '/admin/collections/member-message-reports?search',
      },
    ],
    related: [],
  })
  const fetch = vi.fn().mockResolvedValue({ ok: true, json: async () => ({ count: 2 }) })
  vi.stubGlobal('fetch', fetch)
  render(await ModerationCase(props))

  expect(screen.getByText('Context')).toBeDefined()
  expect(screen.getByText('Private evidence')).toBeDefined()
  expect(screen.getByText('Dismissed')).toBeDefined()
  expect(screen.getByRole('link', { name: /view in this case/ }).getAttribute('href')).toBe(
    '#case-report-private-2',
  )
  expect(screen.getByRole('link', { name: /not verified/ })).toBeDefined()
  fireEvent.change(screen.getByRole('combobox', { name: /Decision for all 2 reports/ }), {
    target: { value: 'dismiss' },
  })
  fireEvent.click(screen.getByRole('checkbox', { name: /confirm this decision for all 2 reports/ }))
  fireEvent.click(screen.getByRole('button', { name: 'Apply decision' }))
  await waitFor(() => expect(fetch).toHaveBeenCalledOnce())
  expect(JSON.parse(fetch.mock.calls[0][1].body)).toMatchObject({
    action: 'dismiss',
    confirmed: true,
    reports: [
      { type: 'person', id: 1, updatedAt: createdAt },
      { type: 'private', id: 2, updatedAt: createdAt },
    ],
  })
})

it('blocks shared decisions when matching identities conflict', async () => {
  vi.mocked(getPersonModerationCase).mockResolvedValue({
    label: 'Person',
    asOf: Date.parse(createdAt),
    ambiguous: true,
    hasStableIdentity: true,
    hashes: [],
    target: null,
    bans: [],
    reports: [],
  })
  render(await ModerationCase(props))
  expect(screen.getByRole('alert').textContent).toContain('more than one member')
  expect(screen.queryByRole('button', { name: 'Apply decision' })).toBeNull()
})

it('preserves the existing ban reason and asks before shortening it', () => {
  render(
    <PersonModerationForm
      type="public"
      id={1}
      apiRoute="/api"
      asOf={Date.parse(createdAt)}
      reports={[{ type: 'public', id: 1, updatedAt: createdAt }]}
      bans={[
        {
          id: 7,
          updatedAt: createdAt,
          expiresAt: null,
          reason: 'Existing reason',
          identifierHash: 'hash',
          memberId: null,
        },
      ]}
      target={{ kind: 'identifier', value: 'hash' }}
      hashes={['hash']}
      memberBansEnabled={false}
    />,
  )
  fireEvent.change(screen.getByRole('combobox', { name: /Decision for all/ }), {
    target: { value: 'ban' },
  })
  fireEvent.change(screen.getByRole('combobox', { name: 'Existing ban' }), {
    target: { value: '7' },
  })
  fireEvent.click(screen.getByRole('radio', { name: /Update its duration/ }))
  expect((screen.getByRole('textbox', { name: /Reason/ }) as HTMLTextAreaElement).value).toBe(
    'Existing reason',
  )
  fireEvent.click(screen.getByRole('checkbox', { name: /confirm this decision/ }))
  const submit = screen.getByRole('button', { name: 'Apply decision' }) as HTMLButtonElement
  expect(submit.disabled).toBe(true)
  fireEvent.click(screen.getByRole('checkbox', { name: /shortens the existing ban/ }))
  expect(submit.disabled).toBe(false)
  fireEvent.change(screen.getByRole('spinbutton', { name: 'Days' }), { target: { value: '2' } })
  expect(submit.disabled).toBe(true)
})
