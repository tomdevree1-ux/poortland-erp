import { useState } from 'react'
import { useMutation, useQueryClient } from '@tanstack/react-query'
import { useNavigate } from '@tanstack/react-router'
import { Check, CopyPlus, FileText, Pencil, Send, Trash2, X } from 'lucide-react'
import { api } from '../../lib/api'
import type { Offerte } from '../../lib/types'
import { Knop, Melding, Modaal, TekstVak } from '../../ui'
import VerzendWizard from '../VerzendWizard'

/* Acties op een offerte als icoontjes in een tabelrij (Tom 7 dec): bewerken, pdf bekijken,
   verzenden, akkoord of geweigerd, nieuwe versie en verwijderen (enkel zolang ze nieuw is,
   met een bevestiging). Dezelfde regels als op de
   offertepagina: bewerken en verzenden zolang ze nieuw is, akkoord en weigeren na
   verzending, een nieuwe versie van een verzonden, geweigerde of verlopen offerte. */

type Rij = { id: string; nummer: string; versieOfferte: number; status: string }

const knopCls = 'focusring flex h-8 w-8 items-center justify-center rounded-control text-inkt-muted hover:bg-bronze-500/10 hover:text-bronze-600 disabled:opacity-40'

export default function OfferteRijActies({ offerte, magBewerken = true, onGewijzigd }:
  { offerte: Rij; magBewerken?: boolean; onGewijzigd?: () => void }) {
  const qc = useQueryClient()
  const navigeer = useNavigate()
  const [verzendOpen, zetVerzendOpen] = useState(false)
  const [weigerOpen, zetWeigerOpen] = useState(false)
  const [reden, zetReden] = useState('')
  const [fout, zetFout] = useState<string>()
  const [verwijderOpen, zetVerwijderOpen] = useState(false)
  const klaar = () => { zetFout(undefined); qc.invalidateQueries(); onGewijzigd?.() }
  const naarEditor = (id: string, bewerk?: boolean) =>
    navigeer({ to: '/offertes/$offerteId', params: { offerteId: id }, search: bewerk ? { bewerk: true } : {} })

  const akkoord = useMutation({
    mutationFn: () => api.post(`/offertes/${offerte.id}/akkoord`),
    onSuccess: klaar, onError: f => zetFout((f as Error).message)
  })
  const weigeren = useMutation({
    mutationFn: () => api.post(`/offertes/${offerte.id}/weigeren`, { reden }),
    onSuccess: () => { zetWeigerOpen(false); zetReden(''); klaar() }, onError: f => zetFout((f as Error).message)
  })
  const verwijder = useMutation({
    mutationFn: () => api.del(`/offertes/${offerte.id}`),
    onSuccess: () => { zetVerwijderOpen(false); klaar() }, onError: f => { zetVerwijderOpen(false); zetFout((f as Error).message) }
  })
  const nieuweVersie = useMutation({
    mutationFn: () => api.post<Offerte>(`/offertes/${offerte.id}/nieuwe-versie`),
    onSuccess: o => { klaar(); naarEditor(o.id, true) }, onError: f => zetFout((f as Error).message)
  })

  const s = offerte.status
  return (
    // Klikken op een icoon opent de rij niet.
    <span className="flex items-center justify-end gap-0.5" onClick={e => e.stopPropagation()}>
      {magBewerken && s === 'nieuw' &&
        <button type="button" className={knopCls} title="Offerte bewerken" aria-label="Offerte bewerken"
          onClick={() => naarEditor(offerte.id, true)}><Pencil size={15} strokeWidth={1.8} /></button>}
      <button type="button" className={knopCls} title="PDF bekijken" aria-label="PDF bekijken"
        onClick={() => api.bekijk(`/offertes/${offerte.id}/pdf`).catch(f => zetFout((f as Error).message))}>
        <FileText size={15} strokeWidth={1.8} /></button>
      {magBewerken && (s === 'nieuw' || s === 'verlopen') &&
        <button type="button" className={knopCls} title="Verzenden" aria-label="Verzenden"
          onClick={() => zetVerzendOpen(true)}><Send size={15} strokeWidth={1.8} /></button>}
      {magBewerken && s === 'verzonden' && <>
        <button type="button" className={knopCls} title="Akkoord van de klant" aria-label="Akkoord van de klant"
          disabled={akkoord.isPending} onClick={() => akkoord.mutate()}><Check size={16} strokeWidth={2} /></button>
        <button type="button" className={knopCls} title="Geweigerd door de klant" aria-label="Geweigerd door de klant"
          onClick={() => zetWeigerOpen(true)}><X size={16} strokeWidth={2} /></button>
      </>}
      {magBewerken && (s === 'verzonden' || s === 'geweigerd' || s === 'verlopen') &&
        <button type="button" className={knopCls} title="Nieuwe versie" aria-label="Nieuwe versie"
          disabled={nieuweVersie.isPending} onClick={() => nieuweVersie.mutate()}><CopyPlus size={15} strokeWidth={1.8} /></button>}
      {magBewerken && s === 'nieuw' &&
        <button type="button" className={knopCls.replace('hover:text-bronze-600', 'hover:text-corten-600')} title="Offerte verwijderen" aria-label="Offerte verwijderen"
          onClick={() => zetVerwijderOpen(true)}><Trash2 size={15} strokeWidth={1.8} /></button>}

      <VerzendWizard offerteId={offerte.id} open={verzendOpen} onSluit={() => { zetVerzendOpen(false); onGewijzigd?.() }} />
      <Modaal open={weigerOpen} titel={`${offerte.nummer} v${offerte.versieOfferte} geweigerd`} onSluit={() => zetWeigerOpen(false)}>
        <form className="space-y-4" onSubmit={e => { e.preventDefault(); weigeren.mutate() }}>
          <TekstVak label="Reden van de klant" value={reden} onChange={e => zetReden(e.target.value)} required />
          <div className="flex justify-end gap-2">
            <Knop type="button" variant="ghost" onClick={() => zetWeigerOpen(false)}>Annuleren</Knop>
            <Knop variant="primair" disabled={weigeren.isPending}>Bevestigen</Knop>
          </div>
        </form>
      </Modaal>
      <Modaal open={verwijderOpen} titel="Offerte verwijderen" onSluit={() => zetVerwijderOpen(false)}>
        <p className="text-sm text-inkt-body">
          Ben je zeker dat je <span className="font-semibold text-inkt">{offerte.nummer} versie {offerte.versieOfferte}</span> wil verwijderen?
          Ze is nog niet verzonden en verdwijnt uit de lijst.
        </p>
        <div className="mt-5 flex justify-end gap-2">
          <Knop type="button" variant="ghost" onClick={() => zetVerwijderOpen(false)}>Annuleren</Knop>
          <Knop variant="destructief" disabled={verwijder.isPending} onClick={() => verwijder.mutate()}>
            {verwijder.isPending ? 'Bezig…' : 'Verwijderen'}</Knop>
        </div>
      </Modaal>
      {fout && (
        <Modaal open titel="Er ging iets mis" onSluit={() => zetFout(undefined)}>
          <Melding soort="fout">{fout}</Melding>
        </Modaal>
      )}
    </span>
  )
}
