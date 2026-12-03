/**
 * Today's date as YYYY-MM-DD in the visitor's local timezone.
 *
 * `new Date().toISOString()` returns UTC, so east of Greenwich the date rolls
 * over late: at 00:15 CEST it still reports yesterday, and yesterday's concert
 * keeps showing as the next show for another couple of hours. Event dates are
 * plain dates (no time), so they must be compared against a local date.
 */
export function todayLocalISO(now = new Date()) {
  const month = String(now.getMonth() + 1).padStart(2, '0')
  const day = String(now.getDate()).padStart(2, '0')
  return `${now.getFullYear()}-${month}-${day}`
}

// Fast liste i stedet for toLocaleString: nettleserens språk skal ikke styre
// hva som vises (nb-NO ga «MAI» og «OKT»), og nyere ICU skriver «Sept» for en-GB.
export const MONTHS = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec']

/**
 * Splits a plain YYYY-MM-DD date into the parts shown on event cards:
 * { day: '05', month: 'OCT', year: 2026 }. Reads the string directly, so the
 * visitor's timezone cannot shift the date. A missing or malformed date gives
 * empty parts instead of throwing, so one bad row cannot break the page.
 */
export function eventDateParts(iso) {
  const [year, m, d] = String(iso ?? '').split('-').map(Number)
  if (!year || !(m >= 1 && m <= 12) || !d) return { day: '', month: '', year: '' }
  return {
    day: String(d).padStart(2, '0'),
    month: MONTHS[m - 1].toUpperCase(),
    year,
  }
}
