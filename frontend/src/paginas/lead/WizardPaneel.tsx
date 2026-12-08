import type { WizardGroep } from '../../lib/wizardvelden'
import { wizardLabel, wizardWaarde } from '../../lib/wizardvelden'
import { Paneel, PotloodKnop } from '../../ui'

/* De offerteaanvraag zoals de klant ze op de website samenstelde: de velden
   per groep. Opgesplitst uit LeadDetail.tsx (audit 2026-10-05). Puur tonen,
   geen eigen toestand. */
export default function WizardPaneel({ groepen, bewerkbaar, onBewerk }: {
  groepen: WizardGroep[]
  bewerkbaar: boolean
  onBewerk: () => void
}) {
  return (
          <Paneel titel="Offerteaanvraag" actie={bewerkbaar && <PotloodKnop onClick={onBewerk} />}>
            {groepen.map(groep => (
              <section key={groep.titel} className="mb-4 last:mb-0">
                {/* Groepskop als band met achtergrond voor meer hiërarchie (Tom 8 dec). */}
                <h3 className="mb-1 rounded-control bg-vlak-raised px-3 py-1.5 text-xs font-semibold uppercase tracking-[.14em] text-bronze-600">{groep.titel}</h3>
                <dl className="px-3 text-sm">
                  {groep.velden.map((veld, i) => (
                    <div key={i} className="flex justify-between gap-4 border-b border-inkt/[.06] py-1.5 last:border-0">
                      <dt className="text-inkt-muted">{wizardLabel(veld.label)}</dt>
                      <dd className="text-right font-medium">{wizardWaarde(veld)}</dd>
                    </div>
                  ))}
                </dl>
              </section>
            ))}
          </Paneel>
  )
}
