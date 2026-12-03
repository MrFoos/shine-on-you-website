import { render, screen, waitFor, fireEvent } from '@testing-library/react'
import { vi } from 'vitest'
import ReviewsManager from '../ReviewsManager'

vi.mock('../../../lib/supabase', () => ({
  supabase: { from: vi.fn() },
}))

import { supabase } from '../../../lib/supabase'

const ROWS = [
  { id: 1, quote: 'Gåsehud fra første tone!', author: 'Kari N.', source: 'facebook', venue: 'Hamar kulturhus', concert_date: '2026-10-10', is_published: true, is_featured: true, sort_order: 0 },
  { id: 2, quote: 'Som å høre originalen.', author: null, source: 'anmeldelse', venue: null, concert_date: null, is_published: false, is_featured: false, sort_order: 1 },
]

// Bakgrunnsredigeringen øverst i fanen leser settings.
const SETTINGS = {
  select: () => ({ eq: () => ({ single: () => Promise.resolve({ data: {}, error: null }) }) }),
  update: () => ({ eq: () => Promise.resolve({ error: null }) }),
}

function mockTable({ select = { data: ROWS, error: null }, write = { error: null } } = {}) {
  const calls = { insert: [], update: [], delete: [] }
  supabase.from.mockImplementation((table) => table === 'settings' ? SETTINGS : ({
    select: () => ({ order: () => Promise.resolve(select) }),
    insert: (rows) => { calls.insert.push(rows); return Promise.resolve(write) },
    update: (patch) => ({ eq: (_col, id) => { calls.update.push({ patch, id }); return Promise.resolve(write) } }),
    delete: () => ({ eq: (_col, id) => { calls.delete.push(id); return Promise.resolve(write) } }),
  }))
  return calls
}

beforeEach(() => {
  vi.clearAllMocks()
  vi.spyOn(window, 'confirm').mockReturnValue(true)
})

test('viser sitatene med tellere', async () => {
  mockTable()
  render(<ReviewsManager />)
  expect(await screen.findByText('Gåsehud fra første tone!')).toBeInTheDocument()
  expect(screen.getByText('2 sitater · 1 publisert · 1 utvalgt')).toBeInTheDocument()
  expect(screen.getByText(/Anonym/)).toBeInTheDocument()
})

test('viser feilmelding når henting feiler', async () => {
  mockTable({ select: { data: null, error: { message: 'relation "reviews" does not exist' } } })
  render(<ReviewsManager />)
  expect(await screen.findByText(/Kunne ikke hente sitatene/)).toBeInTheDocument()
})

test('nytt sitat lagres med tomme felt som null og havner sist', async () => {
  const calls = mockTable()
  render(<ReviewsManager />)
  await screen.findByText('Gåsehud fra første tone!')

  fireEvent.change(screen.getByLabelText('Sitat'), { target: { value: '  Helt rått!  ' } })
  fireEvent.click(screen.getByRole('button', { name: 'Legg til sitat' }))

  await waitFor(() => expect(calls.insert).toHaveLength(1))
  expect(calls.insert[0][0]).toMatchObject({
    quote: 'Helt rått!',
    author: null,
    source_url: null,
    concert_date: null,
    quote_original: null,
    language: null,
    is_published: false,
    sort_order: 2,
  })
})

test('oversatt sitat lagrer original og språk', async () => {
  const calls = mockTable()
  render(<ReviewsManager />)
  await screen.findByText('Gåsehud fra første tone!')

  expect(screen.queryByLabelText('Originaltekst')).not.toBeInTheDocument()
  fireEvent.change(screen.getByLabelText('Originalspråk'), { target: { value: 'sv' } })
  fireEvent.change(screen.getByLabelText('Originaltekst'), { target: { value: 'Bästa konserten på länge.' } })
  fireEvent.change(screen.getByLabelText('Engelsk oversettelse'), { target: { value: 'Best concert in ages.' } })
  fireEvent.click(screen.getByRole('button', { name: 'Legg til sitat' }))

  await waitFor(() => expect(calls.insert).toHaveLength(1))
  expect(calls.insert[0][0]).toMatchObject({
    quote: 'Best concert in ages.',
    quote_original: 'Bästa konserten på länge.',
    language: 'sv',
  })
})

test('bytter man tilbake til engelsk, forkastes originalteksten', async () => {
  const calls = mockTable()
  render(<ReviewsManager />)
  await screen.findByText('Gåsehud fra første tone!')

  fireEvent.change(screen.getByLabelText('Originalspråk'), { target: { value: 'no' } })
  fireEvent.change(screen.getByLabelText('Originaltekst'), { target: { value: 'Helt rått' } })
  fireEvent.change(screen.getByLabelText('Originalspråk'), { target: { value: '' } })
  fireEvent.change(screen.getByLabelText('Sitat'), { target: { value: 'Awesome' } })
  fireEvent.click(screen.getByRole('button', { name: 'Legg til sitat' }))

  await waitFor(() => expect(calls.insert).toHaveLength(1))
  expect(calls.insert[0][0]).toMatchObject({ quote_original: null, language: null })
})

test('avkrysning for publisert oppdaterer bare det feltet', async () => {
  const calls = mockTable()
  render(<ReviewsManager />)
  await screen.findByText('Som å høre originalen.')

  const publishedBoxes = screen.getAllByLabelText('Publisert')
  // [0] er i skjemaet, deretter én per rad
  fireEvent.click(publishedBoxes[2])

  await waitFor(() => expect(calls.update).toHaveLength(1))
  expect(calls.update[0]).toEqual({ patch: { is_published: true }, id: 2 })
})

test('rediger fyller skjemaet og lagrer med update', async () => {
  const calls = mockTable()
  render(<ReviewsManager />)
  await screen.findByText('Gåsehud fra første tone!')

  fireEvent.click(screen.getAllByRole('button', { name: 'Rediger' })[0])
  expect(screen.getByLabelText('Navn')).toHaveValue('Kari N.')

  fireEvent.change(screen.getByLabelText('Navn'), { target: { value: 'Kari Nordmann' } })
  fireEvent.click(screen.getByRole('button', { name: 'Lagre endringer' }))

  await waitFor(() => expect(calls.update).toHaveLength(1))
  expect(calls.update[0].id).toBe(1)
  expect(calls.update[0].patch).toMatchObject({ author: 'Kari Nordmann', venue: 'Hamar kulturhus' })
  expect(calls.update[0].patch).not.toHaveProperty('id')
})

test('bakgrunn kan ikke lagres før innstillingene er lest inn', async () => {
  let resolveSettings
  const updates = []
  supabase.from.mockImplementation((table) => table === 'settings'
    ? {
        select: () => ({ eq: () => ({ single: () => new Promise((r) => { resolveSettings = r }) }) }),
        update: (patch) => { updates.push(patch); return { eq: () => Promise.resolve({ error: null }) } },
      }
    : { select: () => ({ order: () => Promise.resolve({ data: [], error: null }) }) })

  render(<ReviewsManager />)
  const button = screen.getByRole('button', { name: 'Lagre bakgrunn' })
  expect(button).toBeDisabled()

  resolveSettings({ data: { reviews_background_image: 'https://x.test/bg.jpg', reviews_background_credit: 'Espen', reviews_overlay_opacity: 0.5, reviews_card_opacity: 0.8 }, error: null })
  await waitFor(() => expect(button).toBeEnabled())

  fireEvent.click(button)
  await waitFor(() => expect(updates).toHaveLength(1))
  expect(updates[0]).not.toHaveProperty('reviews_background_image')
  expect(updates[0]).toMatchObject({ reviews_background_credit: 'Espen', reviews_card_opacity: 0.8 })
})
