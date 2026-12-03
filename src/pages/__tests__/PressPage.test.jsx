import { render, screen, waitFor, fireEvent } from '@testing-library/react'
import { MemoryRouter } from 'react-router-dom'
import { HelmetProvider } from 'react-helmet-async'
import { existsSync, readFileSync } from 'node:fs'
import { crc32 } from 'node:zlib'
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
import PressPage, { LOGOS, ZIP_FILE } from '../PressPage'
import { ZIP_NAME, collectFiles, createZip, readZipEntries } from '../../../scripts/build-press-zip.js'

// select() gir et promise som også har .order(), så samme mock dekker alle tabellene.
function result(data) {
  const p = Promise.resolve({ data, error: null })
  p.order = () => p
  p.eq = () => p
  return p
}

function mockTables({ documents = [], texts = [], links = [], quotes = [] } = {}) {
  const byTable = { presskit_files: documents, press_texts: texts, press_links: links, reviews: quotes }
  supabase.from.mockImplementation((table) => ({
    select: () => result(byTable[table] ?? []),
  }))
}

function mockDocuments(rows) {
  mockTables({ documents: rows })
}

beforeEach(() => {
  mockDocuments([])
})

function renderPage() {
  return render(
    <HelmetProvider>
      <MemoryRouter>
        <PressPage />
      </MemoryRouter>
    </HelmetProvider>
  )
}

/** Leser bredde og høyde fra IHDR-blokka i en PNG. */
function pngSize(path) {
  const buf = readFileSync(path)
  return { width: buf.readUInt32BE(16), height: buf.readUInt32BE(20) }
}

const linkedFiles = LOGOS.flatMap((logo) => logo.files.map((f) => f.file))

test('alle nedlastingslenker peker på filer som finnes i public/', async () => {
  renderPage()
  await screen.findByRole('heading', { name: 'Logo' })

  const hrefs = screen
    .getAllByRole('link')
    .map((a) => a.getAttribute('href'))
    .filter((href) => href?.startsWith('/press/') && href !== ZIP_FILE)

  expect(hrefs).toEqual(expect.arrayContaining(linkedFiles))

  for (const href of hrefs) {
    expect(existsSync(`public${href}`), `mangler fil: public${href}`).toBe(true)
  }
})

test('previewbildene finnes', async () => {
  const { container } = renderPage()
  await screen.findByRole('heading', { name: 'Logo' })

  const sources = [...container.querySelectorAll('img')].map((img) => img.getAttribute('src'))
  expect(sources).toEqual(expect.arrayContaining(LOGOS.map((logo) => logo.preview)))

  for (const src of sources) {
    expect(existsSync(`public${src}`), `mangler fil: public${src}`).toBe(true)
  }
})

// BRANDING.md ber et menneske oppdatere disse tallene for hånd ved logobytte.
test('pikselmålene på siden stemmer med filene på disk', () => {
  for (const logo of LOGOS) {
    for (const { file, meta } of logo.files) {
      if (!file.endsWith('.png')) continue

      const { width, height } = pngSize(`public${file}`)
      expect(meta, `feil mål oppgitt for ${file}`).toBe(`${width} × ${height}`)
    }
  }
})

test('ZIP-en bygges med nøyaktig de filene siden lenker til', () => {
  expect(ZIP_FILE.endsWith(`/${ZIP_NAME}`)).toBe(true)

  const entries = readZipEntries(createZip(collectFiles()))

  const inZip = entries.map((e) => e.name).sort()
  const onPage = linkedFiles.map((f) => f.split('/').pop()).sort()
  expect(inZip).toEqual(onPage)

  for (const entry of entries) {
    const data = readFileSync(`public/press/logo/${entry.name}`)
    expect(entry.size, `feil størrelse i ZIP for ${entry.name}`).toBe(data.length)
    expect(entry.crc, `feil innhold i ZIP for ${entry.name}`).toBe(crc32(data))
  }
})

test('siden tilbyr begge variantene som PNG i to størrelser og vektor-PDF', () => {
  for (const logo of LOGOS) {
    const labels = logo.files.map((f) => f.label)
    expect(labels, `${logo.name} mangler en variant`).toEqual([
      'PNG — black background, small',
      'PNG — black background, large',
      'PNG — transparent, small',
      'PNG — transparent, large',
      'PDF — vector, for print',
    ])
  }
})

test('dokumentseksjonen vises ikke når bandet ikke har lastet opp noe', async () => {
  renderPage()

  await waitFor(() => expect(screen.getByText('Using the logo')).toBeInTheDocument())
  expect(screen.queryByText('Documents')).not.toBeInTheDocument()
})

test('dokumenter fra admin vises i sortert rekkefølge, med filtype', async () => {
  mockDocuments([
    { id: 2, label: 'Stageplot', storage_path: '2-stageplot.png', category: 'press', sort_order: 1, created_at: '2026-01-02' },
    { id: 1, label: 'Teknisk rider', storage_path: '1-rider.pdf', category: 'press', sort_order: 0, created_at: '2026-01-01' },
    { id: 3, label: 'Inputliste', storage_path: '3-input.pdf', category: 'technical', sort_order: 2, created_at: '2026-01-03' },
  ])

  renderPage()

  const links = await screen.findAllByRole('link', { name: /Teknisk rider|Stageplot/ })
  expect(links.map((a) => a.textContent)).toEqual(['Teknisk riderPDF', 'StageplotPNG'])
  expect(links[0]).toHaveAttribute('href', 'https://supabase.test/1-rider.pdf')
  expect(screen.queryByText('Inputliste')).not.toBeInTheDocument()
})

test('presseskriv og lenker vises ikke før de er lagt inn', async () => {
  renderPage()
  await waitFor(() => expect(screen.getByText('Using the logo')).toBeInTheDocument())
  expect(screen.queryByRole('heading', { name: 'Press texts' })).not.toBeInTheDocument()
  expect(screen.queryByRole('heading', { name: 'Links' })).not.toBeInTheDocument()
  expect(screen.queryByRole('navigation', { name: 'Sections on this page' })).not.toBeInTheDocument()
})

test('presseskriv vises ett språk om gangen, tomme tekster skjules', async () => {
  mockTables({
    texts: [
      { key: 'short_en', body: 'Shine On You is a tribute band.' },
      { key: 'long_en', body: '   ' },
      { key: 'short_no', body: 'Shine On You er et tributeband.' },
      { key: 'short_sv', body: 'Shine On You är ett tributeband.' },
    ],
  })
  renderPage()

  expect(await screen.findByRole('heading', { name: 'Press texts' })).toBeInTheDocument()
  const tabs = screen.getAllByRole('tab')
  expect(tabs.map((t) => t.textContent)).toEqual(['English', 'Norsk', 'Svenska'])
  expect(tabs[0]).toHaveAttribute('aria-selected', 'true')

  expect(screen.getByText('Shine On You is a tribute band.')).toBeInTheDocument()
  expect(screen.queryByText('Shine On You er et tributeband.')).not.toBeInTheDocument()
  expect(screen.queryByText('Long')).not.toBeInTheDocument()

  fireEvent.click(screen.getByRole('tab', { name: 'Svenska' }))
  expect(screen.getByRole('tabpanel')).toHaveAttribute('lang', 'sv')
  expect(screen.getByText('Shine On You är ett tributeband.')).toBeInTheDocument()
  expect(screen.queryByText('Shine On You is a tribute band.')).not.toBeInTheDocument()
})

test('snarveiene øverst peker bare på seksjoner som finnes', async () => {
  mockTables({ texts: [{ key: 'short_en', body: 'Tekst.' }] })
  renderPage()

  const nav = await screen.findByRole('navigation', { name: 'Sections on this page' })
  await waitFor(() => expect(nav.querySelectorAll('a')).toHaveLength(2))
  expect([...nav.querySelectorAll('a')].map((a) => a.getAttribute('href'))).toEqual(['#press-texts', '#logo'])
  expect(document.getElementById('press-texts')).not.toBeNull()
  expect(document.getElementById('logo')).not.toBeNull()
})

test('kopier-knappen legger teksten på utklippstavla', async () => {
  const writeText = vi.fn().mockResolvedValue()
  Object.assign(navigator, { clipboard: { writeText } })
  mockTables({ texts: [{ key: 'short_en', body: 'Kort tekst.' }] })
  renderPage()

  fireEvent.click(await screen.findByRole('button', { name: 'Copy text' }))
  await waitFor(() => expect(writeText).toHaveBeenCalledWith('Kort tekst.'))
  expect(await screen.findByRole('button', { name: 'Copied ✓' })).toBeInTheDocument()
})

test('lenkene vises i rekkefølge med domene, og åpnes i ny fane', async () => {
  mockTables({
    links: [
      { id: 1, label: 'YouTube', url: 'https://www.youtube.com/@shineonyouband', sort_order: 0 },
      { id: 2, label: 'Spotify', url: 'https://open.spotify.com/artist/x', sort_order: 1 },
    ],
  })
  renderPage()

  const yt = await screen.findByRole('link', { name: /YouTube/ })
  expect(yt).toHaveTextContent('YouTubeyoutube.com')
  expect(yt).toHaveAttribute('target', '_blank')
  expect(screen.getByRole('link', { name: /Spotify/ })).toHaveTextContent('open.spotify.com')
})

test('utvalgte sitater vises med kilde og kan kopieres ferdig formatert', async () => {
  const writeText = vi.fn().mockResolvedValue()
  Object.assign(navigator, { clipboard: { writeText } })
  mockTables({
    quotes: [
      { id: 1, quote: 'Goosebumps from the first note!', author: 'Kari N.', venue: 'Hamar', concert_date: '2025-10-11' },
      { id: 2, quote: 'Like hearing the original.', author: null, venue: null, concert_date: null },
    ],
  })
  renderPage()

  expect(await screen.findByRole('heading', { name: 'What audiences say' })).toBeInTheDocument()
  expect(screen.getByText('Kari N., Hamar · Oct 2025')).toBeInTheDocument()
  expect(screen.getByText('Audience member')).toBeInTheDocument()

  fireEvent.click(screen.getAllByRole('button', { name: 'Copy quote' })[0])
  await waitFor(() => expect(writeText).toHaveBeenCalledWith('“Goosebumps from the first note!” – Kari N., Hamar · Oct 2025'))
  expect([...screen.getByRole('navigation', { name: 'Sections on this page' }).querySelectorAll('a')].map((a) => a.textContent))
    .toEqual(['Quotes', 'Logo'])
})

test('faktaboks, kampanjepakke og kontakt vises når de er fylt ut', async () => {
  mockTables({
    texts: [
      { key: 'facts', body: 'Founded: 2017\nDuration: 2 × 50 min' },
      { key: 'contacts', body: 'Booking: shineonyouband@gmail.com' },
      { key: 'campaign_ticket_no', body: 'Billetter: [BILLETTLENKE]' },
      { key: 'campaign_post1_sv', body: 'Biljetterna är släppta!' },
      { key: 'campaign_post2_sv', body: '  ' },
    ],
  })
  renderPage()

  expect(await screen.findByRole('heading', { name: 'Facts' })).toBeInTheDocument()
  expect(screen.getByText('Founded')).toBeInTheDocument()
  expect(screen.getByText('2 × 50 min')).toBeInTheDocument()
  expect(screen.getByRole('link', { name: 'shineonyouband@gmail.com' }))
    .toHaveAttribute('href', 'mailto:shineonyouband@gmail.com')

  expect(screen.getByRole('heading', { name: 'Campaign kit' })).toBeInTheDocument()
  expect(screen.getAllByRole('tab').map((t) => t.textContent)).toEqual(['Norsk', 'Svenska'])
  expect(screen.getByText('Billetter: [BILLETTLENKE]')).toBeInTheDocument()
  fireEvent.click(screen.getByRole('tab', { name: 'Svenska' }))
  expect(screen.getByText('Biljetterna är släppta!')).toBeInTheDocument()
  expect(screen.getByText('When tickets go on sale.')).toBeInTheDocument()
  expect(screen.queryByText(/Post 2/)).not.toBeInTheDocument()

  const nav = screen.getByRole('navigation', { name: 'Sections on this page' })
  expect([...nav.querySelectorAll('a')].map((a) => a.textContent)).toEqual(['Facts', 'Campaign kit', 'Logo', 'Contact'])
})

test('sitater med originaltekst viser og kopierer originalen med riktige anførselstegn', async () => {
  const writeText = vi.fn().mockResolvedValue()
  Object.assign(navigator, { clipboard: { writeText } })
  mockTables({
    quotes: [
      { id: 1, quote: 'Best concert in ages.', quote_original: 'Bästa konserten på länge.', language: 'sv', author: 'Jan', venue: 'Göteborg', concert_date: '2025-03-01' },
      { id: 2, quote: 'Goosebumps.', quote_original: 'Gåsehud.', language: 'no', author: null, venue: 'Hamar', concert_date: null },
      { id: 3, quote: 'Brilliant.', quote_original: null, language: null, author: 'Ann', venue: null, concert_date: null },
    ],
  })
  renderPage()

  expect(await screen.findByText('Original · Svenska')).toBeInTheDocument()
  expect(screen.getByText('”Bästa konserten på länge.”').closest('[lang]')).toHaveAttribute('lang', 'sv')
  expect(screen.getByText('«Gåsehud.»')).toBeInTheDocument()
  expect(screen.getAllByRole('button', { name: 'Copy original' })).toHaveLength(2)

  const [sv, no] = screen.getAllByRole('button', { name: 'Copy original' })
  fireEvent.click(sv)
  await waitFor(() => expect(writeText).toHaveBeenCalledWith('”Bästa konserten på länge.” – Jan, Göteborg'))
  fireEvent.click(no)
  await waitFor(() => expect(writeText).toHaveBeenCalledWith('«Gåsehud.» – Hamar'))
})

test('spinneren vises til alt er hentet, så seksjonene ikke dukker opp etter logoene', async () => {
  let release
  const pending = new Promise((resolve) => { release = resolve })
  supabase.from.mockImplementation((table) => ({
    select: () => {
      const p = table === 'press_texts' ? pending.then(() => ({ data: [{ key: 'short_en', body: 'Tekst.' }], error: null })) : result([])
      p.order = () => p
      p.eq = () => p
      return p
    },
  }))
  renderPage()

  expect(screen.getByRole('status', { name: 'Loading press material' })).toBeInTheDocument()
  expect(screen.queryByRole('heading', { name: 'Logo' })).not.toBeInTheDocument()

  release()
  expect(await screen.findByRole('heading', { name: 'Press texts' })).toBeInTheDocument()
  expect(screen.getByRole('heading', { name: 'Logo' })).toBeInTheDocument()
  expect(screen.queryByRole('status')).not.toBeInTheDocument()
})
