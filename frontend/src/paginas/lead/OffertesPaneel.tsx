import { useState } from 'react'
import { useMutation, useQueryClient } from '@tanstack/react-query'
import { useNavigate } from '@tanstack/react-router'
import { ChevronDown } from 'lucide-react'
import { clsx } from 'clsx'
import { api } from '../../lib/api'
import { groepeerVersies } from '../../lib/offertes'
import OfferteRijActies, { SignatureLabel } from '../offerte/OfferteRijActies'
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
  // Eén lijn per offertenummer met de laatste versie; oudere versies klap je uit (TS-05 L13).
  const groepen = groepeerVersies(offertes.filter(o => o.soort !== 'prijsraming'))
  const [uitgeklapt, zetUitgeklapt] = useState<string | null>(null)
  const open = (id: string) => navigeer({ to: '/offertes/$offerteId', params: { offerteId: id } })
  const lijn = (o: LeadOfferte, oud?: boolean) => (
    <button type="button" onClick={() => open(o.id)}
      className={clsx('flex min-w-0 flex-1 items-center justify-between gap-3 py-2.5 text-left transition hover:bg-inkt/[.03]', oud && 'pl-5')}>
      <span className="text-sm">
        {oud ? <span className="text-inkt-body">Versie {o.versieOfferte}</span>
          : <span className="font-semibold text-inkt">Offerte {o.nummer}</span>}
        <span className="text-inkt-muted">{oud ? '' : ` · versie ${o.versieOfferte}`} · {datum(o.aangemaaktOp)}</span>
      </span>
      <span className="flex items-center gap-3">
        <span className={clsx('cijfers text-sm', oud ? 'text-inkt-muted' : 'text-inkt-body')}>{euro(o.totaalInclBtw)}</span>
        <SignatureLabel signature={o.signature} />
        <Badge status={o.status} />
      </span>
    </button>
  )
  return (
    <Paneel titel="Offertes" actie={magMaken && (
      <Knop variant="secundair" onClick={() => maak.mutate()} disabled={maak.isPending}>
        {maak.isPending ? 'Bezig…' : 'Prijsofferte maken ↗'}
      </Knop>
    )}>
      {groepen.length === 0 ? (
        <p className="text-sm text-inkt-muted">
          Nog geen offertes.
        </p>
      ) : (
        <ul className="divide-y divide-inkt/[.06]">
          {groepen.map(({ laatste, ouder }) => {
            const isOpen = uitgeklapt === laatste.nummer
            return (
              <li key={laatste.nummer}>
                <div className="flex items-center gap-1">
                  {lijn(laatste)}
                  {/* Potlood, pdf bekijken, verzenden, vuilbak enz. (Tom 7 dec). */}
                  <OfferteRijActies offerte={laatste} magBewerken={magMaken} />
                  {ouder.length > 0 ? (
                    <button type="button" onClick={() => zetUitgeklapt(isOpen ? null : laatste.nummer)}
                      aria-expanded={isOpen} title={isOpen ? 'Vorige versies verbergen' : `Vorige versies tonen (${ouder.length})`}
                      aria-label={isOpen ? 'Vorige versies verbergen' : 'Vorige versies tonen'}
                      className="focusring flex h-8 w-8 shrink-0 items-center justify-center rounded-control text-inkt-muted hover:bg-bronze-500/10 hover:text-bronze-600">
                      <ChevronDown size={16} strokeWidth={1.8} className={clsx('transition', isOpen && 'rotate-180')} />
                    </button>
                  ) : <span className="w-8 shrink-0" />}
                </div>
                {isOpen && (
                  <ul className="mb-2 border-l-2 border-bronze-500/30 ml-1">
                    {ouder.map(o => <li key={o.id} className="flex items-center gap-1 pr-9">{lijn(o, true)}<OfferteRijActies offerte={o} magBewerken={magMaken} /></li>)}
                  </ul>
                )}
              </li>
            )
          })}
        </ul>
      )}
    </Paneel>
  )
}
