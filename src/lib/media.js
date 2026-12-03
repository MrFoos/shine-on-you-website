// Mediabanken på /media. Rekkefølgen her er rekkefølgen på fanene.
export const MEDIA_KINDS = [
  { value: 'photo', tab: 'Photos', admin: 'Bilde', creditPrefix: 'Photo' },
  { value: 'video', tab: 'Video', admin: 'Video', creditPrefix: 'Video' },
  { value: 'reel', tab: 'Reels', admin: 'Reel', creditPrefix: 'Video' },
]

export const ORIENTATIONS = [
  { value: 'landscape', label: 'Landscape', admin: 'Liggende' },
  { value: 'portrait', label: 'Portrait', admin: 'Stående' },
  { value: 'square', label: 'Square', admin: 'Kvadratisk' },
]

// Supabase sin grense per fil på gratisplanen, og bucketens file_size_limit (013).
export const MAX_UPLOAD_BYTES = 50 * 1024 * 1024

export function orientationFrom(width, height) {
  if (!width || !height) return null
  const ratio = width / height
  if (ratio > 1.1) return 'landscape'
  if (ratio < 0.9) return 'portrait'
  return 'square'
}

/** Knappetekst for en lenke videre, ut fra hvor den peker. */
export function linkLabel(url) {
  let host = ''
  try {
    host = new URL(url).hostname
  } catch {
    return 'Open link'
  }
  if (/(^|\.)jottacloud\.com$|(^|\.)jotta\.cloud$/.test(host)) return 'Open in Jottacloud'
  if (/(^|\.)(youtube\.com|youtu\.be)$/.test(host)) return 'Watch on YouTube'
  if (/(^|\.)instagram\.com$/.test(host)) return 'Open on Instagram'
  if (/(^|\.)facebook\.com$/.test(host)) return 'Open on Facebook'
  return 'Open link'
}

/** Grupperer publiserte elementer per type, i fanerekkefølge, uten tomme grupper. */
export function groupByKind(items) {
  return MEDIA_KINDS
    .map((k) => ({ ...k, items: (items ?? []).filter((i) => i.kind === k.value) }))
    .filter((g) => g.items.length > 0)
}
