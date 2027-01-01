import { cleanup, render, screen } from '@testing-library/react'
import type { UIFieldServerProps } from 'payload'
import type { ReactNode } from 'react'
import { afterEach, expect, it, vi } from 'vitest'
import { MemberAccountGuidance, StaffAccountGuidance } from '@/components/AccountGuidance'

vi.mock('next/link', () => ({
  default: ({ children, href }: { children: ReactNode; href: string }) => (
    <a href={href}>{children}</a>
  ),
}))

const props = {
  id: 7,
  req: { user: { role: 'super-admin' }, payload: { config: { routes: { admin: '/admin' } } } },
} as unknown as UIFieldServerProps

afterEach(cleanup)

it('links a member to their own photos and person reports', () => {
  render(<MemberAccountGuidance {...props} />)
  const photoLink = screen.getByRole('link', { name: 'View profile photos' }).getAttribute('href')
  const galleryLink = screen.getByRole('link', { name: 'View gallery' }).getAttribute('href')
  const reportLink = screen.getByRole('link', { name: 'View person reports' }).getAttribute('href')
  expect(
    new URL(photoLink!, 'http://localhost').searchParams.get('where[and][0][owner][equals]'),
  ).toBe('7')
  expect(
    new URL(reportLink!, 'http://localhost').searchParams.get(
      'where[and][0][targetMember][equals]',
    ),
  ).toBe('7')
  expect(galleryLink).toContain('/collections/profile-galleries')
  expect(
    new URL(galleryLink!, 'http://localhost').searchParams.get('where[and][0][owner][equals]'),
  ).toBe('7')
  expect(screen.getByText(/Submitted reports and bans can remain/)).toBeDefined()
})

it('links staff photos and warns about service-account deletion', () => {
  render(<StaffAccountGuidance {...props} />)
  const link = screen.getByRole('link', { name: 'View profile photos' }).getAttribute('href')
  const galleryLink = screen.getByRole('link', { name: 'View gallery' }).getAttribute('href')
  expect(
    new URL(link!, 'http://localhost').searchParams.get('where[and][0][staffOwner][equals]'),
  ).toBe('7')
  expect(galleryLink).toContain('/collections/staff-profiles')
  expect(
    new URL(galleryLink!, 'http://localhost').searchParams.get('where[and][0][staff][equals]'),
  ).toBe('7')
  expect(screen.getByText(/Removing a service account can/)).toBeDefined()
})
