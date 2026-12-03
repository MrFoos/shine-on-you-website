/**
 * Booking-linja i llms.txt.
 *
 * Bruker samme verdi som «Book us»-knappen på forsiden (settings.hero_cta_secondary_href),
 * så lenken peker dit bandet faktisk vil ha henvendelser. Tidligere sto det en fast
 * lenke til /book, men den siden har aldri fantes. Reserven er standardverdien fra
 * migrations/002.
 */
export const DEFAULT_BOOKING_HREF = 'mailto:shineonyouband@gmail.com?subject=Booking%20inquiry'

export function bookingLine(href) {
  const target = (href || DEFAULT_BOOKING_HREF).trim()
  if (target.startsWith('mailto:')) {
    const email = decodeURIComponent(target.slice('mailto:'.length).split('?')[0])
    return `Booking inquiries: email ${email}`
  }
  const url = target.startsWith('/') ? `https://shineonyou.no${target}` : target
  return `Booking inquiries: ${url}`
}
