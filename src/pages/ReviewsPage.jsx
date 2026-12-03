import { useEffect, useState } from 'react'
import Nav from '../components/Nav'
import Footer from '../components/Footer'
import SEO from '../components/SEO'
import { supabase } from '../lib/supabase'
import { distributeColumns, formatKicker } from '../lib/reviews'
import styles from './ReviewsPage.module.css'

// RLS gir anon bare publiserte rader, men filteret står likevel her så siden
// ikke viser utkast hvis policyen en gang endres. Originaltekst og kildelenke
// hentes ikke: siden viser bare den engelske teksten.
const COLUMNS = 'id, quote, author, venue, concert_date, is_featured, sort_order'

// Samme brytepunkter som CSS-en under; kolonnene fordeles i JS så rekkefølgen
// fra admin leses rad for rad.
const BREAKPOINTS = [
  { query: '(min-width: 1100px)', columns: 3 },
  { query: '(min-width: 700px)', columns: 2 },
]

function columnsForViewport() {
  if (typeof window === 'undefined' || !window.matchMedia) return 1
  return BREAKPOINTS.find((b) => window.matchMedia(b.query).matches)?.columns ?? 1
}

function useColumnCount() {
  const [count, setCount] = useState(columnsForViewport)
  useEffect(() => {
    if (!window.matchMedia) return
    const update = () => setCount(columnsForViewport())
    const lists = BREAKPOINTS.map((b) => window.matchMedia(b.query))
    lists.forEach((l) => l.addEventListener?.('change', update))
    return () => lists.forEach((l) => l.removeEventListener?.('change', update))
  }, [])
  return count
}

function ReviewCard({ review }) {
  const kicker = formatKicker(review)
  return (
    <figure className={`${styles.card}${review.is_featured ? ` ${styles.featured}` : ''}`}>
      {kicker && <p className={styles.kicker}>{kicker}</p>}
      <blockquote className={styles.quote}>
        <p>“{review.quote}”</p>
      </blockquote>
      <figcaption className={styles.author}>{review.author || 'Audience member'}</figcaption>
    </figure>
  )
}

export default function ReviewsPage() {
  const [reviews, setReviews] = useState([])
  const [background, setBackground] = useState(null)
  const [loading, setLoading] = useState(true)
  const [failed, setFailed] = useState(false)
  const columnCount = useColumnCount()

  useEffect(() => {
    Promise.all([
      supabase.from('reviews').select(COLUMNS).eq('is_published', true).order('sort_order'),
      supabase
        .from('settings')
        .select('reviews_background_image, reviews_background_credit, reviews_overlay_opacity, reviews_card_opacity')
        .eq('id', 1)
        .single(),
    ])
      .then(([{ data: rows, error }, { data: settings }]) => {
        // En feil her er ofte manglende GRANT eller RLS; vis den i stedet for å
        // late som det ikke finnes sitater. Bakgrunnen er valgfri og feiler stille.
        if (error) {
          console.error('[reviews]', error.message)
          setFailed(true)
        }
        setReviews(rows ?? [])
        setBackground(settings ?? null)
      })
      .catch((err) => {
        console.error('[reviews]', err)
        setFailed(true)
      })
      .finally(() => setLoading(false))
  }, [])

  const bgImage = background?.reviews_background_image || null
  const overlay = background?.reviews_overlay_opacity ?? 0.55
  const credit = background?.reviews_background_credit || ''
  const cardOpacity = background?.reviews_card_opacity ?? 0.72

  return (
    <div className="container">
      <SEO
        title="Reviews – What the Audience Says"
        description="What audiences in Norway and Sweden say after a Shine On You concert – the Pink Floyd tribute band."
        canonicalPath="/reviews"
      />
      <Nav />
      <main id="main-content" className={styles.stage}>
        {/* Bildet ligger i et sticky lag som følger med mens man scroller gjennom
            kortene, i stedet for å strekkes over hele den lange seksjonen. */}
        <div className={styles.backdrop} aria-hidden="true">
          {bgImage && <div className={styles.image} style={{ backgroundImage: `url(${JSON.stringify(bgImage)})` }} />}
          <div className={styles.overlay} style={{ background: `rgba(0, 0, 0, ${overlay})` }} />
        </div>

        <section className={styles.content} style={{ '--card-bg-alpha': cardOpacity }}>
          <p className={styles.eyebrow}>Reviews</p>
          <h1 className={styles.heading}>What the audience says</h1>

          {loading ? (
            <div role="status" aria-label="Loading reviews"><div className="events-spinner" /></div>
          ) : failed ? (
            <p className={styles.empty}>Reviews could not be loaded right now. Please try again later.</p>
          ) : reviews.length === 0 ? (
            <p className={styles.empty}>No reviews have been added yet.</p>
          ) : (
            <div className={styles.grid} style={{ '--columns': columnCount }}>
              {distributeColumns(reviews, columnCount).map((column, i) => (
                <div key={i} className={styles.column}>
                  {column.map((r) => <ReviewCard key={r.id} review={r} />)}
                </div>
              ))}
            </div>
          )}

          {bgImage && credit && <p className={styles.credit}>Photo: {credit}</p>}
        </section>
      </main>
      <Footer />
    </div>
  )
}
