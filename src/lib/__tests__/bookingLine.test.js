import { bookingLine } from '../../../scripts/booking-line.js'

test('mailto blir en e-postadresse uten emnefelt', () => {
  expect(bookingLine('mailto:shineonyouband@gmail.com?subject=Booking%20inquiry'))
    .toBe('Booking inquiries: email shineonyouband@gmail.com')
})

test('mangler verdien, brukes standardadressen', () => {
  expect(bookingLine(null)).toBe('Booking inquiries: email shineonyouband@gmail.com')
  expect(bookingLine('')).toBe('Booking inquiries: email shineonyouband@gmail.com')
})

test('relative stier gjøres absolutte, fulle URL-er beholdes', () => {
  expect(bookingLine('/press')).toBe('Booking inquiries: https://shineonyou.no/press')
  expect(bookingLine('https://example.com/book')).toBe('Booking inquiries: https://example.com/book')
})

test('peker aldri til den gamle /book-siden', () => {
  expect(bookingLine(undefined)).not.toContain('/book')
})
