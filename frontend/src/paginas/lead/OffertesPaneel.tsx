import { useState } from 'react'
import { useMutation, useQueryClient } from '@tanstack/react-query'
import { useNavigate } from '@tanstack/react-router'
import { ArrowRightLeft, ChevronDown } from 'lucide-react'
import { clsx } from 'clsx'
import { api } from '../../lib/api'
import { groepeerVersies } from '../../lib/offertes'
import OfferteRijActies, { SignatureLabel } from '../offerte/OfferteRijActies'
import { datum, euro } from '../../lib/formaat'
import type { LeadOfferte, Offerte } from '../../lib/types'
import { Badge, Knop, Modaal, Paneel } from '../../ui'

/* Prijsramingen en offertes als twee aparte blokken (Tom 9 dec, TS-05 L28, TS-04 L18), op de
   lead en in het dossier. Een prijsraming is een volwaardig document met eigen nummers (PR-...)
   en versies; ze kan één keer omgezet worden naar een offerte (OFF-...) die alles meeneemt.
   De raming blijft daarna los bewerkbaar. Akkoord bestaat enkel op een offerte. */
type Rij = LeadOfferte

export default function OffertesPaneel({ soort, maakPad, offertes, magMaken, onFout, onGewijzigd }: {
  soort: 'prijsraming' | 'offerte'; maakPad: string; offertes: Rij[]; magMaken: boolean
  onFout: (tekst: string) => void; onGewijzigd?: () => void
}) {
  const qc = useQueryClient()
  const navigeer = useNavigate()
  const raming = soort === 'prijsraming'
  const ververs = () => { qc.invalidateQueries(); onGewijzigd?.() }
  const naar = (id: string, bewerk?: boolean) =>
    navigeer({ to: '/offertes/$offerteId', params: { offerteId: id }, search: bewerk ? { bewerk: true } : {} })
  const maak = useMutation({
    mutationFn: () => api.post<Offerte>(maakPad, { taal: null, soort }),
    onSuccess: o => { ververs(); naar(o.id, true) },
    onError: f => onFout((f as Error).message)
  })
  const [omzetten, zetOmzetten] = useState<Rij | null>(null)
  const zetOm = useMutation({
    mutationFn: (id: string) => api.post<Offerte>(`/offertes/${id}/naar-offerte`),
    onSuccess: o => { zetOmzetten(null); ververs(); naar(o.id, true) },
    onError: f => { zetOmzetten(null); onFout((f as Error).message) }
  })
  // Eén lijn per nummer met de laatste versie; oudere versies klap je uit (TS-05 L13).
  const groepen = groepeerVersies(offertes.filter(o => (o.soort ?? 'offerte') === soort))
  // De offerte die uit een raming ontstond (eender welke versie van dat nummer).
  const omgezetNaar = (ids: string[]) => offertes.filter(o => o.soort === 'offerte' && o.uitRamingId && ids.includes(o.uitRamingId))
    .sort((a, b) => b.versieOfferte - a.versieOfferte)[0]
  const [uitgeklapt, zetUitgeklapt] = useState<string | null>(null)
  const label = raming ? 'Prijsraming' : 'Offerte'
  const lijn = (o: Rij, oud?: boolean) => (
    <button type="button" onClick={() => naar(o.id)}
      className={clsx('flex min-w-0 flex-1 items-center justify-between gap-3 py-2.5 text-left transition hover:bg-inkt/[.03]', oud && 'pl-5')}>
      <span className="text-sm">
        {oud ? <span className="text-inkt-body">Versie {o.versieOfferte}</span>
          : <span className="font-semibold text-inkt">{label} {o.nummer}</span>}
        <span className="text-inkt-muted">{oud ? '' : ` · versie ${o.versieOfferte}`} · {datum(o.aangemaaktOp)}</span>
      </span>
      <span className="flex items-center gap-3">
        <span className={clsx('cijfers text-sm', oud ? 'text-inkt-muted' : 'text-inkt-body')}>{euro(o.totaalInclBtw)}</span>
        {!raming && <SignatureLabel signature={o.signature} />}
        <Badge status={o.status} />
      </span>
    </button>
  )
  return (
    <Paneel titel={raming ? 'Prijsramingen' : 'Offertes'} actie={magMaken && (
      <Knop variant="secundair" onClick={() => maak.mutate()} disabled={maak.isPending}>
        {maak.isPending ? 'Bezig…' : raming ? 'Prijsraming maken ↗' : 'Prijsofferte maken ↗'}
      </Knop>
    )}>
      {groepen.length === 0 ? (
        <p className="text-sm text-inkt-muted">{raming ? 'Nog geen prijsramingen.' : 'Nog geen offertes.'}</p>
      ) : (
        <ul className="divide-y divide-inkt/[.06]">
          {groepen.map(({ laatste, ouder }) => {
            const isOpen = uitgeklapt === laatste.nummer
            const offerte = raming ? omgezetNaar([laatste, ...ouder].map(o => o.id)) : undefined
            return (
              <li key={laatste.nummer}>
                <div className="flex items-center gap-1">
                  {lijn(laatste)}
                  {/* Versions toggle sits before the actions so the icons line up on the right edge (Tom 10 dec, TS-05 L44). */}
                  {ouder.length > 0 ? (
                    <button type="button" onClick={() => zetUitgeklapt(isOpen ? null : laatste.nummer)}
                      aria-expanded={isOpen} title={isOpen ? 'Vorige versies verbergen' : `Vorige versies tonen (${ouder.length})`}
                      aria-label={isOpen ? 'Vorige versies verbergen' : 'Vorige versies tonen'}
                      className="focusring flex h-8 w-8 shrink-0 items-center justify-center rounded-control text-inkt-muted hover:bg-bronze-500/10 hover:text-bronze-600">
                      <ChevronDown size={16} strokeWidth={1.8} className={clsx('transition', isOpen && 'rotate-180')} />
                    </button>
                  ) : <span className="w-8 shrink-0" />}
                  {/* Omzetten als icoon voor het potlood (Tom 10 dec, TS-05 L35); grijs zodra omgezet. */}
                  {raming && magMaken && (
                    <button type="button" aria-disabled={!!offerte || undefined} onClick={() => { if (!offerte) zetOmzetten(laatste) }}
                      title={offerte ? `Reeds omgezet naar prijsofferte ${offerte.nummer}` : 'Omzetten naar offerte'}
                      aria-label={offerte ? `Reeds omgezet naar prijsofferte ${offerte.nummer}` : 'Omzetten naar offerte'}
                      className="focusring flex h-8 w-8 shrink-0 items-center justify-center rounded-control text-inkt-muted hover:bg-bronze-500/10 hover:text-bronze-600 aria-disabled:cursor-not-allowed aria-disabled:text-inkt-faint aria-disabled:opacity-50 aria-disabled:hover:bg-transparent aria-disabled:hover:text-inkt-faint">
                      <ArrowRightLeft size={15} strokeWidth={1.8} />
                    </button>
                  )}
                  <OfferteRijActies offerte={laatste} magBewerken={magMaken} raming={raming} onGewijzigd={onGewijzigd} />
                </div>
                {/* Omzetten kan één keer per raming; daarna enkel nog Bekijk offerte (Tom 9 en 10 dec). */}
                {raming && offerte && (
                  <div className="-mt-1 mb-2 flex justify-end">
                    <button type="button" onClick={() => naar(offerte.id)}
                      className="focusring rounded-control px-2 py-1 text-xs font-semibold text-bronze-600 hover:bg-bronze-500/10">
                      Bekijk offerte {offerte.nummer} ↗</button>
                  </div>
                )}
                {isOpen && (
                  <ul className="mb-2 ml-1 border-l-2 border-bronze-500/30">
                    {ouder.map(o => <li key={o.id} className="flex items-center gap-1 pr-0">{lijn(o, true)}<OfferteRijActies offerte={o} magBewerken={magMaken} raming={raming} onGewijzigd={onGewijzigd} /></li>)}
                  </ul>
                )}
              </li>
            )
          })}
        </ul>
      )}
      <Modaal open={!!omzetten} titel="Omzetten naar offerte" onSluit={() => zetOmzetten(null)}>
        {omzetten && (
          <div className="space-y-4 text-sm">
            <p className="text-inkt-body">
              Van <span className="font-semibold text-inkt">{omzetten.nummer} versie {omzetten.versieOfferte}</span> maak je een offerte met een eigen
              nummer.
              De prijsraming blijft bestaan en blijft los bewerkbaar. Omzetten kan één keer.
            </p>
            <div className="flex justify-end gap-2">
              <Knop type="button" variant="ghost" onClick={() => zetOmzetten(null)}>Annuleren</Knop>
              <Knop variant="primair" disabled={zetOm.isPending} onClick={() => zetOm.mutate(omzetten.id)}>
                {zetOm.isPending ? 'Bezig…' : 'Omzetten'}</Knop>
            </div>
          </div>
        )}
      </Modaal>
    </Paneel>
  )
}
