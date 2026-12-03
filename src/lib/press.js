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
