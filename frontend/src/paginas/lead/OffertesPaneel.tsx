import { useState } from 'react'
import { useMutation, useQueryClient } from '@tanstack/react-query'
import { useNavigate } from '@tanstack/react-router'
import { api } from '../../lib/api'
import { datum, euro } from '../../lib/formaat'
import type { LeadOfferte, Offerte } from '../../lib/types'
import { Badge, Knop, Paneel } from '../../ui'

/* Ramingen en offertes op de lead (TS-04 sectie 11). De knop Raming / offerte
   opent de keuze prijsraming of prijsofferte, daarna opent de editor. Zodra er
   een dossier is hangen ze onder het project, maar ze blijven hier zichtbaar. */
export default function OffertesPaneel({ leadId, offertes, magMaken, onFout }: {
  leadId: string; offertes: LeadOfferte[]; magMaken: boolean; onFout: (tekst: string) => void
}) {
  const qc = useQueryClient()
  const navigeer = useNavigate()
  const [keuze, zetKeuze] = useState(false)
  const maak = useMutation({
    mutationFn: (soort: 'prijsraming' | 'offerte') =>
      api.post<Offerte>(`/leads/${leadId}/offertes`, { taal: null, soort }),
    onSuccess: o => {
      qc.invalidateQueries({ queryKey: ['lead', leadId] })
      qc.invalidateQueries({ queryKey: ['leads'] })
      navigeer({ to: '/offertes/$offerteId', params: { offerteId: o.id } })
    },
    onError: f => onFout((f as Error).message)
  })
  const open = (id: string) => navigeer({ to: '/offertes/$offerteId', params: { offerteId: id } })
  return (
    <Paneel titel="Ramingen en offertes" actie={magMaken && (
      <div className="relative">
        <Knop variant="secundair" onClick={() => zetKeuze(v => !v)} disabled={maak.isPending}>
          {maak.isPending ? 'Bezig…' : 'Raming / offerte ▾'}
        </Knop>
        {keuze && (
          <>
            <div className="fixed inset-0 z-10" onClick={() => zetKeuze(false)} />
            <div role="menu" className="absolute right-0 z-20 mt-1 w-52 overflow-hidden rounded-control border border-inkt/10 bg-vlak-surface shadow-md">
              {([['prijsraming', 'Prijsraming'], ['offerte', 'Prijsofferte']] as const).map(([waarde, label]) => (
                <button key={waarde} type="button" role="menuitem"
                  onClick={() => { zetKeuze(false); maak.mutate(waarde) }}
                  className="block w-full px-4 py-2.5 text-left text-sm text-inkt-body hover:bg-inkt/[.05]">
                  {label}
                </button>
              ))}
            </div>
          </>
        )}
      </div>
    )}>
      {offertes.length === 0 ? (
        <p className="text-sm text-inkt-muted">
          Nog geen raming of offerte. Een raming zet de lead op Prijsraming, een offerte op Prijsofferte.
        </p>
      ) : (
        <ul className="divide-y divide-inkt/[.06]">
          {offertes.map(o => (
            <li key={o.id}>
              <button type="button" onClick={() => open(o.id)}
                className="flex w-full items-center justify-between gap-3 py-2.5 text-left transition hover:bg-inkt/[.03]">
                <span className="text-sm">
                  <span className="font-semibold text-inkt">{o.soort === 'prijsraming' ? 'Prijsraming' : 'Offerte'} {o.nummer}</span>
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
