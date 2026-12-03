import { render, screen } from '@testing-library/react'
import { MemoryRouter } from 'react-router-dom'
import { HelmetProvider } from 'react-helmet-async'
import { vi } from 'vitest'

vi.mock('../../lib/supabase', () => ({
  supabase: { from: vi.fn() },
}))

import { supabase } from '../../lib/supabase'
import ReviewsPage from '../ReviewsPage'
import { concertDateParts } from '../../lib/reviews'

const ROWS = [
  { id: 1, quote: 'This was as close to the original as it is possible to get.', quote_original: 'Dette var så nær originalen som det er mulig å komme', language: 'no', author: 'Sverre', venue: 'Hamar', concert_date: '2025-10-25', is_featured: true, sort_order: 0 },
  { id: 2, quote: 'The best concert in a long, long time.', quote_original: 'Bästa konserten på länge, länge.', language: 'sv', author: 'Fredrik', venue: 'Falkenberg', concert_date: '2026-09-05', is_featured: false, sort_order: 1 },
  { id: 3, quote: 'Amazing show!', quote_original: null, language: null, author: null, venue: null, concert_date: null, is_featured: false, sort_order: 2 },
]

let query
function mockReviews(result) {
  query = { eq: [], order: [] }
  supabase.from.mockImplementation(() => ({
    select: (cols) => {
      query.cols = cols
      const chain = {
        eq: (col, val) => { query.eq.push([col, val]); return chain },
        order: (col) => { query.order.push(col); return Promise.resolve(result) },
      }
      return chain
    },
  }))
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

test('viser sitat, sted, navn og datoblokk, uten oversettelsesmerknad', async () => {
  mockReviews({ data: ROWS, error: null })
  renderPage()
  expect(await screen.findByText(q(ROWS[0].quote))).toBeInTheDocument()
  expect(screen.getByText('Sverre')).toBeInTheDocument()
  expect(screen.getByText('Hamar')).toBeInTheDocument()
  expect(screen.getByText('25')).toBeInTheDocument()
  expect(screen.getByText('OCT')).toBeInTheDocument()
  expect(screen.queryByText(/Translated from/)).not.toBeInTheDocument()
  expect(screen.queryByText(ROWS[0].quote_original)).not.toBeInTheDocument()
})

test('rekkefølgen følger admin, og utvalgte er ikke flyttet først', async () => {
  mockReviews({ data: [ROWS[1], ROWS[0]], error: null })
  renderPage()
  await screen.findByText(q(ROWS[0].quote))
  const items = [...screen.getByRole('main').querySelectorAll('li')].map((li) => li.textContent)
  expect(items[0]).toContain('Fredrik')
  expect(items[1]).toContain('Sverre')
})

test('sitat uten navn og dato får fallback-navn', async () => {
  mockReviews({ data: [ROWS[2]], error: null })
  renderPage()
  expect(await screen.findByText(q('Amazing show!'))).toBeInTheDocument()
  expect(screen.getByText('Audience member')).toBeInTheDocument()
})

test('tom liste og feil gir tom-melding i stedet for å krasje', async () => {
  mockReviews({ data: null, error: { message: 'nope' } })
  renderPage()
  expect(await screen.findByText('No reviews have been added yet.')).toBeInTheDocument()
})

test('datodeler', () => {
  expect(concertDateParts('2025-10-01')).toEqual({ day: '01', month: 'OCT', year: '2025' })
  expect(concertDateParts(null)).toBeNull()
  expect(concertDateParts('2025-10')).toBeNull()
})
