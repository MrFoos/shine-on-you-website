import { useEffect, useRef, useState } from 'react'
import { supabase } from '../../lib/supabase'
import { storageUpload, storageRemove } from '../../lib/auditStorage'
import { sortPressKitFiles } from '../../lib/presskit'
import shared from './AdminShared.module.css'
import { documentsIn } from '../../lib/press'

// Dokumentene for én side: «technical» på /tech eller «press» på /press.
// Begge ligger i presskit_files; kategorien avgjør hvor de vises.
const PAGES = {
  technical: { path: '/tech', other: 'press', otherPath: '/press', placeholder: 'f.eks. Teknisk rider, Stageplot, Inputliste' },
  press: { path: '/press', other: 'technical', otherPath: '/tech', placeholder: 'f.eks. Plakatmal (PDF), Grafikk 1080×1080' },
}

export default function DocumentsManager({ category }) {
  const page = PAGES[category]
  const [files, setFiles] = useState([])
  const [uploading, setUploading] = useState(false)
  const [error, setError] = useState('')
  const [label, setLabel] = useState('')
  const [dragOverIndex, setDragOverIndex] = useState(null)
  const dragIndexRef = useRef(null)
  const fileInputRef = useRef(null)

  const fetch = async () => {
    const { data, error } = await supabase.from('presskit_files').select('*')
    if (error) {
      setError(`Kunne ikke hente filene: ${error.message}`)
      return
    }
    setFiles(sortPressKitFiles(documentsIn(data, category)))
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

  const handleMove = async (item) => {
    setError('')
    const { error } = await supabase
      .from('presskit_files')
      .update({ category: page.other })
      .eq('id', item.id)
    if (error) setError(`Kunne ikke flytte dokumentet: ${error.message}`)
    fetch()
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
    <div>
      <h3>Dokumenter på {page.path}</h3>
      <p className={shared.fieldHint}>
        Gi hver fil en etikett; det er den besøkende ser. Dra for å sortere. «Flytt til
        {' '}{page.otherPath}» flytter dokumentet til den andre siden.
      </p>

      {error && <p className={shared.error}>{error}</p>}

      <div className={shared.form}>
        <div className={shared.formRow}>
          <label htmlFor={`docs-label-${category}`}>Etikett</label>
          <input
            id={`docs-label-${category}`}
            type="text"
            value={label}
            onChange={(e) => setLabel(e.target.value)}
            placeholder={page.placeholder}
          />
        </div>
        <div className={shared.formRow}>
          <label htmlFor={`docs-file-${category}`}>Fil</label>
          <input
            id={`docs-file-${category}`}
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
            <a href={getUrl(f.storage_path)} target="_blank" rel="noreferrer">Last ned</a>
            <button type="button" onClick={() => handleMove(f)}>Flytt til {page.otherPath}</button>
            <button type="button" onClick={() => handleDelete(f)}>Slett</button>
          </div>
        ))}
      </div>
    </div>
  )
}
