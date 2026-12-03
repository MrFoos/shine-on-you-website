const LANGUAGE_NAMES = { sv: 'Swedish', no: 'Norwegian', da: 'Danish' }

/** «Swedish» for 'sv'. Null når sitatet ikke er oversatt. */
export function languageName(code) {
  return LANGUAGE_NAMES[code] ?? null
}

/**
 * «Oct 2025» fra '2025-10-25'.
 *
 * Datoen bygges lokalt fra delene. `new Date('2025-10-01')` tolkes som UTC-midnatt
 * og kan havne i forrige måned vest for Greenwich.
 */
export function formatConcertMonth(isoDate) {
  if (!isoDate) return null
  const [y, m] = isoDate.split('-').map(Number)
  if (!y || !m) return null
  return new Date(y, m - 1, 1).toLocaleDateString('en-GB', { month: 'short', year: 'numeric' })
}

/** «Hamar, Oct 2025», bare det som finnes. */
export function formatWhereWhen(review) {
  return [review.venue, formatConcertMonth(review.concert_date)].filter(Boolean).join(', ')
}

/** Utvalgte først, ellers rekkefølgen fra admin. */
export function splitFeatured(reviews) {
  return {
    featured: reviews.filter((r) => r.is_featured),
    rest: reviews.filter((r) => !r.is_featured),
  }
}
