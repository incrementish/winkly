import { cleanup, render, screen } from '@testing-library/react'
import { getGlobalData } from '@payloadcms/ui/shared'
import type { WidgetServerProps } from 'payload'
import type { ReactNode } from 'react'
import { afterEach, beforeEach, expect, it, vi } from 'vitest'
import { DashboardCards } from '@/components/DashboardCards'
import { getModerationCounts } from '@/moderationInbox'

vi.mock('@payloadcms/ui', () => ({
  Button: ({ 'aria-label': label, to }: { 'aria-label': string; to: string }) => (
    <a aria-label={label} href={to} />
  ),
  Locked: () => <span>Locked</span>,
}))
vi.mock('@payloadcms/ui/shared', async (importOriginal) => ({
  ...(await importOriginal<typeof import('@payloadcms/ui/shared')>()),
  getGlobalData: vi.fn().mockResolvedValue([]),
}))
vi.mock('next/link', () => ({
  default: ({ children, href }: { children: ReactNode; href: string }) => (
    <a href={href}>{children}</a>
  ),
}))
vi.mock('@/moderationInbox', () => ({ getModerationCounts: vi.fn() }))

const collection = (slug: string, label: string, group: string, hidden = false) => ({
  slug,
  labels: { plural: label },
  admin: { group, hidden },
})

const props = {
  req: {
    user: { id: 1, role: 'super-admin' },
    i18n: { language: 'en', fallbackLanguage: 'en', t: (key: string) => key },
    payload: {
      config: {
        routes: { admin: '/admin' },
        collections: [
          collection('public-rooms', 'Public Rooms', 'Rooms'),
          collection('users', 'Members', 'Members & media'),
          collection('bans', 'Bans', 'Moderation records'),
          collection('hidden', 'Hidden', 'Members & media', true),
        ],
        globals: [{ slug: 'legal', label: 'Terms and privacy', admin: { group: 'Site content' } }],
      },
    },
  },
  permissions: {
    collections: {
      'public-rooms': { read: true, create: true },
      users: { read: true, create: false },
      bans: { read: true },
      hidden: { read: true },
    },
    globals: { legal: { read: true } },
  },
} as unknown as WidgetServerProps

beforeEach(() => {
  vi.mocked(getModerationCounts).mockReset()
  vi.mocked(getModerationCounts).mockResolvedValue({ all: 8, needs: 3, bans: 1 })
})
afterEach(cleanup)

it('shows descriptions, permitted create actions and a unified moderation card', async () => {
  render(await DashboardCards(props))

  expect(screen.getByText('3 in the review queue')).toBeDefined()
  expect(screen.getByRole('link', { name: 'Moderation' }).getAttribute('href')).toBe(
    '/admin/moderation-inbox',
  )
  expect(screen.getByText('Manage member accounts, profiles and preferences.')).toBeDefined()
  expect(screen.getByRole('link', { name: 'general:createNewLabel' }).getAttribute('href')).toBe(
    '/admin/collections/public-rooms/create',
  )
  expect(screen.queryByText('Bans')).toBeNull()
  expect(screen.queryByText('Hidden')).toBeNull()
})

it('does not expose moderation or collections without read access to other users', async () => {
  const restricted: WidgetServerProps = {
    ...props,
    req: { ...props.req, user: { ...props.req.user!, role: 'moderator' } },
    permissions: {
      ...props.permissions,
      collections: { ...props.permissions?.collections, users: { fields: {} } },
    },
  }
  render(await DashboardCards(restricted))

  expect(screen.queryByRole('link', { name: 'Moderation' })).toBeNull()
  expect(screen.queryByRole('link', { name: 'Members' })).toBeNull()
  expect(getModerationCounts).not.toHaveBeenCalled()
})

it('shows when another user is editing a global', async () => {
  vi.mocked(getGlobalData).mockResolvedValueOnce([
    {
      slug: 'legal',
      lockDuration: 60,
      data: {
        _isLocked: true,
        _lastEditedAt: new Date().toISOString(),
        _userEditing: { id: 2, collection: 'admins' },
      },
    },
  ])
  render(await DashboardCards(props))

  expect(screen.getByText('Locked')).toBeDefined()
  expect(screen.getByRole('link', { name: 'Terms and privacy' }).getAttribute('href')).toBe(
    '/admin/globals/legal',
  )
})
