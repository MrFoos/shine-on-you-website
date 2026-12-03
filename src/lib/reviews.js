/**
 * { day: '25', month: 'OCT', year: '2025' } fra '2025-10-25', til datoblokken
 * som speiler den på Tour-sida. Null når datoen mangler.
 *
 * Datoen bygges lokalt fra delene. `new Date('2025-10-01')` tolkes som
 * UTC-midnatt og kan havne i forrige måned vest for Greenwich.
 */
export function concertDateParts(isoDate) {
  if (!isoDate) return null
  const [y, m, d] = isoDate.split('-').map(Number)
  if (!y || !m || !d) return null
  const date = new Date(y, m - 1, d)
  return {
    day: String(d).padStart(2, '0'),
    month: date.toLocaleString('en-GB', { month: 'short' }).toUpperCase(),
    year: String(y),
  }
}
