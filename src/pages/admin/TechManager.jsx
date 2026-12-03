import shared from './AdminShared.module.css'
import PressTextsEditor from './PressTextsEditor'
import DocumentsManager from './DocumentsManager'
import { TECH_TEXTS } from '../../lib/press'

// Fanen «Tech»: alt som vises på shineonyou.no/tech, for teknisk sjef og
// produksjon på konsertstedet.
export default function TechManager() {
  return (
    <div className={shared.editor}>
      <PressTextsEditor
        fields={TECH_TEXTS}
        summary="Produksjonstekst på /tech"
        hint="Vises øverst på shineonyou.no/tech: kontakt for produksjon, rigg- og lydsjekktider, strøm, behov for lys og video. Ikke legg inn honorar eller private telefonnumre."
        saveLabel="Lagre tekst"
      />
      <DocumentsManager category="technical" />
    </div>
  )
}
