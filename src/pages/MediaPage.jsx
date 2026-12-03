import { useEffect, useState } from 'react'
import { Helmet } from 'react-helmet-async'
import { Link } from 'react-router-dom'
import Nav from '../components/Nav'
import Footer from '../components/Footer'
import SEO from '../components/SEO'
import { supabase } from '../lib/supabase'
import { ORIENTATIONS, groupByKind, linkLabel } from '../lib/media'
import press from './PressPage.module.css'
import styles from './MediaPage.module.css'

// Uoppført mediabank for presse og arrangører, styrt fra admin → Mediabank.
// Samme noindex-lag som /press, se BRANDING.md.
const COLUMNS = 'id, kind, storage_path, url, preview_path, caption, credit, orientation, sort_order'

const fileUrl = (path, options) => supabase.storage.from('media').getPublicUrl(path, options).data.publicUrl

function MediaCard({ item, creditPrefix }) {
  const preview = item.preview_path ? fileUrl(item.preview_path) : null
  const format = ORIENTATIONS.find((o) => o.value === item.orientation)?.label
  const isVideoFile = item.storage_path && item.kind !== 'photo'
  const title = item.caption || 'Shine On You'

  return (
    <figure className={`${styles.card} ${item.orientation === 'portrait' ? styles.portrait : ''}`}>
      <div className={styles.frame}>
        {isVideoFile ? (
          <video
            src={fileUrl(item.storage_path)}
            poster={preview ?? undefined}
            controls
            playsInline
            preload="none"
            aria-label={title}
          />
        ) : preview || item.storage_path ? (
          <img src={preview ?? fileUrl(item.storage_path)} alt={title} loading="lazy" />
        ) : (
          <div className={styles.placeholder} aria-hidden="true">{linkLabel(item.url).replace(/^(Open|Watch) (in|on) /, '')}</div>
        )}
      </div>
      <figcaption>
        {item.caption && <p className={styles.caption}>{item.caption}</p>}
        <p className={styles.meta}>
          {[item.credit && `${creditPrefix}: ${item.credit}`, format].filter(Boolean).join(' · ')}
        </p>
        {item.storage_path ? (
          // ?download= gir Content-Disposition fra Supabase; download-attributtet
          // virker ikke på andre domener.
          <a className={styles.action} href={fileUrl(item.storage_path, { download: true })}>
            Download original
          </a>
        ) : (
          <a className={styles.action} href={item.url} target="_blank" rel="noreferrer">
            {linkLabel(item.url)}
          </a>
        )}
      </figcaption>
    </figure>
  )
}

export default function MediaPage() {
  const [items, setItems] = useState([])
  const [loading, setLoading] = useState(true)
  const [failed, setFailed] = useState(false)
  const [activeKind, setActiveKind] = useState(null)

  useEffect(() => {
    supabase
      .from('media_items')
      .select(COLUMNS)
      .eq('is_published', true)
      .order('sort_order')
      .then(({ data, error }) => {
        if (error) {
          console.error('[media]', error.message)
          setFailed(true)
        }
        setItems(data ?? [])
      })
      .catch(() => setFailed(true))
      .finally(() => setLoading(false))
  }, [])

  const groups = groupByKind(items)
  const current = groups.find((g) => g.value === activeKind) ?? groups[0]

  return (
    <div className="container">
      <SEO
        title="Media bank"
        description="Photos, video and reels from Shine On You for press and concert promotion."
        canonicalPath="/media"
      />
      <Helmet>
        <meta name="robots" content="noindex, nofollow" />
      </Helmet>
      <Nav />
      <main id="main-content">
        <section className={press.pressPage}>
          <h1>Media bank</h1>
          <p className={press.intro}>
            Photos, video and reels, free to use in coverage and to promote our concerts. Please
            credit the photographer. Press texts and logos are on the{' '}
            <Link to="/press">press page</Link>.
          </p>

          {loading ? (
            <div role="status" aria-label="Loading media"><div className="events-spinner" /></div>
          ) : failed ? (
            <p className={press.intro}>The media bank could not be loaded right now. Please try again later.</p>
          ) : !current ? (
            <p className={press.intro}>
              Material is on its way. Contact us at{' '}
              <a href="mailto:shineonyouband@gmail.com">shineonyouband@gmail.com</a> in the meantime.
            </p>
          ) : (
            <>
              <div className={`${press.langTabs} ${styles.tabs}`} role="tablist" aria-label="Media type">
                {groups.map((g) => (
                  <button
                    key={g.value}
                    type="button"
                    role="tab"
                    id={`media-tab-${g.value}`}
                    aria-selected={g.value === current.value}
                    aria-controls={`media-panel-${g.value}`}
                    className={press.langTab}
                    onClick={() => setActiveKind(g.value)}
                  >
                    {g.tab} <span className={styles.count}>{g.items.length}</span>
                  </button>
                ))}
              </div>
              <div
                role="tabpanel"
                id={`media-panel-${current.value}`}
                aria-labelledby={`media-tab-${current.value}`}
                className={styles.grid}
              >
                {current.items.map((item) => (
                  <MediaCard key={item.id} item={item} creditPrefix={current.creditPrefix} />
                ))}
              </div>
            </>
          )}
        </section>
      </main>
      <Footer />
    </div>
  )
}
