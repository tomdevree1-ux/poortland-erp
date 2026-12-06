import { useMutation, useQueryClient } from '@tanstack/react-query'
import { useNavigate } from '@tanstack/react-router'
import { api } from '../../lib/api'
import { datum, euro } from '../../lib/formaat'
import type { LeadOfferte, Offerte } from '../../lib/types'
import { Badge, Knop, Paneel } from '../../ui'

/* Offertes op de lead (TS-04 sectie 11). De prijsraming is de balk met bedrag en
   datum bovenaan de fiche, dus hier maak je enkel een prijsofferte (Tom 2026-12-06).
   Oudere prijsramingdocumenten blijven in de lijst staan. Zodra er een dossier is
   hangen ze onder het project, maar ze blijven hier zichtbaar. */
export default function OffertesPaneel({ leadId, offertes, magMaken, onFout }: {
  leadId: string; offertes: LeadOfferte[]; magMaken: boolean; onFout: (tekst: string) => void
}) {
  const qc = useQueryClient()
  const navigeer = useNavigate()
  const maak = useMutation({
    mutationFn: () => api.post<Offerte>(`/leads/${leadId}/offertes`, { taal: null, soort: 'offerte' }),
    onSuccess: o => {
      qc.invalidateQueries({ queryKey: ['lead', leadId] })
      qc.invalidateQueries({ queryKey: ['leads'] })
      navigeer({ to: '/offertes/$offerteId', params: { offerteId: o.id }, search: { bewerk: true } })
    },
    onError: f => onFout((f as Error).message)
  })
  // Enkel prijsoffertes; de prijsraming staat in de eigen balk erboven (Tom 6 dec).
  const lijst = offertes.filter(o => o.soort !== 'prijsraming')
  const open = (id: string) => navigeer({ to: '/offertes/$offerteId', params: { offerteId: id } })
  return (
    <Paneel titel="Offertes" actie={magMaken && (
      <Knop variant="secundair" onClick={() => maak.mutate()} disabled={maak.isPending}>
        {maak.isPending ? 'Bezig…' : 'Prijsofferte maken ↗'}
      </Knop>
    )}>
      {lijst.length === 0 ? (
        <p className="text-sm text-inkt-muted">
          Nog geen offertes.
        </p>
      ) : (
        <ul className="divide-y divide-inkt/[.06]">
          {lijst.map(o => (
            <li key={o.id}>
              <button type="button" onClick={() => open(o.id)}
                className="flex w-full items-center justify-between gap-3 py-2.5 text-left transition hover:bg-inkt/[.03]">
                <span className="text-sm">
                  <span className="font-semibold text-inkt">Offerte {o.nummer}</span>
                  <span className="text-inkt-muted"> · versie {o.versieOfferte} · {datum(o.aangemaaktOp)}</span>
                </span>
                <span className="flex items-center gap-3">
                  <span className="cijfers text-sm text-inkt-body">{euro(o.totaalInclBtw)}</span>
                  <Badge status={o.status} />
                </span>
              </button>
            </li>
          ))}
        </ul>
      )}
    </Paneel>
  )
}
