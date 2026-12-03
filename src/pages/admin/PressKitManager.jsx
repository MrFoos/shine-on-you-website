import { useEffect, useRef, useState } from 'react'
import { supabase } from '../../lib/supabase'
import { storageUpload, storageRemove } from '../../lib/auditStorage'
import { sortPressKitFiles } from '../../lib/presskit'
import shared from './AdminShared.module.css'
import PressTextsEditor from './PressTextsEditor'
import PressLinksManager from './PressLinksManager'
import { CAMPAIGN_TEXTS, DOCUMENT_CATEGORIES, FACT_TEXTS, TECH_TEXTS } from '../../lib/press'

export default function PressKitManager() {
  const [files, setFiles] = useState([])
  const [uploading, setUploading] = useState(false)
  const [error, setError] = useState('')
  const [label, setLabel] = useState('')
  const [category, setCategory] = useState('technical')
  const [dragOverIndex, setDragOverIndex] = useState(null)
  const dragIndexRef = useRef(null)
  const fileInputRef = useRef(null)

  const fetch = async () => {
    const { data, error } = await supabase.from('presskit_files').select('*')
    if (error) {
      setError(`Kunne ikke hente filene: ${error.message}`)
      return
    }
    setFiles(sortPressKitFiles(data))
  }

  useEffect(() => { fetch() }, [])

  const handleUpload = async (e) => {
    const file = e.target.files[0]
    if (!file || !label.trim()) return
    setUploading(true)
    setError('')

    const safeName = file.name.replace(/[^a-zA-Z0-9._-]/g, '_')
    const path = `${Date.now()}-${safeName}`
    const { error: uploadError } = await storageUpload('presskit', path, file)

    if (uploadError) {
      setError(`Opplastingen feilet: ${uploadError.message}`)
    } else {
      const { error: insertError } = await supabase
        .from('presskit_files')
        .insert([{ label: label.trim(), storage_path: path, category, sort_order: files.length }])

      if (insertError) {
        // Fila ligger i storage, men uten rad er den usynlig — rydd opp, ellers
        // blir den liggende som søppel ingen ser eller kan slette fra admin.
        await storageRemove('presskit', [path])
        setError(`Kunne ikke lagre fila: ${insertError.message}`)
      } else {
        setLabel('')
      }
    }

    fileInputRef.current.value = ''
    setUploading(false)
    fetch()
  }

  const handleDelete = async (item) => {
    if (!window.confirm(`Slette "${item.label}"?`)) return
    setError('')

    const { error: removeError } = await storageRemove('presskit', [item.storage_path])
    if (removeError) {
      setError(`Kunne ikke slette fila: ${removeError.message}`)
      return
    }

    const { error: deleteError } = await supabase
      .from('presskit_files')
      .delete()
      .eq('id', item.id)

    if (deleteError) setError(`Kunne ikke slette raden: ${deleteError.message}`)
    fetch()
  }

  const handleCategory = async (item, value) => {
    setError('')
    setFiles((prev) => prev.map((f) => (f.id === item.id ? { ...f, category: value } : f)))
    const { error } = await supabase.from('presskit_files').update({ category: value }).eq('id', item.id)
    if (error) {
      setError(`Kunne ikke endre kategori: ${error.message}`)
      fetch()
    }
  }

  const handleDragStart = (index) => {
    dragIndexRef.current = index
  }

  const handleDragOver = (e, index) => {
    e.preventDefault()
    setDragOverIndex(index)
  }

  const handleDrop = async (e, dropIndex) => {
    e.preventDefault()
    const dragIndex = dragIndexRef.current
    if (dragIndex === null || dragIndex === dropIndex) {
      setDragOverIndex(null)
      return
    }

    const reordered = [...files]
    const [moved] = reordered.splice(dragIndex, 1)
    reordered.splice(dropIndex, 0, moved)

    setFiles(reordered)
    setDragOverIndex(null)
    dragIndexRef.current = null

    const results = await Promise.all(
      reordered.map((f, i) =>
        supabase.from('presskit_files').update({ sort_order: i }).eq('id', f.id)
      )
    )

    const failed = results.find((r) => r.error)
    if (failed) setError(`Kunne ikke lagre rekkefølgen: ${failed.error.message}`)
  }

  const handleDragEnd = () => {
    setDragOverIndex(null)
    dragIndexRef.current = null
  }

  const getUrl = (path) =>
    supabase.storage.from('presskit').getPublicUrl(path).data.publicUrl

  return (
    <div className={shared.editor}>
      <PressTextsEditor />
      <PressTextsEditor
        fields={FACT_TEXTS}
        summary="Faktaboks og kontakt"
        hint="Vises på /press. Én linje per punkt, «Etikett: verdi», f.eks. «Duration: 2 × 50 min with interval». E-postadresser blir klikkbare."
        saveLabel="Lagre faktaboks og kontakt"
      />
      <PressTextsEditor
        fields={CAMPAIGN_TEXTS}
        summary="Kampanjepakke for arrangører"
        hint="Ferdige tekster arrangøren kopierer, én per fase fram mot konserten. La [STED], [DATO] osv. stå i hakeparentes; dem fyller arrangøren ut. Plakat og grafikk lastes opp under Dokumenter med kategori «Presse»."
        saveLabel="Lagre kampanjetekster"
        open={false}
      />
      <PressLinksManager />

      <PressTextsEditor
        fields={TECH_TEXTS}
        summary="Tekst på /tech"
        hint="Vises øverst på shineonyou.no/tech, for teknisk sjef: kontakt for produksjon, rigg- og lydsjekktider, strøm, behov for lys og video. Ikke legg inn honorar eller private telefonnumre."
        saveLabel="Lagre tekst"
      />

      <h3>Dokumenter</h3>
      <p className={shared.fieldHint}>
        «Teknisk» vises på shineonyou.no/tech (rider, stageplot, inputliste),
        «Presse» på shineonyou.no/press. Dra for å sortere. Logoene ligger i
        koden og styres ikke herfra.
      </p>

      {error && <p className={shared.error}>{error}</p>}

      <div className={shared.form}>
        <div className={shared.formRow}>
          <label>Etikett</label>
          <input
            type="text"
            value={label}
            onChange={(e) => setLabel(e.target.value)}
            placeholder="f.eks. Teknisk rider, Stageplot"
          />
        </div>
        <div className={shared.formRow}>
          <label htmlFor="presskit-category">Vises på</label>
          <select id="presskit-category" value={category} onChange={(e) => setCategory(e.target.value)}>
            {DOCUMENT_CATEGORIES.map((c) => <option key={c.value} value={c.value}>{c.label}</option>)}
          </select>
        </div>
        <div className={shared.formRow}>
          <label>Fil</label>
          <input
            ref={fileInputRef}
            type="file"
            onChange={handleUpload}
            disabled={uploading || !label.trim()}
          />
        </div>
        {uploading && <span>Laster opp…</span>}
      </div>

      <div className={shared.fileList}>
        {files.map((f, i) => (
          <div
            key={f.id}
            className={`${shared.fileItem}${dragOverIndex === i ? ` ${shared.videoDragOver}` : ''}`}
            draggable
            onDragStart={() => handleDragStart(i)}
            onDragOver={(e) => handleDragOver(e, i)}
            onDrop={(e) => handleDrop(e, i)}
            onDragEnd={handleDragEnd}
          >
            <span>{f.label}</span>
            <select
              aria-label={`Kategori for ${f.label}`}
              value={f.category ?? 'technical'}
              onChange={(e) => handleCategory(f, e.target.value)}
            >
              {DOCUMENT_CATEGORIES.map((c) => <option key={c.value} value={c.value}>{c.label}</option>)}
            </select>
            <a href={getUrl(f.storage_path)} target="_blank" rel="noreferrer">Last ned</a>
            <button onClick={() => handleDelete(f)}>Slett</button>
          </div>
        ))}
      </div>
    </div>
  )
}
