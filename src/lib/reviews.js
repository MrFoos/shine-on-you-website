// Fast liste i stedet for toLocaleDateString: nyere ICU skriver «Sept» for en-GB,
// og resultatet skal ikke avhenge av nettleseren.
const MONTHS = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec']

/** «Hamar · Oct 2025», bare det som finnes. Brukes som rød kicker på kortet. */
export function formatKicker(review) {
  let month = null
  if (review.concert_date) {
    const [y, m] = review.concert_date.split('-').map(Number)
    if (y && m >= 1 && m <= 12) month = `${MONTHS[m - 1]} ${y}`
  }
  return [review.venue, month].filter(Boolean).join(' · ')
}

/**
 * Fordeler sitatene på kolonner rad for rad (1, 2, 3 øverst, så 4, 5, 6 …).
 *
 * CSS `columns` ville fylt nedover kolonne for kolonne, og da leses ikke
 * rekkefølgen fra admin slik bandet har satt den.
 */
export function distributeColumns(items, count) {
  const columns = Array.from({ length: Math.max(1, count) }, () => [])
  items.forEach((item, i) => columns[i % columns.length].push(item))
  return columns
}
