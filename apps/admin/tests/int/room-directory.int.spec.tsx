import { render, screen, within } from '@testing-library/react'
import { describe, expect, it } from 'vitest'
import { RoomDirectoryView } from '../../src/components/RoomDirectory'

describe('room directory', () => {
  it('shows all rooms in website order with locations separated and links to their records', () => {
    render(
      <RoomDirectoryView
        adminRoute="/admin"
        language="en"
        rooms={[
          { id: 1, name: 'Fyn', category: 'dating', isRegion: true, displayOrder: 2 },
          { id: 2, name: 'Later', category: 'dating', displayOrder: 2 },
          { id: 3, name: 'First', category: 'dating', displayOrder: 1 },
          { id: 4, name: 'Sjælland', category: 'dating', isRegion: true, displayOrder: 1 },
          { id: 5, name: 'General', category: 'casual' },
        ]}
      />,
    )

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
})
