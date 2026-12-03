import { useEffect, useState } from 'react'
import { Helmet } from 'react-helmet-async'
import { Link } from 'react-router-dom'
import Nav from '../components/Nav'
import Footer from '../components/Footer'
import SEO from '../components/SEO'
import { supabase } from '../lib/supabase'
import { sortPressKitFiles } from '../lib/presskit'
import { formatKicker } from '../lib/reviews'
import {
  CAMPAIGN_LANGUAGES,
  CAMPAIGN_TEXTS,
  PRESS_LANGUAGES,
  PRESS_TEXTS,
  documentsIn,
  displayHost,
  parseFactLines,
  wordCount,
} from '../lib/press'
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

/**
 * Faner per språk; bare ett språk vises om gangen, ellers blir siden svært lang.
 * `groups` er [{ lang, code, items }], uten tomme grupper.
 */
function LanguageTabs({ id, groups, renderItem }) {
  const [active, setActive] = useState(null)
  const current = groups.find((g) => g.code === active) ?? groups[0]
  return (
    <>
      <div className={styles.langTabs} role="tablist" aria-label="Language">
        {groups.map((group) => (
          <button
            key={group.code}
            type="button"
            role="tab"
            id={`${id}-tab-${group.code}`}
            aria-selected={group.code === current.code}
            aria-controls={`${id}-panel-${group.code}`}
            className={styles.langTab}
            onClick={() => setActive(group.code)}
          >
            {group.lang}
          </button>
        ))}
      </div>
      <section
        role="tabpanel"
        id={`${id}-panel-${current.code}`}
        aria-labelledby={`${id}-tab-${current.code}`}
        lang={current.code}
      >
        {current.items.map(renderItem)}
      </section>
    </>
  )
}

/** Gjør e-postadresser og nettadresser i en verdi klikkbare. */
function linkify(value) {
  if (/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(value)) return <a href={`mailto:${value}`}>{value}</a>
  if (/^https?:\/\/\S+$/.test(value)) return <a href={value} target="_blank" rel="noreferrer">{value}</a>
  return value
}

function FactList({ text }) {
  return (
    <dl className={styles.facts}>
      {parseFactLines(text).map(({ label, value }, i) => (
        <div key={i} className={styles.factRow}>
          {label && <dt>{label}</dt>}
          <dd>{linkify(value)}</dd>
        </div>
      ))}
    </dl>
  )
}

/** «Kari N., Hamar · Oct 2025», med «Audience member» når navnet mangler, som på /reviews. */
function quoteAttribution(q) {
  return [q.author || 'Audience member', formatKicker(q)].filter(Boolean).join(', ')
}

// Originalspråket til sitatene, med anførselstegnene som brukes på det språket.
const ORIGINAL_LANGUAGES = {
  no: { name: 'Norsk', open: '«', close: '»' },
  sv: { name: 'Svenska', open: '”', close: '”' },
  da: { name: 'Dansk', open: '»', close: '«' },
}

/** Originalteksten klar til å limes inn, eller null for sitater skrevet på engelsk. */
function originalQuote(q) {
  const lang = ORIGINAL_LANGUAGES[q.language]
  const text = q.quote_original?.trim()
  if (!lang || !text) return null
  // Uten måned: «Oct 2025» er engelsk og passer ikke i en norsk eller svensk tekst.
  const source = [q.author || null, q.venue].filter(Boolean).join(', ')
  return {
    ...lang,
    code: q.language,
    text,
    copy: `${lang.open}${text}${lang.close}${source ? ` – ${source}` : ''}`,
  }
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

function PressText({ title, note, body }) {
  return (
    <article className={styles.textCard}>
      <div className={styles.textHead}>
        <h4>{title} <span className={styles.fileMeta}>· {wordCount(body)} words</span></h4>
        <CopyButton text={body} />
      </div>
      {note && <p className={styles.textNote}>{note}</p>}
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

  // Alt vises samlet når hentingen er ferdig. Ellers står logoene alene først,
  // og seksjonene over dukker opp og dytter dem nedover.
  const [loading, setLoading] = useState(true)

  useEffect(() => {
    Promise.allSettled([
      supabase
        .from('presskit_files')
        .select('*')
        .then(({ data }) => setDocuments(sortPressKitFiles(documentsIn(data, 'press')))),
      supabase
        .from('press_texts')
        .select('key, body')
        .then(({ data }) => setTexts(Object.fromEntries((data ?? []).map((r) => [r.key, r.body])))),
      supabase
        .from('press_links')
        .select('id, label, url, sort_order')
        .order('sort_order')
        .then(({ data }) => setLinks(data ?? [])),
      supabase
        .from('reviews')
        .select('id, quote, quote_original, language, author, venue, concert_date')
        .eq('is_published', true)
        .eq('is_featured', true)
        .order('sort_order')
        .then(({ data }) => setQuotes(data ?? [])),
    ]).then(() => setLoading(false))
  }, [])

  const groupTexts = (defs, languages) => languages
    .map(({ lang, code }) => ({
      lang,
      code,
      items: defs.filter((t) => t.lang === lang && texts[t.key]?.trim()),
    }))
    .filter((g) => g.items.length > 0)
  const textGroups = groupTexts(PRESS_TEXTS, PRESS_LANGUAGES)
  const campaignGroups = groupTexts(CAMPAIGN_TEXTS, CAMPAIGN_LANGUAGES)
  const facts = texts.facts?.trim()
  const contacts = texts.contacts?.trim()

  const sections = [
    textGroups.length > 0 && { id: 'press-texts', label: 'Press texts' },
    facts && { id: 'facts', label: 'Facts' },
    quotes.length > 0 && { id: 'quotes', label: 'Quotes' },
    campaignGroups.length > 0 && { id: 'campaign', label: 'Campaign kit' },
    links.length > 0 && { id: 'links', label: 'Links' },
    { id: 'logo', label: 'Logo' },
    documents.length > 0 && { id: 'documents', label: 'Documents' },
    contacts && { id: 'contact', label: 'Contact' },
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

          {loading ? (
            <div role="status" aria-label="Loading press material"><div className="events-spinner" /></div>
          ) : (
          <>
            {sections.length > 1 && (
              <nav className={styles.jumpNav} aria-label="Sections on this page">
                {sections.map((sec) => (
                  <a key={sec.id} href={`#${sec.id}`}>{sec.label}</a>
                ))}
              </nav>
            )}

            {textGroups.length > 0 && (
              <div id="press-texts" className={styles.texts}>
                <h2>Press texts</h2>
                <LanguageTabs
                  id="lang"
                  groups={textGroups}
                  renderItem={(t) => <PressText key={t.key} title={t.title} body={texts[t.key]} />}
                />
              </div>
            )}

            {facts && (
              <div id="facts" className={styles.texts}>
                <h2>Facts</h2>
                <FactList text={facts} />
              </div>
            )}

            {quotes.length > 0 && (
              <div id="quotes" className={styles.texts}>
                <h2>What audiences say</h2>
                <p className={styles.sectionNote}>
                  Free to use on ticket pages, posters and social media. Quotes first written in
                  Norwegian or Swedish include the original, for local campaigns.
                </p>
                {quotes.map((q) => {
                  const attribution = quoteAttribution(q)
                  const original = originalQuote(q)
                  return (
                    <figure key={q.id} className={styles.textCard}>
                      <blockquote className={styles.quote}>“{q.quote}”</blockquote>
                      <div className={styles.textHead}>
                        <figcaption className={styles.fileMeta}>{attribution}</figcaption>
                        <CopyButton text={`“${q.quote}” – ${attribution}`} label="Copy quote" />
                      </div>
                      {original && (
                        <div className={styles.original} lang={original.code}>
                          <p className={styles.originalLabel}>Original · {original.name}</p>
                          <blockquote className={styles.originalQuote}>
                            {original.open}{original.text}{original.close}
                          </blockquote>
                          <div className={styles.textHead}>
                            <span />
                            <CopyButton text={original.copy} label="Copy original" />
                          </div>
                        </div>
                      )}
                    </figure>
                  )
                })}
              </div>
            )}

            {campaignGroups.length > 0 && (
              <div id="campaign" className={styles.texts}>
                <h2>Campaign kit</h2>
                <p className={styles.sectionNote}>
                  Ready-made texts for promoters, one for each stage of the campaign. Fill in the parts
                  in [brackets]; quotes are in the section above. Posters and graphics are under
                  Documents, photos and reels in the <Link to="/media">media bank</Link>.
                </p>
                <LanguageTabs
                  id="campaign"
                  groups={campaignGroups}
                  renderItem={(t) => (
                    <PressText key={t.key} title={t.title} note={t.when} body={texts[t.key]} />
                  )}
                />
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

            {contacts && (
              <div id="contact" className={styles.contact}>
                <h2>Contact</h2>
                <FactList text={contacts} />
              </div>
            )}
          </>
          )}
        </section>
      </main>
      <Footer />
    </div>
  )
}
