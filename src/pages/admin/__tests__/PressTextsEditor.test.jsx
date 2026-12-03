import { render, screen, waitFor, fireEvent } from '@testing-library/react'
import { vi } from 'vitest'
import PressTextsEditor from '../PressTextsEditor'

vi.mock('../../../lib/supabase', () => ({
  supabase: { from: vi.fn() },
}))

import { supabase } from '../../../lib/supabase'

function mockTable({ select = { data: [{ key: 'short_en', body: 'One two three' }], error: null }, write = { error: null } } = {}) {
  const calls = { upsert: [] }
  supabase.from.mockImplementation(() => ({
    select: () => Promise.resolve(select),
    upsert: (rows, opts) => { calls.upsert.push({ rows, opts }); return Promise.resolve(write) },
  }))
  return calls
}

beforeEach(() => vi.clearAllMocks())

test('viser tekstene med ordtelling', async () => {
  mockTable()
  render(<PressTextsEditor />)
  expect(await screen.findByDisplayValue('One two three')).toBeInTheDocument()
  expect(screen.getByText('3 ord (mål: ca. 50)')).toBeInTheDocument()
})

test('lagre er sperret til noe er endret, og sender bare endrede tekster', async () => {
  const calls = mockTable()
  render(<PressTextsEditor />)
  await screen.findByDisplayValue('One two three')

  const button = screen.getByRole('button', { name: 'Lagre presseskriv' })
  expect(button).toBeDisabled()

  fireEvent.change(screen.getByLabelText('Norsk – kort'), { target: { value: 'Ny tekst' } })
  fireEvent.click(button)

  await waitFor(() => expect(calls.upsert).toHaveLength(1))
  expect(calls.upsert[0].rows).toEqual([expect.objectContaining({ key: 'short_no', body: 'Ny tekst' })])
  expect(calls.upsert[0].opts).toEqual({ onConflict: 'key' })
})

test('feltene er sperret når hentingen feiler', async () => {
  mockTable({ select: { data: null, error: { message: 'permission denied' } } })
  render(<PressTextsEditor />)
  expect(await screen.findByText(/Kunne ikke hente presseskrivene/)).toBeInTheDocument()
  expect(screen.getByLabelText('English – short')).toBeDisabled()
})
