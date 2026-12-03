import { render, screen, waitFor, fireEvent } from '@testing-library/react'
import { vi } from 'vitest'

vi.mock('../../../lib/supabase', () => ({
  supabase: {
    from: vi.fn(),
    storage: { from: () => ({ getPublicUrl: (p) => ({ data: { publicUrl: `https://supabase.test/${p}` } }) }) },
  },
}))
vi.mock('../../../lib/auditStorage', () => ({
  storageUpload: vi.fn(() => Promise.resolve({ error: null })),
  storageRemove: vi.fn(() => Promise.resolve({ error: null })),
}))
vi.mock('../../../lib/mediaPreview', () => ({
  makePreview: vi.fn(() => Promise.resolve({ blob: new Blob(['x']), width: 1080, height: 1920 })),
}))

import { supabase } from '../../../lib/supabase'
import { storageUpload, storageRemove } from '../../../lib/auditStorage'
import MediaManager from '../MediaManager'

function mockTable({ rows = [], insert = { error: null } } = {}) {
  const calls = { insert: [] }
  supabase.from.mockImplementation(() => ({
    select: () => ({ order: () => Promise.resolve({ data: rows, error: null }) }),
    insert: (r) => { calls.insert.push(r); return Promise.resolve(insert) },
  }))
  return calls
}

beforeEach(() => vi.clearAllMocks())

test('reel lastes opp med forhåndsbilde, og formatet finnes automatisk', async () => {
  const calls = mockTable()
  render(<MediaManager />)

  expect(screen.getByLabelText('Kilde')).toHaveValue('upload')
  const file = new File(['v'], 'Teaser 2027.mp4', { type: 'video/mp4' })
  fireEvent.change(screen.getByLabelText('Fil'), { target: { files: [file] } })
  fireEvent.change(screen.getByLabelText('Kreditt'), { target: { value: 'Ola' } })
  fireEvent.click(screen.getByRole('button', { name: 'Legg til i mediabanken' }))

  await waitFor(() => expect(calls.insert).toHaveLength(1))
  const row = calls.insert[0][0]
  expect(row).toMatchObject({ kind: 'reel', url: null, credit: 'Ola', orientation: 'portrait', caption: null })
  expect(row.storage_path).toMatch(/^reel\/\d+-Teaser_2027\.mp4$/)
  expect(row.preview_path).toMatch(/^previews\/\d+\.jpg$/)
  expect(storageUpload).toHaveBeenCalledTimes(2)
})

test('bilder er lenke som standard, og lenken må være gyldig', async () => {
  const calls = mockTable()
  render(<MediaManager />)

  fireEvent.change(screen.getByLabelText('Type'), { target: { value: 'photo' } })
  expect(screen.getByLabelText('Kilde')).toHaveValue('link')
  const button = screen.getByRole('button', { name: 'Legg til i mediabanken' })

  fireEvent.change(screen.getByLabelText('Lenke'), { target: { value: 'jottacloud' } })
  expect(button).toBeDisabled()

  fireEvent.change(screen.getByLabelText('Lenke'), { target: { value: 'https://www.jottacloud.com/s/abc' } })
  fireEvent.click(button)

  await waitFor(() => expect(calls.insert).toHaveLength(1))
  expect(calls.insert[0][0]).toMatchObject({
    kind: 'photo', storage_path: null, url: 'https://www.jottacloud.com/s/abc', preview_path: null, orientation: null,
  })
  expect(storageUpload).not.toHaveBeenCalled()
})

test('for store filer stoppes med henvisning til Jottacloud', () => {
  mockTable()
  render(<MediaManager />)
  const big = new File(['v'], 'konsert.mp4', { type: 'video/mp4' })
  Object.defineProperty(big, 'size', { value: 200 * 1024 * 1024 })
  fireEvent.change(screen.getByLabelText('Fil'), { target: { files: [big] } })
  expect(screen.getByText(/grensen er 50 MB/)).toBeInTheDocument()
  expect(screen.getByRole('button', { name: 'Legg til i mediabanken' })).toBeDisabled()
})

test('opplastede filer ryddes bort hvis raden ikke kan lagres', async () => {
  mockTable({ insert: { error: { message: 'permission denied' } } })
  render(<MediaManager />)
  fireEvent.change(screen.getByLabelText('Fil'), { target: { files: [new File(['v'], 'a.mp4', { type: 'video/mp4' })] } })
  fireEvent.click(screen.getByRole('button', { name: 'Legg til i mediabanken' }))

  expect(await screen.findByText(/Kunne ikke lagre: permission denied/)).toBeInTheDocument()
  expect(storageRemove).toHaveBeenCalledWith('media', [expect.stringMatching(/^reel\//), expect.stringMatching(/^previews\//)])
})
