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

import { supabase } from '../../../lib/supabase'
import DocumentsManager from '../DocumentsManager'

const ROWS = [
  { id: 1, label: 'Teknisk rider', storage_path: '1-rider.pdf', category: 'technical', sort_order: 0 },
  { id: 2, label: 'Plakatmal', storage_path: '2-plakat.pdf', category: 'press', sort_order: 0 },
  { id: 3, label: 'Stageplot', storage_path: '3-stageplot.png', sort_order: 1 },
]

function mockTable() {
  const calls = { insert: [], update: [] }
  supabase.from.mockImplementation(() => ({
    select: () => Promise.resolve({ data: ROWS, error: null }),
    insert: (r) => { calls.insert.push(r); return Promise.resolve({ error: null }) },
    update: (patch) => ({ eq: (_c, id) => { calls.update.push({ patch, id }); return Promise.resolve({ error: null }) } }),
  }))
  return calls
}

beforeEach(() => vi.clearAllMocks())

test('Tech viser bare tekniske dokumenter, også de uten kategori', async () => {
  mockTable()
  render(<DocumentsManager category="technical" />)
  expect(await screen.findByText('Teknisk rider')).toBeInTheDocument()
  expect(screen.getByText('Stageplot')).toBeInTheDocument()
  expect(screen.queryByText('Plakatmal')).not.toBeInTheDocument()
})

test('opplasting får kategorien til fanen den gjøres i', async () => {
  const calls = mockTable()
  render(<DocumentsManager category="press" />)
  await screen.findByText('Plakatmal')

  fireEvent.change(screen.getByLabelText('Etikett'), { target: { value: 'Grafikk 1080×1080' } })
  fireEvent.change(screen.getByLabelText('Fil'), { target: { files: [new File(['x'], 'g.png', { type: 'image/png' })] } })

  await waitFor(() => expect(calls.insert).toHaveLength(1))
  expect(calls.insert[0][0]).toMatchObject({ label: 'Grafikk 1080×1080', category: 'press', sort_order: 1 })
})

test('«Flytt til /press» bytter kategori', async () => {
  const calls = mockTable()
  render(<DocumentsManager category="technical" />)
  await screen.findByText('Teknisk rider')

  fireEvent.click(screen.getAllByRole('button', { name: 'Flytt til /press' })[0])
  await waitFor(() => expect(calls.update).toEqual([{ patch: { category: 'press' }, id: 1 }]))
})
