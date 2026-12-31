import { useEffect, useRef, useState } from 'react'
import { supabase } from '../../lib/supabase'
import { storageUpload, storageRemove } from '../../lib/auditStorage'
import { MAX_UPLOAD_BYTES, MEDIA_KINDS, ORIENTATIONS, orientationFrom } from '../../lib/media'
import { makePreview } from '../../lib/mediaPreview'
import shared from './AdminShared.module.css'

const BUCKET = 'media'

// Reels lastes som regel opp hit; bilder og lengre video ligger på Jottacloud.
const DEFAULT_SOURCE = { photo: 'link', video: 'link', reel: 'upload' }

const EMPTY = {
  kind: 'reel',
  source: 'upload',
  url: '',
  caption: '',
  credit: '',
  orientation: '',
}

const kindLabel = (value) => MEDIA_KINDS.find((k) => k.value === value)?.admin ?? value
const publicUrl = (path) => supabase.storage.from(BUCKET).getPublicUrl(path).data.publicUrl
const safeName = (name) => name.replace(/[^a-zA-Z0-9._-]/g, '_')

export default function MediaManager() {
  const [items, setItems] = useState([])
  const [form, setForm] = useState(EMPTY)
  const [file, setFile] = useState(null)
  const [previewFile, setPreviewFile] = useState(null)
  // Elementet som redigeres, eller null når skjemaet legger til nytt.
  const [editing, setEditing] = useState(null)
  const [busy, setBusy] = useState('')
  const [error, setError] = useState('')
  const [dragOverIndex, setDragOverIndex] = useState(null)
  const dragIndexRef = useRef(null)
  const fileInputRef = useRef(null)
  const previewInputRef = useRef(null)

  const fetchItems = async () => {
    const { data, error } = await supabase.from('media_items').select('*').order('sort_order')
    if (error) {
      setError(`Kunne ikke hente mediabanken: ${error.message}`)
      return
    }
    setItems(data ?? [])
  }

  useEffect(() => { fetchItems() }, [])

  const set = (field) => (e) => setForm((f) => ({ ...f, [field]: e.target.value }))

  const setKind = (e) => {
    const kind = e.target.value
    setForm((f) => ({ ...f, kind, source: DEFAULT_SOURCE[kind] }))
  }

  // En opplastet fil kan ikke byttes ved redigering; slett og legg til på nytt.
  const isUpload = editing ? Boolean(editing.storage_path) : form.source === 'upload'
  const validUrl = /^https?:\/\/\S+$/.test(form.url.trim())
  const tooBig = !editing && isUpload && file && file.size > MAX_UPLOAD_BYTES
  const canSubmit = !busy && (editing ? isUpload || validUrl : isUpload ? file && !tooBig : validUrl)

  const startEdit = (item) => {
    setError('')
    setEditing(item)
    setForm({
      kind: item.kind,
      source: item.storage_path ? 'upload' : 'link',
      url: item.url ?? '',
      caption: item.caption ?? '',
      credit: item.credit ?? '',
      orientation: item.orientation ?? '',
    })
    setFile(null)
    setPreviewFile(null)
    if (previewInputRef.current) previewInputRef.current.value = ''
    window.scrollTo?.({ top: 0, behavior: 'smooth' })
  }

  const resetForm = () => {
    setEditing(null)
    setForm((f) => ({ ...EMPTY, kind: f.kind, source: DEFAULT_SOURCE[f.kind] }))
    setFile(null)
    setPreviewFile(null)
    if (fileInputRef.current) fileInputRef.current.value = ''
    if (previewInputRef.current) previewInputRef.current.value = ''
  }

  const handleSubmit = async (e) => {
    e.preventDefault()
    if (!canSubmit) return
    setError('')
    const uploaded = []
    const stamp = Date.now()

    if (editing) {
      await saveEdit()
      return
    }

    try {
      let storagePath = null
      let previewPath = null
      let orientation = form.orientation || null

      // Forhåndsbildet lages av den opplastede fila, eller av bildet man valgte
      // som forhåndsvisning til en lenke. Feiler det, går vi videre uten.
      const previewSource = isUpload ? file : previewFile
      let preview = null
      if (previewSource) {
        setBusy('Lager forhåndsbilde…')
        try {
          preview = await makePreview(previewSource)
        } catch (err) {
          console.warn('[media] forhåndsbilde', err)
        }
      }
      if (preview && !orientation) orientation = orientationFrom(preview.width, preview.height)

      if (isUpload) {
        setBusy('Laster opp…')
        storagePath = `${form.kind}/${stamp}-${safeName(file.name)}`
        const { error } = await storageUpload(BUCKET, storagePath, file, { upsert: false })
        if (error) throw new Error(`Opplastingen feilet: ${error.message}`)
        uploaded.push(storagePath)
      }

      if (preview) {
        previewPath = `previews/${stamp}.jpg`
        const { error } = await storageUpload(BUCKET, previewPath, preview.blob, { upsert: false, contentType: 'image/jpeg' })
        if (error) throw new Error(`Forhåndsbildet kunne ikke lastes opp: ${error.message}`)
        uploaded.push(previewPath)
      }

      setBusy('Lagrer…')
      const { error } = await supabase.from('media_items').insert([{
        kind: form.kind,
        storage_path: storagePath,
        url: isUpload ? null : form.url.trim(),
        preview_path: previewPath,
        caption: form.caption.trim() || null,
        credit: form.credit.trim() || null,
        orientation,
        sort_order: items.length,
      }])
      if (error) throw new Error(`Kunne ikke lagre: ${error.message}`)

      resetForm()
    } catch (err) {
      // Filer uten rad er usynlige i admin og blir liggende som søppel.
      if (uploaded.length) await storageRemove(BUCKET, uploaded)
      setError(err.message)
    } finally {
      setBusy('')
      fetchItems()
    }
  }

  const saveEdit = async () => {
    let newPreview = null
    try {
      const patch = {
        kind: form.kind,
        caption: form.caption.trim() || null,
        credit: form.credit.trim() || null,
        orientation: form.orientation || null,
      }
      if (!editing.storage_path) patch.url = form.url.trim()

      if (previewFile) {
        setBusy('Lager forhåndsbilde…')
        const preview = await makePreview(previewFile)
        newPreview = `previews/${Date.now()}.jpg`
        setBusy('Laster opp…')
        const { error } = await storageUpload(BUCKET, newPreview, preview.blob, { upsert: false, contentType: 'image/jpeg' })
        if (error) {
          newPreview = null
          throw new Error(`Forhåndsbildet kunne ikke lastes opp: ${error.message}`)
        }
        patch.preview_path = newPreview
        if (!patch.orientation) patch.orientation = orientationFrom(preview.width, preview.height)
      }

      setBusy('Lagrer…')
      const { error } = await supabase.from('media_items').update(patch).eq('id', editing.id)
      if (error) throw new Error(`Kunne ikke lagre: ${error.message}`)

      // Det gamle forhåndsbildet brukes ikke lenger.
      if (newPreview && editing.preview_path) await storageRemove(BUCKET, [editing.preview_path])
      resetForm()
    } catch (err) {
      if (newPreview) await storageRemove(BUCKET, [newPreview])
      setError(err.message)
    } finally {
      setBusy('')
      fetchItems()
    }
  }

  const togglePublished = async (item) => {
    setError('')
    const { error } = await supabase
      .from('media_items')
      .update({ is_published: !item.is_published })
      .eq('id', item.id)
    if (error) setError(`Kunne ikke endre: ${error.message}`)
    fetchItems()
  }

  const handleDelete = async (item) => {
    if (!window.confirm(`Slette «${item.caption || kindLabel(item.kind)}» fra mediabanken?`)) return
    setError('')
    const paths = [item.storage_path, item.preview_path].filter(Boolean)
    if (paths.length) {
      const { error } = await storageRemove(BUCKET, paths)
      if (error) {
        setError(`Kunne ikke slette fila: ${error.message}`)
        return
      }
    }
    const { error } = await supabase.from('media_items').delete().eq('id', item.id)
    if (error) setError(`Kunne ikke slette raden: ${error.message}`)
    fetchItems()
  }

  const handleDrop = async (e, dropIndex) => {
    e.preventDefault()
    const dragIndex = dragIndexRef.current
    setDragOverIndex(null)
    dragIndexRef.current = null
    if (dragIndex === null || dragIndex === dropIndex) return

    const reordered = [...items]
    const [moved] = reordered.splice(dragIndex, 1)
    reordered.splice(dropIndex, 0, moved)
    setItems(reordered)

    const results = await Promise.all(
      reordered.map((m, i) => supabase.from('media_items').update({ sort_order: i }).eq('id', m.id))
    )
    const failed = results.find((r) => r.error)
    if (failed) setError(`Kunne ikke lagre rekkefølgen: ${failed.error.message}`)
  }

  return (
    <div className={shared.editor}>
      <p className={shared.fieldHint}>
        Vises på shineonyou.no/media, fordelt på fanene Photos, Video og Reels, i rekkefølgen
        under. Last opp filer på inntil {MAX_UPLOAD_BYTES / 1024 / 1024} MB (typisk reels), eller lenk videre til Jottacloud,
        YouTube o.l. Legg bare inn materiale fotografen eller den som filmet har godkjent for
        promobruk.
      </p>

      {error && <p className={shared.error}>{error}</p>}

      <form className={shared.form} onSubmit={handleSubmit}>
        <div className={shared.formRow}>
          <label htmlFor="media-kind">Type</label>
          <select id="media-kind" value={form.kind} onChange={setKind}>
            {MEDIA_KINDS.map((k) => <option key={k.value} value={k.value}>{k.admin}</option>)}
          </select>
        </div>

        {editing && (
          <p className={shared.fieldHint}>
            Redigerer «{editing.caption || kindLabel(editing.kind)}».
            {editing.storage_path && ' Selve fila kan ikke byttes; slett elementet og last opp på nytt for det.'}
          </p>
        )}

        {!editing && <div className={shared.formRow}>
          <label htmlFor="media-source">Kilde</label>
          <select id="media-source" value={form.source} onChange={set('source')}>
            <option value="upload">Last opp fil</option>
            <option value="link">Lenke (Jottacloud, YouTube …)</option>
          </select>
        </div>}

        {editing && isUpload ? null : isUpload ? (
          <div className={shared.formRow}>
            <label htmlFor="media-file">Fil</label>
            <input
              id="media-file"
              ref={fileInputRef}
              type="file"
              accept={form.kind === 'photo' ? 'image/*' : 'video/*'}
              onChange={(e) => setFile(e.target.files[0] ?? null)}
            />
            {tooBig && (
              <span className={shared.error}>
                Fila er {Math.round(file.size / 1024 / 1024)} MB; grensen er {MAX_UPLOAD_BYTES / 1024 / 1024} MB. Legg den på
                Jottacloud og bruk «Lenke» i stedet.
              </span>
            )}
          </div>
        ) : (
          <>
            <div className={shared.formRow}>
              <label htmlFor="media-url">Lenke</label>
              <input id="media-url" type="url" value={form.url} onChange={set('url')} placeholder="https://www.jottacloud.com/s/…" />
            </div>
            <div className={shared.formRow}>
              <label htmlFor="media-preview">
                {editing?.preview_path ? 'Bytt forhåndsbilde (valgfritt)' : 'Forhåndsbilde (valgfritt)'}
              </label>
              <input
                id="media-preview"
                ref={previewInputRef}
                type="file"
                accept="image/*,video/*"
                onChange={(e) => setPreviewFile(e.target.files[0] ?? null)}
              />
              <span className={shared.fieldHint}>
                Et bilde (eller selve videoen) som vises i rutenettet. Det lages en liten kopi; originalen lastes ikke opp.
              </span>
            </div>
          </>
        )}

        <div className={shared.formRow}>
          <label htmlFor="media-orientation">Format</label>
          <select id="media-orientation" value={form.orientation} onChange={set('orientation')}>
            <option value="">{(!editing && isUpload) || previewFile ? 'Finn automatisk' : 'Ikke oppgitt'}</option>
            {ORIENTATIONS.map((o) => <option key={o.value} value={o.value}>{o.admin}</option>)}
          </select>
        </div>

        <div className={shared.formRow}>
          <label htmlFor="media-caption">Bildetekst</label>
          <input id="media-caption" type="text" value={form.caption} onChange={set('caption')} placeholder="f.eks. Comfortably Numb, Hamar kulturhus 2026" />
        </div>

        <div className={shared.formRow}>
          <label htmlFor="media-credit">Kreditt</label>
          <input id="media-credit" type="text" value={form.credit} onChange={set('credit')} placeholder="Fotograf eller den som filmet" />
        </div>

        {editing && isUpload && (
          <div className={shared.formRow}>
            <label htmlFor="media-preview">Bytt forhåndsbilde (valgfritt)</label>
            <input
              id="media-preview"
              ref={previewInputRef}
              type="file"
              accept="image/*,video/*"
              onChange={(e) => setPreviewFile(e.target.files[0] ?? null)}
            />
          </div>
        )}

        <div className={shared.formActions}>
          <button type="submit" disabled={!canSubmit}>
            {busy || (editing ? 'Lagre endringer' : 'Legg til i mediabanken')}
          </button>
          {editing && <button type="button" onClick={resetForm} disabled={Boolean(busy)}>Avbryt</button>}
        </div>
      </form>

      <p className={shared.fieldHint}>
        {items.length} elementer · {items.filter((i) => i.is_published).length} publisert. Dra for å sortere.
      </p>

      <div className={shared.fileList}>
        {items.map((m, i) => (
          <div
            key={m.id}
            className={`${shared.fileItem}${dragOverIndex === i ? ` ${shared.videoDragOver}` : ''}`}
            draggable
            onDragStart={() => { dragIndexRef.current = i }}
            onDragOver={(e) => { e.preventDefault(); setDragOverIndex(i) }}
            onDrop={(e) => handleDrop(e, i)}
            onDragEnd={() => { setDragOverIndex(null); dragIndexRef.current = null }}
          >
            {m.preview_path ? (
              <img src={publicUrl(m.preview_path)} alt="" style={{ width: 64, height: 40, objectFit: 'cover' }} />
            ) : (
              <div style={{ width: 64, height: 40, background: '#333' }} />
            )}
            <span>
              <strong>{kindLabel(m.kind)}</strong> · {m.caption || '(uten bildetekst)'}
              {m.credit && <> · {m.credit}</>}
            </span>
            <a href={m.storage_path ? publicUrl(m.storage_path) : m.url} target="_blank" rel="noreferrer">
              {m.storage_path ? 'Fil' : 'Lenke'}
            </a>
            <label style={{ display: 'flex', alignItems: 'center', gap: 4 }}>
              <input type="checkbox" checked={m.is_published} onChange={() => togglePublished(m)} />
              Publisert
            </label>
            <button type="button" onClick={() => startEdit(m)}>Rediger</button>
            <button type="button" onClick={() => handleDelete(m)}>Slett</button>
          </div>
        ))}
      </div>
    </div>
  )
}
