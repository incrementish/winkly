import { cleanup, fireEvent, render, screen, within } from '@testing-library/react'
import { afterEach, describe, expect, it, vi } from 'vitest'
import { RoomDirectoryView } from '../../src/components/RoomDirectoryView'
import { ROOM_CATEGORIES } from '../../../../shared/roomCategories.mjs'

vi.mock('next/navigation', () => ({ useRouter: () => ({ refresh: vi.fn() }) }))

const updatedAt = '2026-01-01T00:00:00.000Z'
const testRooms = [
  { id: 1, name: 'Fyn', category: 'dating' as const, isRegion: true, displayOrder: 2, updatedAt },
  { id: 2, name: 'Later', category: 'dating' as const, displayOrder: 2, updatedAt },
  { id: 3, name: 'First', category: 'dating' as const, displayOrder: 1, updatedAt },
  {
    id: 4,
    name: 'Sjælland',
    category: 'dating' as const,
    isRegion: true,
    displayOrder: 1,
    updatedAt,
  },
  { id: 5, name: 'General', category: 'casual' as const, updatedAt },
]

afterEach(() => {
  cleanup()
  sessionStorage.clear()
  vi.unstubAllGlobals()
})

function renderDirectory() {
  return render(
    <RoomDirectoryView
      adminRoute="/admin"
      apiRoute="/api"
      language="en"
      rooms={testRooms}
      categoryOrder={[...ROOM_CATEGORIES]}
    />,
  )
}

function openMove(label: string) {
  const control = screen.getByLabelText(label)
  const details = control.closest('details')
  if (!details) throw new Error('Move controls missing')
  fireEvent.click(control)
  return details
}

describe('room directory', () => {
  it('shows all rooms in website order with locations separated and links to their records', () => {
    renderDirectory()

    const categories = screen.getAllByRole('heading', { level: 3 })
    expect(categories.map((heading) => heading.textContent)).toEqual([
      'Casual',
      'Dating',
      'Naughty',
      'Men',
      'Women',
      'Trans & non-binary',
    ])
    const dating = categories[1].closest('section')
    if (!dating) throw new Error('Dating category missing')
    expect(
      within(dating)
        .getAllByRole('link')
        .map((link) => link.textContent),
    ).toEqual(['First', 'Later', 'Sjælland', 'Fyn'])
    expect(within(dating).getByRole('heading', { name: 'Locations' })).toBeTruthy()
    expect(within(dating).getByRole('link', { name: 'First' }).getAttribute('href')).toBe(
      '/admin/collections/public-rooms/3',
    )
    expect(screen.getAllByText('No rooms in this category.')).toHaveLength(4)
  })

  it('moves rooms with keyboard-accessible controls and preserves the preview on conflict', async () => {
    vi.stubGlobal('fetch', vi.fn().mockResolvedValue({ ok: false, status: 409 }))
    renderDirectory()
    fireEvent.click(screen.getByRole('button', { name: 'Reorder rooms and categories' }))
    const handle = screen.getByLabelText('Move Later in Dating rooms')
    const laterMove = handle.closest('details')
    if (!laterMove) throw new Error('Move controls missing')
    expect(handle.textContent).toContain('Later')
    expect(handle.getAttribute('draggable')).toBe('true')
    fireEvent.click(within(handle).getByText('Later'))
    expect(laterMove.open).toBe(true)
    fireEvent.click(within(laterMove).getByRole('button', { name: 'Move up' }))
    const dating = screen.getByRole('heading', { name: 'Dating' }).closest('section')
    if (!dating) throw new Error('Dating category missing')
    expect(
      within(dating).getByText('Later').compareDocumentPosition(within(dating).getByText('First')) &
        Node.DOCUMENT_POSITION_FOLLOWING,
    ).toBeTruthy()
    const move = openMove('Move General in Casual rooms')
    fireEvent.change(within(move).getByLabelText('Category'), { target: { value: 'women' } })
    fireEvent.change(within(move).getByLabelText('Section'), { target: { value: 'locations' } })
    fireEvent.click(within(move).getByRole('button', { name: 'Move to end' }))
    const women = screen.getByRole('heading', { name: 'Women' }).closest('section')
    if (!women) throw new Error('Women category missing')
    expect(within(women).getByText('General')).toBeTruthy()
    fireEvent.click(screen.getByRole('button', { name: 'Save order' }))
    expect((await screen.findByRole('alert')).textContent).toContain('Your changes are still shown')
    expect(within(women).getByText('General')).toBeTruthy()
  })

  it('restores an unsaved preview after the page is reopened in the same tab', () => {
    const { unmount } = renderDirectory()
    fireEvent.click(screen.getByRole('button', { name: 'Reorder rooms and categories' }))
    fireEvent.click(
      within(openMove('Move Later in Dating rooms')).getByRole('button', { name: 'Move up' }),
    )
    fireEvent.click(
      within(openMove('Move Dating category')).getByRole('button', { name: 'Move up' }),
    )
    unmount()
    renderDirectory()
    fireEvent.click(screen.getByRole('button', { name: 'Restore draft' }))
    expect(screen.getByRole('button', { name: 'Save order' }).hasAttribute('disabled')).toBe(false)
    expect(screen.getAllByRole('heading', { level: 3 })[0].textContent).toBe('Dating')
    fireEvent.click(screen.getByRole('button', { name: 'Discard changes' }))
    expect(sessionStorage.getItem('winkly-room-directory-draft')).toBeNull()
  })

  it('keeps the preview available when a room is locked', async () => {
    vi.stubGlobal('fetch', vi.fn().mockResolvedValue({ ok: false, status: 423 }))
    renderDirectory()
    fireEvent.click(screen.getByRole('button', { name: 'Reorder rooms and categories' }))
    fireEvent.click(
      within(openMove('Move Later in Dating rooms')).getByRole('button', { name: 'Move up' }),
    )
    fireEvent.click(screen.getByRole('button', { name: 'Save order' }))
    expect((await screen.findByRole('alert')).textContent).toContain(
      'Another administrator is editing',
    )
    expect(screen.getByRole('button', { name: 'Save order' }).hasAttribute('disabled')).toBe(false)
    expect(sessionStorage.getItem('winkly-room-directory-draft')).toBeTruthy()
  })

  it('uses the saved placements and revisions for the next edit', async () => {
    const savedAt = '2026-01-02T00:00:00.000Z'
    const fetchMock = vi
      .fn()
      .mockResolvedValueOnce({
        ok: true,
        status: 200,
        json: async () => ({
          categoryOrder: ['dating', 'casual', 'naughty', 'men', 'women', 'trans'],
          rooms: testRooms.map((room) => ({
            id: room.id,
            updatedAt: room.id === 2 || room.id === 3 ? savedAt : updatedAt,
            category: room.category,
            isRegion: Boolean(room.isRegion),
            displayOrder: room.id === 2 ? 1 : room.id === 3 ? 2 : (room.displayOrder ?? null),
          })),
        }),
      })
      .mockResolvedValueOnce({ ok: false, status: 409 })
    vi.stubGlobal('fetch', fetchMock)
    renderDirectory()
    fireEvent.click(screen.getByRole('button', { name: 'Reorder rooms and categories' }))
    fireEvent.click(
      within(openMove('Move Later in Dating rooms')).getByRole('button', { name: 'Move up' }),
    )
    fireEvent.click(
      within(openMove('Move Dating category')).getByRole('button', { name: 'Move up' }),
    )
    fireEvent.click(screen.getByRole('button', { name: 'Save order' }))
    expect(await screen.findByText('Room order saved.')).toBeTruthy()
    expect(sessionStorage.getItem('winkly-room-directory-draft')).toBeNull()
    fireEvent.click(screen.getByRole('button', { name: 'Reorder rooms and categories' }))
    fireEvent.click(
      within(openMove('Move First in Dating rooms')).getByRole('button', { name: 'Move up' }),
    )
    fireEvent.click(screen.getByRole('button', { name: 'Save order' }))
    await screen.findByRole('alert')
    const body = JSON.parse(fetchMock.mock.calls[1][1].body)
    expect(body.originalCategoryOrder).toEqual([
      'dating',
      'casual',
      'naughty',
      'men',
      'women',
      'trans',
    ])
    expect(body.rooms.find((room: { id: number }) => room.id === 2)).toMatchObject({
      updatedAt: savedAt,
      original: { displayOrder: 1 },
    })
  })

  it('keeps move options behind the handle and closes them with Escape', () => {
    renderDirectory()
    fireEvent.click(screen.getByRole('button', { name: 'Reorder rooms and categories' }))
    const control = screen.getByLabelText('Move Dating category')
    expect(control.closest('details')?.open).toBe(false)
    const details = openMove('Move Dating category')
    expect(within(details).getByRole('button', { name: 'Move up' })).toBeTruthy()
    fireEvent.keyDown(within(details).getByRole('button', { name: 'Move up' }), { key: 'Escape' })
    expect(details.open).toBe(false)
    expect(document.activeElement).toBe(control)
  })
})
