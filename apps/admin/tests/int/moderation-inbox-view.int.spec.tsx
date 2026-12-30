import { render, screen } from '@testing-library/react'
import type { AdminViewServerProps } from 'payload'
import type { ReactNode } from 'react'
import { beforeEach, expect, it, vi } from 'vitest'
import { ModerationInbox } from '@/components/ModerationInbox'
import { getModerationInbox } from '@/moderationInbox'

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
}))
vi.mock('@/moderationInbox', async (importOriginal) => ({
  ...(await importOriginal<typeof import('@/moderationInbox')>()),
  getModerationInbox: vi.fn(),
}))

const props = {
  initPageResult: {
    req: { user: { role: 'super-admin' }, payload: { config: { routes: { admin: '/admin' } } } },
    visibleEntities: { collections: [], globals: [] },
    permissions: {},
  },
  searchParams: {},
} as unknown as AdminViewServerProps

beforeEach(() => {
  vi.mocked(getModerationInbox).mockReset()
})

it('shows filters, report links and a link to older results', async () => {
  vi.mocked(getModerationInbox).mockResolvedValue({
    items: [
      {
        id: 12,
        type: 'private',
        createdAt: '2026-01-01T00:00:00.000Z',
        subject: 'Member #2',
        reason: 'spam',
        status: 'No review status',
      },
    ],
    next: { id: 12, type: 'private', date: '2026-01-01T00:00:00.000Z' },
  })
  render(await ModerationInbox(props))
  expect(screen.getByRole('combobox', { name: 'Report type' })).toBeDefined()
  expect(screen.getByRole('combobox', { name: 'Status' })).toBeDefined()
  expect(screen.getByRole('link', { name: 'Member #2' }).getAttribute('href')).toBe(
    '/admin/collections/member-message-reports/12',
  )
  expect(screen.getByText('No review status')).toBeDefined()
  expect(screen.getByRole('link', { name: /Older reports/ }).getAttribute('href')).toContain(
    'beforeId=12',
  )
})

it('does not query reports for an unauthorized visitor', async () => {
  const unauthorized = {
    ...props,
    initPageResult: { ...props.initPageResult, req: { ...props.initPageResult.req, user: null } },
  }
  await expect(ModerationInbox(unauthorized)).rejects.toThrow('not found')
  expect(getModerationInbox).not.toHaveBeenCalled()
})
