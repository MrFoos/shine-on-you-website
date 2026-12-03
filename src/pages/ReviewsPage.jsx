import { useEffect, useState } from 'react'
import Nav from '../components/Nav'
import Footer from '../components/Footer'
import SEO from '../components/SEO'
import { supabase } from '../lib/supabase'
import { formatWhereWhen, languageName, splitFeatured } from '../lib/reviews'
import styles from './ReviewsPage.module.css'

// RLS gir anon bare publiserte rader, men filteret står likevel her så siden
// ikke viser utkast hvis policyen en gang endres.
const COLUMNS = 'id, quote, quote_original, language, author, venue, concert_date, is_featured, sort_order'

function Review({ review, large = false }) {
  const lang = languageName(review.language)
  const whereWhen = formatWhereWhen(review)

  return (
    <figure className={large ? styles.featured : styles.card}>
      <blockquote className={styles.quote}>
        <p>{review.quote}</p>
      </blockquote>
      <figcaption className={styles.caption}>
        <span className={styles.author}>{review.author || 'Audience member'}</span>
        {whereWhen && <span className={styles.whereWhen}>{whereWhen}</span>}
      </figcaption>
      {lang && review.quote_original && (
        <details className={styles.original}>
          <summary>Translated from {lang}</summary>
          <p lang={review.language}>{review.quote_original}</p>
        </details>
      )}
    </figure>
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

  const { featured, rest } = splitFeatured(reviews)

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
            <>
              {featured.length > 0 && (
                <div className={styles.featuredList}>
                  {featured.map((r) => <Review key={r.id} review={r} large />)}
                </div>
              )}
              {rest.length > 0 && (
                <div className={styles.grid}>
                  {rest.map((r) => <Review key={r.id} review={r} />)}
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
