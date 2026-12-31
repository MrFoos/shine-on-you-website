import { render, screen, waitFor, fireEvent } from '@testing-library/react'
import { vi } from 'vitest'

vi.mock('../../../lib/supabase', () => ({
  supabase: {
    from: vi.fn(),
    storage: { from: () => ({ getPublicUrl: (p) => ({ data: { publicUrl: `https://supabase.test/hero/${p}` } }) }) },
  },
}))
vi.mock('../../../lib/auditStorage', () => ({ storageUpload: vi.fn(), storageRemove: vi.fn() }))

import { supabase } from '../../../lib/supabase'
import { storageUpload, storageRemove } from '../../../lib/auditStorage'
import GalleryManager from '../GalleryManager'
import BandMembersManager from '../BandMembersManager'
import ForsidaEditor from '../ForsidaEditor'

const row = { id: 1, storage_path: 'Bilde (1).jpg', alt: 'x', name: 'Ola', role: 'Gitar' }
const failure = { error: { message: 'Filtypen er ikke tillatt' } }
let insert, remove

beforeEach(() => {
  vi.clearAllMocks()
  vi.spyOn(window, 'confirm').mockReturnValue(true)
  insert = vi.fn(() => Promise.resolve({ error: null }))
  remove = vi.fn(() => Promise.resolve({ error: null }))
  supabase.from.mockImplementation(() => ({
    select: () => ({
      order: () => Promise.resolve({ data: [row], error: null }),
      eq: () => ({ single: () => Promise.resolve({ data: { hero_background_image: '' } }) }),
    }),
    insert,
    delete: () => ({ eq: remove }),
  }))
})

const choose = (container) => fireEvent.change(container.querySelector('input[type=file]'), {
  target: { files: [new File(['x'], 'a.xyz')] },
})

test.each([['galleri', GalleryManager], ['bandmedlemmer', BandMembersManager]])(
  '%s: raden beholdes og feilen vises når fila ikke kan slettes', async (_name, Manager) => {
    storageRemove.mockResolvedValue(failure)
    render(<Manager />)
    fireEvent.click(await screen.findByRole('button', { name: /slett/i }))
    expect(await screen.findByText(/Kunne ikke slette bildet: Filtypen/)).toBeInTheDocument()
    expect(remove).not.toHaveBeenCalled()

    storageRemove.mockResolvedValue({ error: null })
    fireEvent.click(screen.getByRole('button', { name: /slett/i }))
    await waitFor(() => expect(remove).toHaveBeenCalledTimes(1))
    expect(screen.queryByText(/Kunne ikke slette/)).toBeNull()
  })

test('galleri og forside viser hvorfor en opplasting feilet', async () => {
  storageUpload.mockResolvedValue(failure)
  for (const Editor of [GalleryManager, ForsidaEditor]) {
    const { container, unmount } = render(<Editor />)
    choose(container)
    expect(await screen.findByText(/Opplastingen feilet.*Filtypen er ikke tillatt/)).toBeInTheDocument()
    unmount()
  }
  expect(insert).not.toHaveBeenCalled()
})

test('bandmedlem: navn og rolle blir stående når opplastingen feiler', async () => {
  storageUpload.mockResolvedValue(failure)
  const { container } = render(<BandMembersManager />)
  fireEvent.change(screen.getByPlaceholderText('Fullt navn'), { target: { value: 'Kari' } })
  fireEvent.change(screen.getByPlaceholderText('Instrument / rolle'), { target: { value: 'Bass' } })
  choose(container)
  fireEvent.submit(container.querySelector('form'))
  expect(await screen.findByText(/Opplastingen feilet/)).toBeInTheDocument()
  expect(screen.getByPlaceholderText('Fullt navn')).toHaveValue('Kari')
  expect(insert).not.toHaveBeenCalled()
})
