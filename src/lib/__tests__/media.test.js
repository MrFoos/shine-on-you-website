import { groupByKind, linkLabel, orientationFrom } from '../media'

test('orientationFrom', () => {
  expect(orientationFrom(1920, 1080)).toBe('landscape')
  expect(orientationFrom(1080, 1920)).toBe('portrait')
  expect(orientationFrom(1080, 1080)).toBe('square')
  expect(orientationFrom(0, 100)).toBeNull()
})

test('linkLabel kjenner igjen tjenestene', () => {
  expect(linkLabel('https://www.jottacloud.com/s/abc')).toBe('Open in Jottacloud')
  expect(linkLabel('https://youtu.be/xyz')).toBe('Watch on YouTube')
  expect(linkLabel('https://www.instagram.com/reel/1')).toBe('Open on Instagram')
  expect(linkLabel('https://example.com')).toBe('Open link')
  expect(linkLabel('ikke en url')).toBe('Open link')
  // Ikke lure seg av et domene som bare ligner.
  expect(linkLabel('https://notjottacloud.com/x')).toBe('Open link')
})

test('groupByKind følger fanerekkefølgen og dropper tomme grupper', () => {
  const groups = groupByKind([
    { id: 1, kind: 'reel' },
    { id: 2, kind: 'photo' },
    { id: 3, kind: 'reel' },
  ])
  expect(groups.map((g) => [g.tab, g.items.map((i) => i.id)])).toEqual([
    ['Photos', [2]],
    ['Reels', [1, 3]],
  ])
})
