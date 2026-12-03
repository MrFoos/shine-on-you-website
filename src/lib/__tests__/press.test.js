import { CAMPAIGN_TEXTS, parseFactLines } from '../press'

test('parseFactLines deler på første kolon, men ikke i URL-er', () => {
  expect(parseFactLines('Founded: 2017\n\n  Time: 20:00 \nhttps://shineonyou.no\nBare tekst')).toEqual([
    { label: 'Founded', value: '2017' },
    { label: 'Time', value: '20:00' },
    { label: '', value: 'https://shineonyou.no' },
    { label: '', value: 'Bare tekst' },
  ])
  expect(parseFactLines(null)).toEqual([])
})

test('kampanjetekstene har unike nøkler for norsk og svensk', () => {
  const keys = CAMPAIGN_TEXTS.map((t) => t.key)
  expect(new Set(keys).size).toBe(12)
  expect(keys).toContain('campaign_ticket_no')
  expect(keys).toContain('campaign_post4_sv')
})

test('migreringen seeder nøyaktig de nøklene koden bruker', async () => {
  const { readFileSync } = await import('node:fs')
  const sql = readFileSync('migrations/014_campaign_texts.sql', 'utf8')
  const seeded = [...sql.matchAll(/^\('([a-z0-9_]+)', \$t\$/gm)].map((m) => m[1]).sort()
  expect(seeded).toEqual([...CAMPAIGN_TEXTS.map((t) => t.key), 'contacts', 'facts'].sort())
})
