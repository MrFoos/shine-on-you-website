import { render, screen } from '@testing-library/react'
import { MemoryRouter } from 'react-router-dom'
import { HelmetProvider } from 'react-helmet-async'
import { vi } from 'vitest'

vi.mock('../../lib/supabase', () => ({
  supabase: { from: vi.fn() },
}))

import { supabase } from '../../lib/supabase'
import ReviewsPage from '../ReviewsPage'
import { formatConcertMonth, formatWhereWhen } from '../../lib/reviews'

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

test('henter bare publiserte sitater i admin-rekkefølge, uten kildelenke', async () => {
  mockReviews({ data: ROWS, error: null })
  renderPage()
  await screen.findByText(ROWS[0].quote)
  expect(query.eq).toContainEqual(['is_published', true])
  expect(query.order).toEqual(['sort_order'])
  expect(query.cols).not.toContain('source_url')
})

test('viser oversettelse med original, sted og måned', async () => {
  mockReviews({ data: ROWS, error: null })
  renderPage()
  expect(await screen.findByText(ROWS[0].quote)).toBeInTheDocument()
  expect(screen.getByText('Translated from Norwegian')).toBeInTheDocument()
  expect(screen.getByText('Translated from Swedish')).toBeInTheDocument()
  expect(screen.getByText(ROWS[0].quote_original)).toBeInTheDocument()
  expect(screen.getByText('Hamar, Oct 2025')).toBeInTheDocument()
})

test('sitat uten navn og original får ingen oversettelsesmerknad', async () => {
  mockReviews({ data: [ROWS[2]], error: null })
  renderPage()
  expect(await screen.findByText('Amazing show!')).toBeInTheDocument()
  expect(screen.getByText('Audience member')).toBeInTheDocument()
  expect(screen.queryByText(/Translated from/)).not.toBeInTheDocument()
})

test('tom liste og feil gir tom-melding i stedet for å krasje', async () => {
  mockReviews({ data: null, error: { message: 'nope' } })
  renderPage()
  expect(await screen.findByText('No reviews have been added yet.')).toBeInTheDocument()
})

test('formatering av sted og dato', () => {
  expect(formatConcertMonth('2025-10-01')).toBe('Oct 2025')
  expect(formatConcertMonth(null)).toBeNull()
  expect(formatWhereWhen({ venue: 'Vara', concert_date: null })).toBe('Vara')
  expect(formatWhereWhen({ venue: null, concert_date: null })).toBe('')
})
