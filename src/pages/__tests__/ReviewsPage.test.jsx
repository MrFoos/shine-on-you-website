import { render, screen } from '@testing-library/react'
import { MemoryRouter } from 'react-router-dom'
import { HelmetProvider } from 'react-helmet-async'
import { vi } from 'vitest'

vi.mock('../../lib/supabase', () => ({
  supabase: { from: vi.fn() },
}))

import { supabase } from '../../lib/supabase'
import ReviewsPage from '../ReviewsPage'
import { distributeColumns, formatKicker } from '../../lib/reviews'

const ROWS = [
  { id: 1, quote: 'This was as close to the original as it is possible to get.', quote_original: 'Dette var så nær originalen som det er mulig å komme', language: 'no', author: 'Sverre', venue: 'Hamar', concert_date: '2025-10-25', is_featured: true, sort_order: 0 },
  { id: 2, quote: 'The best concert in a long, long time.', quote_original: 'Bästa konserten på länge, länge.', language: 'sv', author: 'Fredrik', venue: 'Falkenberg', concert_date: '2026-09-05', is_featured: false, sort_order: 1 },
  { id: 3, quote: 'Amazing show!', quote_original: null, language: null, author: null, venue: null, concert_date: null, is_featured: false, sort_order: 2 },
]

let query
function mockReviews(result, settings = { data: null, error: null }) {
  query = { eq: [], order: [] }
  supabase.from.mockImplementation((table) => {
    if (table === 'settings') {
      return { select: () => ({ eq: () => ({ single: () => Promise.resolve(settings) }) }) }
    }
    return {
      select: (cols) => {
        query.cols = cols
        const chain = {
          eq: (col, val) => { query.eq.push([col, val]); return chain },
          order: (col) => { query.order.push(col); return Promise.resolve(result) },
        }
        return chain
      },
    }
  })
}

function renderPage() {
  return render(
    <HelmetProvider>
      <MemoryRouter><ReviewsPage /></MemoryRouter>
    </HelmetProvider>
  )
}

beforeEach(() => vi.clearAllMocks())

const q = (text) => `“${text}”`

test('henter bare publiserte sitater i admin-rekkefølge, uten original og kildelenke', async () => {
  mockReviews({ data: ROWS, error: null })
  renderPage()
  await screen.findByText(q(ROWS[0].quote))
  expect(query.eq).toContainEqual(['is_published', true])
  expect(query.order).toEqual(['sort_order'])
  expect(query.cols).not.toContain('source_url')
  expect(query.cols).not.toContain('quote_original')
})

test('viser kort med kicker, sitat og navn, uten oversettelse', async () => {
  mockReviews({ data: ROWS, error: null })
  renderPage()
  expect(await screen.findByText(q(ROWS[0].quote))).toBeInTheDocument()
  expect(screen.getByText('Hamar · Oct 2025')).toBeInTheDocument()
  expect(screen.getByText('Sverre')).toBeInTheDocument()
  expect(screen.queryByText(ROWS[0].quote_original)).not.toBeInTheDocument()
})

test('rekkefølgen følger admin', async () => {
  mockReviews({ data: [ROWS[1], ROWS[0]], error: null })
  renderPage()
  await screen.findByText(q(ROWS[0].quote))
  const cards = [...screen.getByRole('main').querySelectorAll('figure')].map((f) => f.textContent)
  expect(cards[0]).toContain('Fredrik')
  expect(cards[1]).toContain('Sverre')
})

test('bakgrunnsbilde og fotokreditt fra settings', async () => {
  mockReviews({ data: ROWS, error: null }, {
    data: { reviews_background_image: 'https://x.test/bg.jpg', reviews_background_credit: 'Espen', reviews_overlay_opacity: 0.4 },
    error: null,
  })
  const { container } = renderPage()
  expect(await screen.findByText('Photo: Espen')).toBeInTheDocument()
  expect(container.innerHTML).toContain('https://x.test/bg.jpg')
})

test('sitat uten navn og sted får fallback-navn og ingen kicker', async () => {
  mockReviews({ data: [ROWS[2]], error: null })
  renderPage()
  expect(await screen.findByText(q('Amazing show!'))).toBeInTheDocument()
  expect(screen.getByText('Audience member')).toBeInTheDocument()
  expect(screen.queryByText('Photo:', { exact: false })).not.toBeInTheDocument()
})

test('tom liste gir tom-melding', async () => {
  mockReviews({ data: [], error: null })
  renderPage()
  expect(await screen.findByText('No reviews have been added yet.')).toBeInTheDocument()
})

test('feil fra databasen vises som feil, ikke som tom liste', async () => {
  vi.spyOn(console, 'error').mockImplementation(() => {})
  mockReviews({ data: null, error: { message: 'permission denied' } })
  renderPage()
  expect(await screen.findByText(/could not be loaded/)).toBeInTheDocument()
  expect(screen.queryByText('No reviews have been added yet.')).not.toBeInTheDocument()
})

test('nettverksfeil gir ikke evig spinner', async () => {
  vi.spyOn(console, 'error').mockImplementation(() => {})
  const rejected = () => Promise.reject(new TypeError('Failed to fetch'))
  supabase.from.mockImplementation(() => ({
    select: () => ({
      eq: () => ({ order: rejected, single: rejected }),
    }),
  }))
  renderPage()
  expect(await screen.findByText(/could not be loaded/)).toBeInTheDocument()
  expect(screen.queryByRole('status')).not.toBeInTheDocument()
})

test('kicker og kolonnefordeling', () => {
  expect(formatKicker({ venue: 'Vara', concert_date: '2026-09-04' })).toBe('Vara · Sep 2026')
  expect(formatKicker({ venue: null, concert_date: null })).toBe('')
  expect(distributeColumns([1, 2, 3, 4, 5], 3)).toEqual([[1, 4], [2, 5], [3]])
  expect(distributeColumns([1, 2], 0)).toEqual([[1, 2]])
})
