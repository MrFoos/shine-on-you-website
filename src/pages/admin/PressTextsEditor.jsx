import { useEffect, useState } from 'react'
import { supabase } from '../../lib/supabase'
import { PRESS_TEXTS, wordCount } from '../../lib/press'
import shared from './AdminShared.module.css'

// Brukes både for presseskrivene og for teksten på /tech; begge ligger i press_texts.
export default function PressTextsEditor({
  fields = PRESS_TEXTS,
  summary = 'Presseskriv',
  hint = 'Vises på /press med en kopier-knapp. Et tomt felt skjules på siden.',
  saveLabel = 'Lagre presseskriv',
  open = true,
}) {
  const [texts, setTexts] = useState({})
  const [original, setOriginal] = useState({})
  // Lagring før tekstene er lest inn ville skrevet tomme felt over de ekte.
  const [loaded, setLoaded] = useState(false)
  const [saving, setSaving] = useState(false)
  const [saved, setSaved] = useState(false)
  const [error, setError] = useState('')

  useEffect(() => {
    supabase
      .from('press_texts')
      .select('key, body')
      .then(({ data, error }) => {
        if (error) {
          setError(`Kunne ikke hente presseskrivene: ${error.message}`)
          return
        }
        const byKey = Object.fromEntries((data ?? []).map((r) => [r.key, r.body ?? '']))
        setTexts(byKey)
        setOriginal(byKey)
        setLoaded(true)
      })
  }, [])

  const changed = fields.filter((t) => (texts[t.key] ?? '') !== (original[t.key] ?? ''))

  const handleSave = async () => {
    setSaving(true)
    setError('')
    const now = new Date().toISOString()
    // Bare endrede tekster sendes, så endringsloggen viser hva som faktisk ble rettet.
    const { error } = await supabase
      .from('press_texts')
      .upsert(changed.map((t) => ({ key: t.key, body: texts[t.key] ?? '', updated_at: now })), { onConflict: 'key' })
    setSaving(false)
    if (error) {
      setError(`Kunne ikke lagre: ${error.message}`)
      return
    }
    setOriginal(texts)
    setSaved(true)
    setTimeout(() => setSaved(false), 2000)
  }

  return (
    <details className={shared.form} open={open}>
      <summary style={{ cursor: 'pointer', fontWeight: 600 }}>{summary}</summary>
      <p className={shared.fieldHint}>{hint}</p>

      {error && <p className={shared.error}>{error}</p>}

      {fields.map((t) => {
        const words = wordCount(texts[t.key])
        return (
          <div key={t.key} className={shared.formRow}>
            <label htmlFor={`press-${t.key}`}>{t.label ?? `${t.lang} – ${t.title.toLowerCase()}`}</label>
            <textarea
              id={`press-${t.key}`}
              rows={t.rows ?? (t.target > 100 ? 12 : 4)}
              value={texts[t.key] ?? ''}
              onChange={(e) => setTexts((prev) => ({ ...prev, [t.key]: e.target.value }))}
              disabled={!loaded}
            />
            {t.target && <span className={shared.fieldHint}>{words} ord (mål: ca. {t.target})</span>}
          </div>
        )
      })}

      <div className={shared.formActions}>
        <button type="button" onClick={handleSave} disabled={!loaded || saving || changed.length === 0}>
          {saving ? 'Lagrer…' : saved ? 'Lagret ✓' : saveLabel}
        </button>
      </div>
    </details>
  )
}
