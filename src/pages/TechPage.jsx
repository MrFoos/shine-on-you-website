import { useEffect, useState } from 'react'
import { Helmet } from 'react-helmet-async'
import { Link } from 'react-router-dom'
import Nav from '../components/Nav'
import Footer from '../components/Footer'
import SEO from '../components/SEO'
import { supabase } from '../lib/supabase'
import { sortPressKitFiles } from '../lib/presskit'
import { documentsIn } from '../lib/press'
import styles from './PressPage.module.css'

// Uoppført side for teknisk sjef og produksjon på konsertstedet. Samme
// noindex-lag som /press, se BRANDING.md. Dokumentene og teksten styres fra
// admin → Tech.
export default function TechPage() {
  const [documents, setDocuments] = useState([])
  const [notes, setNotes] = useState('')
  const [loading, setLoading] = useState(true)

  useEffect(() => {
    Promise.all([
      supabase
        .from('presskit_files')
        .select('*')
        .then(({ data }) => setDocuments(sortPressKitFiles(documentsIn(data, 'technical')))),
      supabase
        .from('press_texts')
        .select('key, body')
        .eq('key', 'tech_notes')
        .then(({ data }) => setNotes(data?.[0]?.body?.trim() ?? '')),
    ]).finally(() => setLoading(false))
  }, [])

  return (
    <div className="container">
      <SEO
        title="Technical info"
        description="Technical rider, stage plot and production information for venues hosting Shine On You."
        canonicalPath="/tech"
      />
      <Helmet>
        <meta name="robots" content="noindex, nofollow" />
      </Helmet>
      <Nav />
      <main id="main-content">
        <section className={styles.pressPage}>
          <h1>Technical info</h1>
          <p className={styles.intro}>
            For venues and production crew: technical rider, stage plot and what we need on the
            day. Logos and press texts are on the <Link to="/press">press page</Link>.
          </p>

          {loading && (
            <div role="status" aria-label="Loading technical info"><div className="events-spinner" /></div>
          )}

          {!loading && notes && (
            <div className={styles.texts}>
              <h2>Production</h2>
              <p className={styles.textBody}>{notes}</p>
            </div>
          )}

          {!loading && documents.length > 0 && (
            <div className={styles.documents}>
              <h2>Documents</h2>
              <ul className={styles.fileList}>
                {documents.map((doc) => (
                  <li key={doc.id}>
                    <a
                      href={supabase.storage.from('presskit').getPublicUrl(doc.storage_path).data.publicUrl}
                      download
                      className={styles.fileBtn}
                    >
                      <span className={styles.fileLabel}>{doc.label}</span>
                      <span className={styles.fileMeta}>
                        {doc.storage_path.split('.').pop().toUpperCase()}
                      </span>
                    </a>
                  </li>
                ))}
              </ul>
            </div>
          )}

          {!loading && !notes && documents.length === 0 && (
            <p className={styles.intro}>
              Technical documents are on their way. Contact us at{' '}
              <a href="mailto:shineonyouband@gmail.com">shineonyouband@gmail.com</a> in the meantime.
            </p>
          )}
        </section>
      </main>
      <Footer />
    </div>
  )
}
