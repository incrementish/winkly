import { fireEvent, render, screen, waitFor } from '@testing-library/react'
import { afterEach, expect, it, vi } from 'vitest'
import { GuidedBanForm } from '@/components/GuidedBanForm'

vi.mock('next/link', () => ({
  default: ({ children, href }: { children: React.ReactNode; href: string }) => (
    <a href={href}>{children}</a>
  ),
}))

afterEach(() => vi.unstubAllGlobals())

it('defaults to one day and requires confirmation before submitting', async () => {
  const fetch = vi.fn().mockResolvedValue({
    ok: true,
    json: async () => ({ id: 12 }),
  })
  vi.stubGlobal('fetch', fetch)
  render(
    <GuidedBanForm
      type="person"
      id={4}
      updatedAt="2026-01-01T00:00:00.000Z"
      target={{ kind: 'member', value: 8 }}
      apiRoute="/api"
      adminRoute="/admin"
      backHref="/admin/collections/person-reports/4"
    />,
  )
  expect((screen.getByRole('button', { name: 'Confirm ban' }) as HTMLButtonElement).disabled).toBe(
    true,
  )
  expect((screen.getByRole('spinbutton', { name: 'Days' }) as HTMLInputElement).value).toBe('1')
  fireEvent.click(screen.getByRole('checkbox', { name: /I confirm/ }))
  fireEvent.click(screen.getByRole('button', { name: 'Confirm ban' }))
  await waitFor(() => expect(fetch).toHaveBeenCalledOnce())
  expect(JSON.parse(fetch.mock.calls[0][1].body)).toMatchObject({
    target: { kind: 'member', value: 8 },
    duration: 1,
    confirmed: true,
  })
  expect(await screen.findByText(/Ban saved and report marked actioned/)).toBeDefined()
})

it('supports a permanent ban and reports conflicts without claiming success', async () => {
  const fetch = vi.fn().mockResolvedValue({
    ok: false,
    json: async () => ({ error: 'ban_exists' }),
  })
  vi.stubGlobal('fetch', fetch)
  render(
    <GuidedBanForm
      type="private"
      id={9}
      updatedAt="2026-01-01T00:00:00.000Z"
      target={{ kind: 'member', value: 8 }}
      apiRoute="/api"
      adminRoute="/admin"
      backHref="/admin/collections/member-message-reports/9"
    />,
  )
  fireEvent.click(screen.getByRole('radio', { name: 'Permanent' }))
  fireEvent.click(screen.getByRole('checkbox', { name: /I confirm/ }))
  fireEvent.click(screen.getByRole('button', { name: 'Confirm ban' }))
  expect((await screen.findByRole('alert')).textContent).toMatch(/already exists/)
  expect(JSON.parse(fetch.mock.calls[0][1].body).duration).toBe('permanent')
})
