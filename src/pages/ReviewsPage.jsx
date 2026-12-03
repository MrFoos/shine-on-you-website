import { useEffect, useState } from 'react'
import Nav from '../components/Nav'
import Footer from '../components/Footer'
import SEO from '../components/SEO'
import { supabase } from '../lib/supabase'
import { concertDateParts } from '../lib/reviews'
import styles from './ReviewsPage.module.css'

// RLS gir anon bare publiserte rader, men filteret står likevel her så siden
// ikke viser utkast hvis policyen en gang endres. Originaltekst og kildelenke
// hentes ikke: siden viser bare den engelske teksten.
const COLUMNS = 'id, quote, author, venue, concert_date, is_featured, sort_order'

function Review({ review }) {
  const date = concertDateParts(review.concert_date)

  return (
    <li className={`${styles.review}${review.is_featured ? ` ${styles.featured}` : ''}`}>
      <div className={styles.dateBlock} aria-hidden={!date}>
        {date && (
          <>
            <span className={styles.day}>{date.day}</span>
            <span className={styles.month}>{date.month}</span>
            <span className={styles.year}>{date.year}</span>
          </>
        )}
      </div>
      <figure className={styles.body}>
        <blockquote className={styles.quote}>
          <p>“{review.quote}”</p>
        </blockquote>
        <figcaption className={styles.caption}>
          {review.venue && <span className={styles.venue}>{review.venue}</span>}
          <span className={styles.author}>{review.author || 'Audience member'}</span>
        </figcaption>
      </figure>
    </li>
  )
}

export default function ReviewsPage() {
  const [reviews, setReviews] = useState([])
  const [loading, setLoading] = useState(true)

  useEffect(() => {
    supabase
      .from('reviews')
      .select(COLUMNS)
      .eq('is_published', true)
      .order('sort_order')
      .then(({ data }) => {
        setReviews(data ?? [])
        setLoading(false)
      })
  }, [])

  return (
    <div className="container">
      <SEO
        title="Reviews – What the Audience Says"
        description="What audiences in Norway and Sweden say after a Shine On You concert – the Pink Floyd tribute band."
        canonicalPath="/reviews"
      />
      <Nav />
      <main id="main-content">
        <section className={styles.reviewsPage}>
          <h1>What the audience says</h1>

          {loading ? (
            <div role="status" aria-label="Loading reviews"><div className="events-spinner" /></div>
          ) : reviews.length === 0 ? (
            <p className={styles.empty}>No reviews have been added yet.</p>
          ) : (
            <ul className={styles.list}>
              {reviews.map((r) => <Review key={r.id} review={r} />)}
            </ul>
          )}
        </section>
      </main>
      <Footer />
    </div>
  )
}
