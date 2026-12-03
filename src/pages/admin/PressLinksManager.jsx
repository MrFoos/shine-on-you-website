import { useEffect, useRef, useState } from 'react'
import { supabase } from '../../lib/supabase'
import shared from './AdminShared.module.css'

export default function PressLinksManager() {
  const [links, setLinks] = useState([])
  const [label, setLabel] = useState('')
  const [url, setUrl] = useState('')
  const [error, setError] = useState('')
  const [dragOverIndex, setDragOverIndex] = useState(null)
  const dragIndexRef = useRef(null)

  const fetchLinks = async () => {
    const { data, error } = await supabase.from('press_links').select('*').order('sort_order')
    if (error) {
      setError(`Kunne ikke hente lenkene: ${error.message}`)
      return
    }
    setLinks(data ?? [])
  }

  useEffect(() => { fetchLinks() }, [])

  const validUrl = /^https?:\/\/\S+$/.test(url.trim())

  const handleAdd = async (e) => {
    e.preventDefault()
    if (!label.trim() || !validUrl) return
    setError('')
    const { error } = await supabase
      .from('press_links')
      .insert([{ label: label.trim(), url: url.trim(), sort_order: links.length }])
    if (error) {
      setError(`Kunne ikke lagre lenken: ${error.message}`)
      return
    }
    setLabel('')
    setUrl('')
    fetchLinks()
  }

  const handleDelete = async (link) => {
    if (!window.confirm(`Slette lenken "${link.label}"?`)) return
    setError('')
    const { error } = await supabase.from('press_links').delete().eq('id', link.id)
    if (error) setError(`Kunne ikke slette lenken: ${error.message}`)
    fetchLinks()
  }

  const handleDrop = async (e, dropIndex) => {
    e.preventDefault()
    const dragIndex = dragIndexRef.current
    setDragOverIndex(null)
    dragIndexRef.current = null
    if (dragIndex === null || dragIndex === dropIndex) return

    const reordered = [...links]
    const [moved] = reordered.splice(dragIndex, 1)
    reordered.splice(dropIndex, 0, moved)
    setLinks(reordered)

    const results = await Promise.all(
      reordered.map((l, i) => supabase.from('press_links').update({ sort_order: i }).eq('id', l.id))
    )
    const failed = results.find((r) => r.error)
    if (failed) setError(`Kunne ikke lagre rekkefølgen: ${failed.error.message}`)
  }

  return (
    <details className={shared.form} open>
      <summary style={{ cursor: 'pointer', fontWeight: 600 }}>Lenker</summary>
      <p className={shared.fieldHint}>
        Video, sosiale medier, strømming og lignende. Vises på /press i denne rekkefølgen; dra for å sortere.
      </p>

      {error && <p className={shared.error}>{error}</p>}

      <form onSubmit={handleAdd}>
        <div className={shared.formRow}>
          <label htmlFor="press-link-label">Navn</label>
          <input id="press-link-label" type="text" value={label} onChange={(e) => setLabel(e.target.value)} placeholder="f.eks. Spotify, Livevideo fra Hamar" />
        </div>
        <div className={shared.formRow}>
          <label htmlFor="press-link-url">Adresse</label>
          <input id="press-link-url" type="url" value={url} onChange={(e) => setUrl(e.target.value)} placeholder="https://…" />
        </div>
        <div className={shared.formActions}>
          <button type="submit" disabled={!label.trim() || !validUrl}>Legg til lenke</button>
        </div>
      </form>

      <div className={shared.fileList}>
        {links.map((l, i) => (
          <div
            key={l.id}
            className={`${shared.fileItem}${dragOverIndex === i ? ` ${shared.videoDragOver}` : ''}`}
            draggable
            onDragStart={() => { dragIndexRef.current = i }}
            onDragOver={(e) => { e.preventDefault(); setDragOverIndex(i) }}
            onDrop={(e) => handleDrop(e, i)}
            onDragEnd={() => { setDragOverIndex(null); dragIndexRef.current = null }}
          >
            <span>{l.label}</span>
            <a href={l.url} target="_blank" rel="noreferrer">{l.url}</a>
            <button type="button" onClick={() => handleDelete(l)}>Slett</button>
          </div>
        ))}
      </div>
    </details>
  )
}
