import { useEffect, useState } from 'react'
import { Helmet } from 'react-helmet-async'
import { Link } from 'react-router-dom'
import Nav from '../components/Nav'
import Footer from '../components/Footer'
import SEO from '../components/SEO'
import { supabase } from '../lib/supabase'
import { sortPressKitFiles } from '../lib/presskit'
import { formatKicker } from '../lib/reviews'
import { PRESS_LANGUAGES, PRESS_TEXTS, documentsIn, displayHost, wordCount } from '../lib/press'
import styles from './PressPage.module.css'

const BASE = '/press/logo'

export const ZIP_FILE = `${BASE}/shine-on-you-logos.zip`

export const LOGOS = [
  {
    id: 'logo',
    name: 'Primary logo',
    note: 'Wordmark with prism and light beam. Use this by default.',
    preview: `${BASE}/preview-logo.png`,
    // Prismet stikker over og under bokstavene, så motivet må vises høyere enn
    // navnetrekket for at «shine on you» skal bli like stor i de to kortene.
    tallPreview: true,
    files: [
      { label: 'PNG — black background, small', meta: '1200 × 638', file: `${BASE}/shine-on-you-logo-small.png` },
      { label: 'PNG — black background, large', meta: '5367 × 2853', file: `${BASE}/shine-on-you-logo.png` },
      { label: 'PNG — transparent, small', meta: '1200 × 638', file: `${BASE}/shine-on-you-logo-transparent-small.png` },
      { label: 'PNG — transparent, large', meta: '3579 × 1902', file: `${BASE}/shine-on-you-logo-transparent.png` },
      { label: 'PDF — vector, for print', meta: 'Scalable', file: `${BASE}/shine-on-you-logo.pdf` },
    ],
  },
  {
    id: 'wordmark',
    name: 'Wordmark',
    note: 'The name on its own, without the prism. Use this on small surfaces and tight spaces.',
    preview: `${BASE}/preview-wordmark.png`,
    files: [
      { label: 'PNG — black background, small', meta: '1200 × 761', file: `${BASE}/shine-on-you-wordmark-small.png` },
      { label: 'PNG — black background, large', meta: '3854 × 2445', file: `${BASE}/shine-on-you-wordmark.png` },
      { label: 'PNG — transparent, small', meta: '1200 × 650', file: `${BASE}/shine-on-you-wordmark-transparent-small.png` },
      { label: 'PNG — transparent, large', meta: '2601 × 1409', file: `${BASE}/shine-on-you-wordmark-transparent.png` },
      { label: 'PDF — vector, for print', meta: 'Scalable', file: `${BASE}/shine-on-you-wordmark.pdf` },
    ],
  },
]

const GUIDELINES = [
  'The logo is made for dark backgrounds. On a light background, use the PNG with the black background, or place the logo on a black surface.',
  'Do not stretch, rotate, crop or recolour the logo.',
  'Keep clear space around the logo — at least the height of the "s" in "shine" on every side.',
  'For print, use the PDFs. They are vector files and scale to any size without loss of quality.',
]

/** «Kari N., Hamar · Oct 2025», med «Audience member» når navnet mangler, som på /reviews. */
function quoteAttribution(q) {
  return [q.author || 'Audience member', formatKicker(q)].filter(Boolean).join(', ')
}

function CopyButton({ text, label = 'Copy text' }) {
  const [copied, setCopied] = useState(false)
  const copy = async () => {
    try {
      await navigator.clipboard.writeText(text)
      setCopied(true)
      setTimeout(() => setCopied(false), 2000)
    } catch {
      // Uten utklippstavle (http, gammel nettleser) kan teksten fortsatt merkes og kopieres.
    }
  }
  return (
    <button type="button" className={styles.copyBtn} onClick={copy}>
      {copied ? 'Copied ✓' : label}
    </button>
  )
}

function PressText({ title, body }) {
  return (
    <article className={styles.textCard}>
      <div className={styles.textHead}>
        <h4>{title} <span className={styles.fileMeta}>· {wordCount(body)} words</span></h4>
        <CopyButton text={body} />
      </div>
      <p className={styles.textBody}>{body}</p>
    </article>
  )
}

export default function PressPage() {
  // Dokumentene bandet laster opp i admin med kategori «Presse». Rider og
  // stageplot ligger på /tech.
  // Logoene over ligger i repoet, se BRANDING.md for hvorfor.
  const [documents, setDocuments] = useState([])
  // Presseskriv og lenker redigeres i admin. Feiler hentingen, skjules
  // seksjonene; logoene under virker uansett.
  const [texts, setTexts] = useState({})
  const [links, setLinks] = useState([])
  // De utvalgte publikumssitatene fra /reviews, til billettsider og plakater.
  const [quotes, setQuotes] = useState([])
  const [activeLang, setActiveLang] = useState(null)

  useEffect(() => {
    supabase
      .from('presskit_files')
      .select('*')
      .then(({ data }) => setDocuments(sortPressKitFiles(documentsIn(data, 'press'))))
    supabase
      .from('press_texts')
      .select('key, body')
      .then(({ data }) => setTexts(Object.fromEntries((data ?? []).map((r) => [r.key, r.body]))))
    supabase
      .from('press_links')
      .select('id, label, url, sort_order')
      .order('sort_order')
      .then(({ data }) => setLinks(data ?? []))
    supabase
      .from('reviews')
      .select('id, quote, author, venue, concert_date')
      .eq('is_published', true)
      .eq('is_featured', true)
      .order('sort_order')
      .then(({ data }) => setQuotes(data ?? []))
  }, [])

  const textGroups = PRESS_LANGUAGES
    .map(({ lang, code }) => ({
      lang,
      code,
      items: PRESS_TEXTS.filter((t) => t.lang === lang && texts[t.key]?.trim()),
    }))
    .filter((g) => g.items.length > 0)
  const currentGroup = textGroups.find((g) => g.code === activeLang) ?? textGroups[0]

  const sections = [
    currentGroup && { id: 'press-texts', label: 'Press texts' },
    quotes.length > 0 && { id: 'quotes', label: 'Quotes' },
    links.length > 0 && { id: 'links', label: 'Links' },
    { id: 'logo', label: 'Logo' },
    documents.length > 0 && { id: 'documents', label: 'Documents' },
  ].filter(Boolean)

  return (
    <div className="container">
      <SEO
        title="Press"
        description="Press texts, logos and promotional material from Shine On You."
        canonicalPath="/press"
      />
      <Helmet>
        <meta name="robots" content="noindex, nofollow" />
      </Helmet>
      <Nav />
      <main id="main-content">
        <section className={styles.pressPage}>
          <h1>Press</h1>
          <p className={styles.intro}>
            Press texts, logos and promotional material, free to use in coverage, posters and
            programmes. Small is sized for web and screen, large for print and big
            surfaces. Photos, video and reels are in the <Link to="/media">media bank</Link>.
          </p>

          {sections.length > 1 && (
            <nav className={styles.jumpNav} aria-label="Sections on this page">
              {sections.map((sec) => (
                <a key={sec.id} href={`#${sec.id}`}>{sec.label}</a>
              ))}
            </nav>
          )}

          {currentGroup && (
            <div id="press-texts" className={styles.texts}>
              <h2>Press texts</h2>
              {/* Ett språk om gangen, ellers blir siden svært lang. */}
              <div className={styles.langTabs} role="tablist" aria-label="Language">
                {textGroups.map((group) => (
                  <button
                    key={group.code}
                    type="button"
                    role="tab"
                    id={`lang-tab-${group.code}`}
                    aria-selected={group.code === currentGroup.code}
                    aria-controls={`lang-panel-${group.code}`}
                    className={styles.langTab}
                    onClick={() => setActiveLang(group.code)}
                  >
                    {group.lang}
                  </button>
                ))}
              </div>
              <section
                role="tabpanel"
                id={`lang-panel-${currentGroup.code}`}
                aria-labelledby={`lang-tab-${currentGroup.code}`}
                lang={currentGroup.code}
              >
                {currentGroup.items.map((t) => (
                  <PressText key={t.key} title={t.title} body={texts[t.key]} />
                ))}
              </section>
            </div>
          )}

          {quotes.length > 0 && (
            <div id="quotes" className={styles.texts}>
              <h2>What audiences say</h2>
              <p className={styles.sectionNote}>
                Free to use on ticket pages, posters and social media. More on the{' '}
                <Link to="/reviews">reviews page</Link>.
              </p>
              {quotes.map((q) => {
                const attribution = quoteAttribution(q)
                return (
                  <figure key={q.id} className={styles.textCard}>
                    <blockquote className={styles.quote}>“{q.quote}”</blockquote>
                    <div className={styles.textHead}>
                      <figcaption className={styles.fileMeta}>{attribution}</figcaption>
                      <CopyButton text={`“${q.quote}” – ${attribution}`} label="Copy quote" />
                    </div>
                  </figure>
                )
              })}
            </div>
          )}

          {links.length > 0 && (
            <div id="links" className={styles.documents}>
              <h2>Links</h2>
              <ul className={styles.fileList}>
                {links.map((link) => (
                  <li key={link.id}>
                    <a href={link.url} target="_blank" rel="noreferrer" className={styles.fileBtn}>
                      <span className={styles.fileLabel}>{link.label}</span>
                      <span className={styles.fileMeta}>{displayHost(link.url)}</span>
                    </a>
                  </li>
                ))}
              </ul>
            </div>
          )}

          <div id="logo" className={styles.sectionHead}>
            <h2>Logo</h2>
            <a className={styles.zipBtn} href={ZIP_FILE} download>
              Download all logos (ZIP)
            </a>
          </div>

          <div className={styles.logoGrid}>
            {LOGOS.map((logo) => (
              <article key={logo.id} className={styles.logoCard}>
                <div
                  className={[styles.preview, logo.tallPreview ? styles.previewTall : '']
                    .filter(Boolean)
                    .join(' ')}
                >
                  <img src={logo.preview} alt={`Shine On You – ${logo.name}`} />
                </div>
                <h3>{logo.name}</h3>
                <p className={styles.note}>{logo.note}</p>
                <ul className={styles.fileList}>
                  {logo.files.map(({ label, meta, file }) => (
                    <li key={file}>
                      <a
                        href={file}
                        download
                        className={styles.fileBtn}
                        aria-label={`${logo.name} — ${label}, ${meta}`}
                      >
                        <span className={styles.fileLabel}>{label}</span>
                        <span className={styles.fileMeta}>{meta}</span>
                      </a>
                    </li>
                  ))}
                </ul>
              </article>
            ))}
          </div>

          {documents.length > 0 && (
            <div id="documents" className={styles.documents}>
              <h2>Documents</h2>
              <ul className={styles.fileList}>
                {documents.map((doc) => (
                  <li key={doc.id}>
                    <a
                      href={supabase.storage.from('presskit').getPublicUrl(doc.storage_path).data.publicUrl}
                      download
                      className={styles.fileBtn}
                    >
                      <span className={styles.fileLabel}>{doc.label}</span>
                      <span className={styles.fileMeta}>
                        {doc.storage_path.split('.').pop().toUpperCase()}
                      </span>
                    </a>
                  </li>
                ))}
              </ul>
            </div>
          )}

          <div className={styles.guidelines}>
            <h2>Using the logo</h2>
            <ul>
              {GUIDELINES.map((rule) => (
                <li key={rule}>{rule}</li>
              ))}
            </ul>
          </div>
        </section>
      </main>
      <Footer />
    </div>
  )
}
