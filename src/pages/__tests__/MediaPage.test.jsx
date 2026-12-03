import { render, screen, fireEvent } from '@testing-library/react'
import { MemoryRouter } from 'react-router-dom'
import { HelmetProvider } from 'react-helmet-async'
import { vi } from 'vitest'

vi.mock('../../lib/supabase', () => ({
  supabase: {
    from: vi.fn(),
    storage: {
      from: () => ({
        getPublicUrl: (path, opts) => ({
          data: { publicUrl: `https://supabase.test/${path}${opts?.download ? '?download=' : ''}` },
        }),
      }),
    },
  },
}))

import { supabase } from '../../lib/supabase'
import MediaPage from '../MediaPage'

function mockItems(result) {
  supabase.from.mockImplementation(() => ({
    select: () => ({ eq: () => ({ order: () => Promise.resolve(result) }) }),
  }))
}

function renderPage() {
  return render(
    <HelmetProvider>
      <MemoryRouter>
        <MediaPage />
      </MemoryRouter>
    </HelmetProvider>
  )
}

const ITEMS = [
  { id: 1, kind: 'photo', url: 'https://www.jottacloud.com/s/hamar', preview_path: 'previews/1.jpg', caption: 'Hamar 2026', credit: 'Espen H.', orientation: 'landscape' },
  { id: 2, kind: 'reel', storage_path: 'reel/2-teaser.mp4', preview_path: 'previews/2.jpg', caption: 'Teaser', credit: null, orientation: 'portrait' },
  { id: 3, kind: 'photo', url: 'https://www.jottacloud.com/s/alle', caption: 'Alle bilder fra 2025' },
]

test('første fane med innhold vises, med kreditt, format og lenke videre', async () => {
  mockItems({ data: ITEMS, error: null })
  renderPage()

  const tabs = await screen.findAllByRole('tab')
  expect(tabs.map((t) => t.textContent)).toEqual(['Photos 2', 'Reels 1'])

  expect(screen.getByText('Hamar 2026')).toBeInTheDocument()
  expect(screen.getByText('Photo: Espen H. · Landscape')).toBeInTheDocument()
  const links = screen.getAllByRole('link', { name: 'Open in Jottacloud' })
  expect(links[0]).toHaveAttribute('href', 'https://www.jottacloud.com/s/hamar')
  expect(links[0]).toHaveAttribute('target', '_blank')
  expect(screen.queryByText('Teaser')).not.toBeInTheDocument()
})

test('opplastede reels spilles på siden og kan lastes ned i original', async () => {
  mockItems({ data: ITEMS, error: null })
  const { container } = renderPage()

  fireEvent.click(await screen.findByRole('tab', { name: /Reels/ }))
  const video = container.querySelector('video')
  expect(video).toHaveAttribute('src', 'https://supabase.test/reel/2-teaser.mp4')
  expect(video).toHaveAttribute('poster', 'https://supabase.test/previews/2.jpg')
  expect(screen.getByRole('link', { name: 'Download original' }))
    .toHaveAttribute('href', 'https://supabase.test/reel/2-teaser.mp4?download=')
})

test('tom mediabank viser kontaktadresse', async () => {
  mockItems({ data: [], error: null })
  renderPage()
  expect(await screen.findByText(/Material is on its way/)).toBeInTheDocument()
})

test('feil ved henting vises', async () => {
  vi.spyOn(console, 'error').mockImplementation(() => {})
  mockItems({ data: null, error: { message: 'permission denied' } })
  renderPage()
  expect(await screen.findByText(/could not be loaded/)).toBeInTheDocument()
})
