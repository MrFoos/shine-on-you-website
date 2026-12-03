// Presseskrivene på /press. Nøklene er radene i tabellen press_texts.
export const PRESS_TEXTS = [
  { key: 'short_en', lang: 'English', title: 'Short', target: 50 },
  { key: 'long_en', lang: 'English', title: 'Long', target: 250 },
  { key: 'short_no', lang: 'Norsk', title: 'Kort', target: 50 },
  { key: 'long_no', lang: 'Norsk', title: 'Lang', target: 250 },
]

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
