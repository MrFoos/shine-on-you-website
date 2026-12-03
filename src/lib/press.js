// Presseskrivene på /press. Nøklene er radene i tabellen press_texts.
export const PRESS_TEXTS = [
  { key: 'short_en', lang: 'English', code: 'en', title: 'Short', target: 50 },
  { key: 'long_en', lang: 'English', code: 'en', title: 'Long', target: 250 },
  { key: 'short_no', lang: 'Norsk', code: 'no', title: 'Kort', target: 50 },
  { key: 'long_no', lang: 'Norsk', code: 'no', title: 'Lang', target: 250 },
  { key: 'short_sv', lang: 'Svenska', code: 'sv', title: 'Kort', target: 50 },
  { key: 'long_sv', lang: 'Svenska', code: 'sv', title: 'Lång', target: 250 },
]

/** Språkene i den rekkefølgen de vises, med kode til lang-attributtet. */
export const PRESS_LANGUAGES = [...new Map(PRESS_TEXTS.map((t) => [t.lang, t.code])).entries()]
  .map(([lang, code]) => ({ lang, code }))

export function wordCount(text) {
  return (text || '').trim().split(/\s+/).filter(Boolean).length
}

/** «youtube.com» fra en full URL; brukes som liten etikett ved lenken. */
export function displayHost(url) {
  try {
    return new URL(url).hostname.replace(/^www\./, '')
  } catch {
    return ''
  }
}

// Fri tekst øverst på /tech: produksjonskontakt, rigg-tider, behov og lignende.
export const TECH_TEXTS = [
  { key: 'tech_notes', label: 'Informasjon til teknisk sjef', rows: 10 },
]

export const DOCUMENT_CATEGORIES = [
  { value: 'technical', label: 'Teknisk (/tech)' },
  { value: 'press', label: 'Presse (/press)' },
]

/**
 * Dokumentene i én kategori. Filtreres i JS av samme grunn som sorteringen i
 * sortPressKitFiles: før migrering 012 finnes ikke kolonnen, og da regnes alt
 * som teknisk, slik det var før /tech fantes.
 */
export function documentsIn(rows, category) {
  return (rows ?? []).filter((r) => (r.category ?? 'technical') === category)
}

// Kampanjepakken på /press: ferdige tekster arrangøren limer inn, én per fase
// i promoplanen. På norsk og svensk, siden de går til lokalt publikum.
// Hakeparentesene ([STED], [DATO] …) fyller arrangøren ut.
const CAMPAIGN_ITEMS = [
  { id: 'ticket', title: 'Ticket page', when: 'Ticket site and event listings.', admin: 'billettside', rows: 8 },
  { id: 'event', title: 'Facebook event', when: 'Description for the Facebook event.', admin: 'Facebook-arrangement', rows: 8 },
  { id: 'post1', title: 'Post 1 – tickets on sale', when: 'When tickets go on sale.', admin: 'innlegg 1, salgsstart', rows: 4 },
  { id: 'post2', title: 'Post 2 – 3–4 weeks before', when: 'Three to four weeks before. Pair it with a quote or a reel.', admin: 'innlegg 2, 3–4 uker før', rows: 4 },
  { id: 'post3', title: 'Post 3 – 2 weeks before', when: 'Two weeks before.', admin: 'innlegg 3, 2 uker før', rows: 4 },
  { id: 'post4', title: 'Post 4 – concert week', when: 'In the week of the concert.', admin: 'innlegg 4, konsertuka', rows: 4 },
]

export const CAMPAIGN_TEXTS = [
  { lang: 'Norsk', code: 'no' },
  { lang: 'Svenska', code: 'sv' },
].flatMap(({ lang, code }) =>
  CAMPAIGN_ITEMS.map((item) => ({
    key: `campaign_${item.id}_${code}`,
    lang,
    code,
    title: item.title,
    when: item.when,
    label: `${lang} – ${item.admin}`,
    rows: item.rows,
  }))
)

export const CAMPAIGN_LANGUAGES = [...new Map(CAMPAIGN_TEXTS.map((t) => [t.lang, t.code])).entries()]
  .map(([lang, code]) => ({ lang, code }))

// Faktaboks og kontaktpunkter, én linje per punkt: «Etikett: verdi».
export const FACT_TEXTS = [
  { key: 'facts', label: 'Faktaboks (én linje per punkt, «Etikett: verdi», på engelsk)', rows: 8 },
  { key: 'contacts', label: 'Kontaktpunkter (én linje per punkt, «Hva: hvem/adresse», på engelsk)', rows: 4 },
]

/** «Duration: 2 × 50 min» → { label: 'Duration', value: '2 × 50 min' }. Linjer uten kolon blir bare verdi. */
export function parseFactLines(text) {
  return (text || '')
    .split('\n')
    .map((line) => line.trim())
    .filter(Boolean)
    .map((line) => {
      const i = line.indexOf(':')
      // Kolon i en URL («https:») er ikke et skille mellom etikett og verdi.
      if (i <= 0 || line.slice(i, i + 3) === '://') return { label: '', value: line }
      return { label: line.slice(0, i).trim(), value: line.slice(i + 1).trim() }
    })
}
