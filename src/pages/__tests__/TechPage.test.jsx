import { render, screen, waitFor } from '@testing-library/react'
import { MemoryRouter } from 'react-router-dom'
import { HelmetProvider } from 'react-helmet-async'
import { vi } from 'vitest'

vi.mock('../../lib/supabase', () => ({
  supabase: {
    from: vi.fn(),
    storage: {
      from: () => ({
        getPublicUrl: (path) => ({ data: { publicUrl: `https://supabase.test/${path}` } }),
      }),
    },
  },
}))

import { supabase } from '../../lib/supabase'
import TechPage from '../TechPage'

function mockTables({ documents = [], texts = [] } = {}) {
  supabase.from.mockImplementation((table) => ({
    select: () => {
      const p = Promise.resolve({ data: table === 'presskit_files' ? documents : texts, error: null })
      p.eq = () => p
      return p
    },
  }))
}

function renderPage() {
  return render(
    <HelmetProvider>
      <MemoryRouter>
        <TechPage />
      </MemoryRouter>
    </HelmetProvider>
  )
}

test('viser bare tekniske dokumenter, også de uten kategori', async () => {
  mockTables({
    documents: [
      { id: 1, label: 'Teknisk rider', storage_path: '1-rider.pdf', category: 'technical', sort_order: 1 },
      { id: 2, label: 'Plakat', storage_path: '2-plakat.pdf', category: 'press', sort_order: 0 },
      { id: 3, label: 'Stageplot', storage_path: '3-stageplot.png', sort_order: 0 },
    ],
  })
  renderPage()

  const links = await screen.findAllByRole('link', { name: /rider|Stageplot|Plakat/ })
  expect(links.map((a) => a.textContent)).toEqual(['StageplotPNG', 'Teknisk riderPDF'])
})

test('viser produksjonsteksten fra admin', async () => {
  mockTables({ texts: [{ key: 'tech_notes', body: 'Rigg fra kl. 12.\nLydsjekk 16.' }] })
  renderPage()
  expect(await screen.findByRole('heading', { name: 'Production' })).toBeInTheDocument()
  expect(screen.getByText(/Rigg fra kl. 12/)).toBeInTheDocument()
})

test('tom side viser kontaktadresse i stedet for ingenting', async () => {
  mockTables()
  renderPage()
  await waitFor(() => expect(screen.getByText(/Technical documents are on their way/)).toBeInTheDocument())
  expect(screen.getByRole('link', { name: 'press page' })).toHaveAttribute('href', '/press')
})

test('spinner mens siden laster', () => {
  supabase.from.mockImplementation(() => ({
    select: () => {
      const p = new Promise(() => {})
      p.eq = () => p
      return p
    },
  }))
  renderPage()
  expect(screen.getByRole('status', { name: 'Loading technical info' })).toBeInTheDocument()
  expect(screen.queryByText(/on their way/)).not.toBeInTheDocument()
})
