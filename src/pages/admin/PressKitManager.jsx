import shared from './AdminShared.module.css'
import PressTextsEditor from './PressTextsEditor'
import PressLinksManager from './PressLinksManager'
import DocumentsManager from './DocumentsManager'
import { CAMPAIGN_TEXTS, FACT_TEXTS } from '../../lib/press'

// Fanen «Press»: alt som vises på shineonyou.no/press. Logoene ligger i koden
// og styres ikke herfra, se BRANDING.md.
export default function PressKitManager() {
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
        hint="Ferdige tekster arrangøren kopierer, én per fase fram mot konserten. La [STED], [DATO] osv. stå i hakeparentes; dem fyller arrangøren ut. Plakat og grafikk lastes opp under Dokumenter nederst."
        saveLabel="Lagre kampanjetekster"
        open={false}
      />
      <PressLinksManager />
      <DocumentsManager category="press" />
    </div>
  )
}
