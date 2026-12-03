import { useEffect, useRef, useState } from 'react'
import { supabase } from '../../lib/supabase'
import { storageUpload, storageRemove } from '../../lib/auditStorage'
import shared from './AdminShared.module.css'

// Samme bucket som forsidebildet; filene skilles på navneprefiks.
const BUCKET = 'hero'

const EMPTY = {
  reviews_background_image: '',
  reviews_background_credit: '',
  reviews_overlay_opacity: 0.55,
  reviews_card_opacity: 0.72,
}

export default function ReviewsBackgroundEditor() {
  const [form, setForm] = useState(EMPTY)
  const [uploading, setUploading] = useState(false)
  const [saving, setSaving] = useState(false)
  const [saved, setSaved] = useState(false)
  const [error, setError] = useState('')
  // Til innstillingene er lest inn, står skjemaet på standardverdier. Lagring
  // da ville skrevet dem over de ekte verdiene, så alt er sperret til da.
  const [loaded, setLoaded] = useState(false)
  const fileInputRef = useRef(null)
  const savedTimerRef = useRef(null)

  useEffect(() => () => clearTimeout(savedTimerRef.current), [])

  useEffect(() => {
    supabase
      .from('settings')
      .select('reviews_background_image, reviews_background_credit, reviews_overlay_opacity, reviews_card_opacity')
      .eq('id', 1)
      .single()
      .then(({ data, error }) => {
        if (error) {
          setError(`Kunne ikke hente bakgrunnsinnstillingene: ${error.message}`)
          return
        }
        setForm((prev) => ({
          ...prev,
          ...Object.fromEntries(Object.entries(data ?? {}).map(([k, v]) => [k, v ?? prev[k]])),
        }))
        setLoaded(true)
      })
  }, [])

  // `patch` inneholder bare feltene som skal endres. update rører ikke resten,
  // så en opplasting kan ikke overskrive en slider som ble justert underveis.
  const save = async (patch) => {
    setSaving(true)
    setError('')
    const { error } = await supabase
      .from('settings')
      .update({ ...patch, updated_at: new Date().toISOString() })
      .eq('id', 1)
    setSaving(false)
    if (error) {
      setError(`Kunne ikke lagre: ${error.message}`)
      return false
    }
    setSaved(true)
    clearTimeout(savedTimerRef.current)
    savedTimerRef.current = setTimeout(() => setSaved(false), 2000)
    return true
  }

  const handleUpload = async (e) => {
    const file = e.target.files[0]
    if (!file) return
    setUploading(true)
    setError('')
    const safeName = file.name.replace(/[^a-zA-Z0-9._-]/g, '_')
    const path = `reviews-${Date.now()}-${safeName}`
    const { error } = await storageUpload(BUCKET, path, file, { upsert: false })
    if (error) {
      setError(`Opplastingen feilet: ${error.message}`)
    } else {
      const { data: { publicUrl } } = supabase.storage.from(BUCKET).getPublicUrl(path)
      // Lagres med en gang, ellers blir fila liggende ubrukt hvis man glemmer å trykke Lagre.
      // Feiler lagringen, ryddes fila bort igjen så den ikke blir liggende som søppel.
      if (await save({ reviews_background_image: publicUrl })) {
        setForm((prev) => ({ ...prev, reviews_background_image: publicUrl }))
      } else {
        await storageRemove(BUCKET, [path])
      }
    }
    setUploading(false)
    if (fileInputRef.current) fileInputRef.current.value = ''
  }

  const handleRemove = async () => {
    const url = form.reviews_background_image
    if (!url || !window.confirm('Fjerne bakgrunnsbildet?')) return
    if (!(await save({ reviews_background_image: '' }))) return
    setForm((prev) => ({ ...prev, reviews_background_image: '' }))
    const path = url.split(`/${BUCKET}/`)[1]
    if (path) {
      const { error } = await storageRemove(BUCKET, [path])
      if (error) setError(`Bildet er fjernet fra siden, men fila ble ikke slettet: ${error.message}`)
    }
  }

  return (
    <details className={shared.form}>
      <summary style={{ cursor: 'pointer', fontWeight: 600 }}>Bakgrunnsbilde på /reviews</summary>
      <p className={shared.fieldHint}>
        Bruk gjerne et annet konsertbilde enn forsiden. Sitatkortene legger seg oppå bildet.
      </p>

      {error && <p className={shared.error}>{error}</p>}

      <div className={shared.formRow}>
        <label>Bilde</label>
        {form.reviews_background_image ? (
          <div>
            <img
              src={form.reviews_background_image}
              alt="Bakgrunn på /reviews"
              style={{ maxWidth: '320px', maxHeight: '180px', display: 'block', marginBottom: '8px', objectFit: 'cover' }}
            />
            <button type="button" onClick={handleRemove}>Fjern bildet</button>
          </div>
        ) : (
          <div>
            <input ref={fileInputRef} type="file" accept="image/*" onChange={handleUpload} disabled={!loaded || uploading} />
            {uploading && <span> Laster opp…</span>}
          </div>
        )}
      </div>

      <div className={shared.formRow}>
        <label htmlFor="reviews-bg-credit">Fotokreditering</label>
        <input
          id="reviews-bg-credit"
          type="text"
          value={form.reviews_background_credit}
          onChange={(e) => setForm((f) => ({ ...f, reviews_background_credit: e.target.value }))}
          placeholder="Espen Håkonsen"
        />
      </div>

      <div className={shared.formRow}>
        <label htmlFor="reviews-bg-overlay">Mørklegging (0–1)</label>
        <div>
          <input
            id="reviews-bg-overlay"
            type="range"
            min="0"
            max="1"
            step="0.05"
            value={form.reviews_overlay_opacity}
            onChange={(e) => setForm((f) => ({ ...f, reviews_overlay_opacity: parseFloat(e.target.value) }))}
            style={{ width: '200px' }}
          />
          <span style={{ marginLeft: '8px', color: '#aaa' }}>{form.reviews_overlay_opacity}</span>
        </div>
      </div>

      <div className={shared.formRow}>
        <label htmlFor="reviews-card-opacity">Kortenes gjennomsiktighet (0 = gjennomsiktig, 1 = helt svart)</label>
        <div>
          <input
            id="reviews-card-opacity"
            type="range"
            min="0"
            max="1"
            step="0.05"
            value={form.reviews_card_opacity}
            onChange={(e) => setForm((f) => ({ ...f, reviews_card_opacity: parseFloat(e.target.value) }))}
            style={{ width: '200px' }}
          />
          <span style={{ marginLeft: '8px', color: '#aaa' }}>{form.reviews_card_opacity}</span>
        </div>
      </div>

      <div className={shared.formActions}>
        {/* Bilde-URL-en sendes ikke med her; den lagres bare ved opplasting og fjerning. */}
        <button
          type="button"
          onClick={() => save({
            reviews_background_credit: form.reviews_background_credit,
            reviews_overlay_opacity: form.reviews_overlay_opacity,
            reviews_card_opacity: form.reviews_card_opacity,
          })}
          disabled={!loaded || saving}
        >
          {saving ? 'Lagrer…' : saved ? 'Lagret ✓' : 'Lagre bakgrunn'}
        </button>
      </div>
    </details>
  )
}
