import { cleanup, fireEvent, render, screen } from '@testing-library/react'
import type { ComponentProps } from 'react'
import { afterEach, describe, expect, it, vi } from 'vitest'
import { AdminGender } from '../../src/components/AdminGender'
import { genderOptions } from '../../src/collections/genderOptions'

const setValue = vi.fn()
vi.mock('@payloadcms/ui', () => ({
  useField: () => ({ value: 'female', setValue, disabled: false }),
  SelectInput: ({
    label,
    value,
    options,
    onChange,
  }: {
    label: string
    value: string
    options: { value: string; label: string }[]
    onChange: (option: { value: string } | null) => void
  }) => (
    <select
      aria-label={label}
      value={value}
      onChange={(event) => onChange(event.target.value ? { value: event.target.value } : null)}
    >
      <option value="">Clear</option>
      {options.map((option) => (
        <option key={option.value} value={option.value}>
          {option.label}
        </option>
      ))}
    </select>
  ),
}))

afterEach(() => {
  cleanup()
  setValue.mockClear()
})

describe('admin gender field', () => {
  it('uses the member gender choices and stages the selected value', () => {
    render(
      <AdminGender
        {...({ field: { name: 'avatar', label: 'Gender' }, path: 'avatar' } as ComponentProps<
          typeof AdminGender
        >)}
      />,
    )
    const select = screen.getByRole('combobox', { name: 'Gender' })
    expect((select as HTMLSelectElement).value).toBe('female')
    for (const option of genderOptions)
      expect(screen.getByRole('option', { name: option.label })).toBeDefined()
    fireEvent.change(select, { target: { value: 'trans' } })
    expect(setValue).toHaveBeenCalledWith('trans')
    fireEvent.change(select, { target: { value: '' } })
    expect(setValue).toHaveBeenCalledWith(null)
  })
})
