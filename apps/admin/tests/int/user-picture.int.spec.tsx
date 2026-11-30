import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { UserPictureControl } from '../../src/components/UserPictureControl'

const mocks = vi.hoisted(() => ({
  setValue: vi.fn(),
  crop: vi.fn(),
}))
vi.mock('@payloadcms/ui', () => ({
  useField: () => ({ value: 'lorelei:abc12345', setValue: mocks.setValue }),
}))
vi.mock('../../../../shared/profilePhotoCrop', () => ({
  cropProfilePhoto: mocks.crop,
}))
vi.mock('react-easy-crop', () => ({
  default: ({ onCropComplete }: { onCropComplete: (a: object, b: object) => void }) => (
    <button
      type="button"
      onClick={() => onCropComplete({}, { x: 0, y: 0, width: 300, height: 300 })}
    >
      Set crop
    </button>
  ),
}))

beforeEach(() => {
  vi.stubGlobal(
    'fetch',
    vi.fn().mockResolvedValue(Response.json({ picture: `photo:${'a'.repeat(32)}.webp` })),
  )
  vi.stubGlobal(
    'URL',
    class extends URL {
      static createObjectURL = vi.fn(() => 'blob:test-image')
      static revokeObjectURL = vi.fn()
    },
  )
  Object.defineProperty(HTMLDialogElement.prototype, 'showModal', {
    configurable: true,
    value(this: HTMLDialogElement) {
      this.setAttribute('open', '')
    },
  })
  mocks.crop.mockResolvedValue(new Blob(['cropped'], { type: 'image/webp' }))
  mocks.setValue.mockReset()
})
afterEach(() => {
  cleanup()
  vi.unstubAllGlobals()
  vi.clearAllMocks()
})

const renderPicker = () =>
  render(
    <UserPictureControl
      id={5}
      path="picture"
      initialOptions={['lorelei:abc12345', 'critters:abc12345']}
      photoApiUrl="http://localhost:4000"
    />,
  )

describe('admin picture picker', () => {
  it('keeps avatar selection in the form until Save', () => {
    renderPicker()
    fireEvent.click(screen.getByRole('radio', { name: 'Avatar 3' }))
    expect(mocks.setValue).toHaveBeenCalledWith('critters:abc12345')
    expect(screen.queryByRole('button', { name: 'Remove picture' })).toBeNull()
    expect(fetch).not.toHaveBeenCalled()
  })

  it('rejects source files above 10 MB but accepts the exact boundary', () => {
    renderPicker()
    const input = screen.getByLabelText('Upload profile photo', { selector: 'input' })
    fireEvent.change(input, {
      target: {
        files: [new File([new Uint8Array(10_000_001)], 'large.png', { type: 'image/png' })],
      },
    })
    expect(screen.getByRole('alert').textContent).toContain('10 MB')
    expect(screen.queryByRole('dialog')).toBeNull()
    fireEvent.change(input, {
      target: {
        files: [new File([new Uint8Array(10_000_000)], 'allowed.png', { type: 'image/png' })],
      },
    })
    expect(screen.getByRole('dialog', { name: 'Crop profile photo' })).toBeDefined()
    expect(fetch).not.toHaveBeenCalled()
  })

  it('stages the cropped WebP without uploading, and cancel leaves the picture unchanged', async () => {
    renderPicker()
    const input = screen.getByLabelText('Upload profile photo', { selector: 'input' })
    const file = new File(['image'], 'photo.png', { type: 'image/png' })
    fireEvent.change(input, { target: { files: [file] } })
    fireEvent.click(screen.getByRole('button', { name: 'Cancel' }))
    expect(fetch).not.toHaveBeenCalled()
    fireEvent.change(input, { target: { files: [file] } })
    fireEvent.click(screen.getByRole('button', { name: 'Set crop' }))
    fireEvent.click(screen.getByRole('button', { name: 'Apply crop' }))
    await waitFor(() => expect(mocks.setValue).toHaveBeenCalledOnce())
    expect(mocks.crop).toHaveBeenCalledWith('blob:test-image', {
      x: 0,
      y: 0,
      width: 300,
      height: 300,
    })
    expect(mocks.setValue).toHaveBeenCalledWith(expect.stringMatching(/^data:image\/webp;base64,/))
    expect(fetch).not.toHaveBeenCalled()
  })
})
