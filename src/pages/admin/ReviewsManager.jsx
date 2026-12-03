import { useEffect, useRef, useState } from 'react'
import { supabase } from '../../lib/supabase'
import shared from './AdminShared.module.css'
import styles from './ReviewsManager.module.css'
import ReviewsBackgroundEditor from './ReviewsBackgroundEditor'

export const SOURCES = [
  { value: 'facebook', label: 'Facebook' },
  { value: 'anmeldelse', label: 'Anmeldelse' },
  { value: 'epost', label: 'E-post / melding' },
  { value: 'annet', label: 'Annet' },
]

// Originalspråket. Tom verdi betyr at sitatet er skrevet på engelsk og ikke er
// oversatt, slik at `quote_original` og `language` begge lagres som null.
export const LANGUAGES = [
  { value: '', label: 'Engelsk (ikke oversatt)' },
  { value: 'sv', label: 'Svensk' },
  { value: 'no', label: 'Norsk' },
  { value: 'da', label: 'Dansk' },
]

const EMPTY = {
  quote: '',
  quote_original: '',
  language: '',
  author: '',
  source: 'facebook',
  source_name: '',
  source_url: '',
  venue: '',
  concert_date: '',
  is_published: false,
  is_featured: false,
}

// Tomme felt lagres som null, ikke '', så «ikke oppgitt» er entydig i databasen.
function toRow(form) {
  const blankToNull = (v) => (typeof v === 'string' && v.trim() === '' ? null : v)
  return {
    quote: form.quote.trim(),
    quote_original: form.language ? blankToNull(form.quote_original?.trim() ?? '') : null,
    language: form.language || null,
    author: blankToNull(form.author?.trim() ?? ''),
    source: form.source,
    source_name: blankToNull(form.source_name?.trim() ?? ''),
    source_url: blankToNull(form.source_url?.trim() ?? ''),
    venue: blankToNull(form.venue?.trim() ?? ''),
    concert_date: blankToNull(form.concert_date ?? ''),
    is_published: form.is_published,
    is_featured: form.is_featured,
  }
}

function toForm(row) {
  return {
    ...EMPTY,
    ...Object.fromEntries(Object.entries(row).map(([k, v]) => [k, v ?? ''])),
    is_published: !!row.is_published,
    is_featured: !!row.is_featured,
  }
}

export default function ReviewsManager() {
  const [reviews, setReviews] = useState([])
  const [form, setForm] = useState(EMPTY)
  const [editingId, setEditingId] = useState(null)
  const [saving, setSaving] = useState(false)
  const [error, setError] = useState('')
  const [dragOverIndex, setDragOverIndex] = useState(null)
  const dragIndexRef = useRef(null)

  const fetch = async () => {
    const { data, error } = await supabase.from('reviews').select('*').order('sort_order')
    if (error) {
      setError(`Kunne ikke hente sitatene: ${error.message}`)
      return
    }
    setReviews(data ?? [])
  }

  useEffect(() => { fetch() }, [])

  const set = (field) => (e) => {
    const value = e.target.type === 'checkbox' ? e.target.checked : e.target.value
    setForm((f) => ({ ...f, [field]: value }))
  }

  const resetForm = () => {
    setForm(EMPTY)
    setEditingId(null)
  }

  const handleSubmit = async (e) => {
    e.preventDefault()
    if (!form.quote.trim()) return
    setSaving(true)
    setError('')

    const row = toRow(form)
    const { error } = editingId
      ? await supabase.from('reviews').update(row).eq('id', editingId)
      : await supabase.from('reviews').insert([{ ...row, sort_order: reviews.length }])

    setSaving(false)
    if (error) {
      setError(`Kunne ikke lagre sitatet: ${error.message}`)
      return
    }
    resetForm()
    fetch()
  }

  const handleEdit = (review) => {
    setEditingId(review.id)
    setForm(toForm(review))
    window.scrollTo?.({ top: 0, behavior: 'smooth' })
  }

  const handleToggle = async (review, field) => {
    const value = !review[field]
    setReviews((list) => list.map((r) => (r.id === review.id ? { ...r, [field]: value } : r)))
    const { error } = await supabase.from('reviews').update({ [field]: value }).eq('id', review.id)
    if (error) {
      setError(`Kunne ikke oppdatere sitatet: ${error.message}`)
      fetch()
    }
  }

  const handleDelete = async (review) => {
    const preview = review.quote.length > 40 ? `${review.quote.slice(0, 40)}…` : review.quote
    if (!window.confirm(`Slette «${preview}»?`)) return
    setError('')
    const { error } = await supabase.from('reviews').delete().eq('id', review.id)
    if (error) setError(`Kunne ikke slette sitatet: ${error.message}`)
    if (editingId === review.id) resetForm()
    fetch()
  }

  const handleDrop = async (e, dropIndex) => {
    e.preventDefault()
    const dragIndex = dragIndexRef.current
    setDragOverIndex(null)
    dragIndexRef.current = null
    if (dragIndex === null || dragIndex === dropIndex) return

    const reordered = [...reviews]
    const [moved] = reordered.splice(dragIndex, 1)
    reordered.splice(dropIndex, 0, moved)
    setReviews(reordered)

    const results = await Promise.all(
      reordered.map((r, i) => supabase.from('reviews').update({ sort_order: i }).eq('id', r.id))
    )
    const failed = results.find((r) => r.error)
    if (failed) setError(`Kunne ikke lagre rekkefølgen: ${failed.error.message}`)
  }

  const published = reviews.filter((r) => r.is_published).length
  const featured = reviews.filter((r) => r.is_featured).length

  return (
    <div className={shared.editor}>
      <p className={shared.fieldHint}>
        Sitatene vises på shineonyou.no/reviews i rekkefølgen under. Dra for å sortere.
        Bare publiserte sitater vises. «Utvalgt» brukes til de 4–6 beste, som vises
        øverst og senere på /press. Skriv navn som «Kari N.» hvis personen ikke har
        sagt ja til fullt navn. Spillested og dato gjelder konserten sitatet handler om.
      </p>

      <ReviewsBackgroundEditor />

      {error && <p className={shared.error}>{error}</p>}

      <form className={shared.form} onSubmit={handleSubmit}>
        <div className={shared.formRow}>
          <label htmlFor="review-language">Originalspråk</label>
          <select id="review-language" value={form.language} onChange={set('language')}>
            {LANGUAGES.map((l) => <option key={l.value} value={l.value}>{l.label}</option>)}
          </select>
        </div>
        {form.language && (
          <div className={shared.formRow}>
            <label htmlFor="review-quote-original">Originaltekst</label>
            <textarea id="review-quote-original" rows={4} value={form.quote_original} onChange={set('quote_original')} />
            <span className={shared.fieldHint}>Slik personen skrev det. Brukes i kampanjepakken til svenske og norske spillesteder.</span>
          </div>
        )}
        <div className={shared.formRow}>
          <label htmlFor="review-quote">{form.language ? 'Engelsk oversettelse' : 'Sitat'}</label>
          <textarea id="review-quote" rows={4} value={form.quote} onChange={set('quote')} required />
          <span className={shared.fieldHint}>Vises på shineonyou.no.</span>
        </div>
        <div className={styles.grid}>
          <div className={shared.formRow}>
            <label htmlFor="review-author">Navn</label>
            <input id="review-author" type="text" value={form.author} onChange={set('author')} placeholder="Kari N." />
          </div>
          <div className={shared.formRow}>
            <label htmlFor="review-source">Kilde</label>
            <select id="review-source" value={form.source} onChange={set('source')}>
              {SOURCES.map((s) => <option key={s.value} value={s.value}>{s.label}</option>)}
            </select>
          </div>
          <div className={shared.formRow}>
            <label htmlFor="review-source-name">Kildenavn</label>
            <input id="review-source-name" type="text" value={form.source_name} onChange={set('source_name')} placeholder="f.eks. Hamar Arbeiderblad" />
          </div>
          <div className={shared.formRow}>
            <label htmlFor="review-source-url">Lenke</label>
            <input id="review-source-url" type="url" value={form.source_url} onChange={set('source_url')} placeholder="https://…" />
          </div>
          <div className={shared.formRow}>
            <label htmlFor="review-venue">Spillested / by</label>
            <input id="review-venue" type="text" value={form.venue} onChange={set('venue')} placeholder="Hamar kulturhus" />
          </div>
          <div className={shared.formRow}>
            <label htmlFor="review-date">Konsertdato</label>
            <input id="review-date" type="date" value={form.concert_date} onChange={set('concert_date')} />
          </div>
        </div>
        <div className={styles.checks}>
          <label><input type="checkbox" checked={form.is_published} onChange={set('is_published')} /> Publisert</label>
          <label><input type="checkbox" checked={form.is_featured} onChange={set('is_featured')} /> Utvalgt</label>
        </div>
        <div className={shared.formActions}>
          <button type="submit" disabled={saving || !form.quote.trim()}>
            {editingId ? 'Lagre endringer' : 'Legg til sitat'}
          </button>
          {editingId && <button type="button" onClick={resetForm}>Avbryt</button>}
        </div>
      </form>

      <p className={shared.fieldHint}>
        {reviews.length} sitater · {published} publisert · {featured} utvalgt
      </p>

      <ul className={styles.list}>
        {reviews.map((r, i) => (
          <li
            key={r.id}
            className={`${styles.item}${dragOverIndex === i ? ` ${styles.dragOver}` : ''}${r.is_published ? '' : ` ${styles.draft}`}`}
            draggable
            onDragStart={() => { dragIndexRef.current = i }}
            onDragOver={(e) => { e.preventDefault(); setDragOverIndex(i) }}
            onDrop={(e) => handleDrop(e, i)}
            onDragEnd={() => { setDragOverIndex(null); dragIndexRef.current = null }}
          >
            <blockquote className={styles.quote}>{r.quote}</blockquote>
            {r.quote_original && (
              <p className={styles.original}>
                <span className={styles.lang}>{r.language?.toUpperCase()}</span> {r.quote_original}
              </p>
            )}
            <p className={styles.meta}>
              {[r.author || 'Anonym', r.venue, r.concert_date, SOURCES.find((s) => s.value === r.source)?.label]
                .filter(Boolean)
                .join(' · ')}
              {r.source_url && <> · <a href={r.source_url} target="_blank" rel="noreferrer">kilde</a></>}
            </p>
            <div className={styles.actions}>
              <label><input type="checkbox" checked={!!r.is_published} onChange={() => handleToggle(r, 'is_published')} /> Publisert</label>
              <label><input type="checkbox" checked={!!r.is_featured} onChange={() => handleToggle(r, 'is_featured')} /> Utvalgt</label>
              <button type="button" onClick={() => handleEdit(r)}>Rediger</button>
              <button type="button" className={styles.delete} onClick={() => handleDelete(r)}>Slett</button>
            </div>
          </li>
        ))}
      </ul>
    </div>
  )
}
