import { useState } from 'react'
import { useMutation, useQueryClient } from '@tanstack/react-query'
import { useNavigate } from '@tanstack/react-router'
import { Check, CopyPlus, FileCheck, FileSignature, FileText, Pencil, Send, Trash2, X } from 'lucide-react'
import { api } from '../../lib/api'
import type { Offerte, Signature } from '../../lib/types'
import { buzz, Invoer, Knop, Melding, Modaal, Selecteer, TekstVak } from '../../ui'
import VerzendWizard from '../VerzendWizard'

/* Acties op een offerte als icoontjes in een tabelrij (Tom 7 dec): bewerken, pdf bekijken,
   verzenden, akkoord of geweigerd, nieuwe versie en verwijderen (enkel zolang ze nieuw is,
   met een bevestiging). Dezelfde regels als op de
   offertepagina: bewerken en verzenden zolang ze nieuw is, akkoord en weigeren na
   verzending, een nieuwe versie van een verzonden, geweigerde of verlopen offerte. */

type Rij = { id: string; nummer: string; versieOfferte: number; status: string; signature?: Signature | null }

const knopCls = 'focusring flex h-8 w-8 items-center justify-center rounded-control text-inkt-muted hover:bg-bronze-500/10 hover:text-bronze-600 disabled:opacity-40'

export default function OfferteRijActies({ offerte, magBewerken = true, onGewijzigd, raming }:
  { offerte: Rij; magBewerken?: boolean; onGewijzigd?: () => void; raming?: boolean }) {
  // Een prijsraming kent geen akkoord van de klant (Tom 9 dec, TS-05 L28).
  const doc = raming ? 'Prijsraming' : 'Offerte'
  const qc = useQueryClient()
  const navigeer = useNavigate()
  const [verzendOpen, zetVerzendOpen] = useState(false)
  const [weigerOpen, zetWeigerOpen] = useState(false)
  const [reden, zetReden] = useState('')
  const [fout, zetFout] = useState<string>()
  const [verwijderOpen, zetVerwijderOpen] = useState(false)
  const [manueelOpen, zetManueelOpen] = useState(false)
  // Approval without a file (manual approval with no proof): show the details instead (TS-05 L45).
  const [akkoordInfo, zetAkkoordInfo] = useState<AkkoordGegevens | null>(null)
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
        <button type="button" className={knopCls} title={`${doc} bewerken`} aria-label={`${doc} bewerken`}
          onClick={() => naarEditor(offerte.id, true)}><Pencil size={15} strokeWidth={1.8} /></button>}
      <button type="button" className={knopCls} title="PDF bekijken" aria-label="PDF bekijken"
        onClick={() => api.bekijk(`/offertes/${offerte.id}/pdf`).catch(f => zetFout((f as Error).message))}>
        <FileText size={15} strokeWidth={1.8} /></button>
      {magBewerken && (s === 'nieuw' || s === 'verlopen') &&
        <button type="button" className={knopCls} title="Verzenden" aria-label="Verzenden"
          onClick={() => zetVerzendOpen(true)}><Send size={15} strokeWidth={1.8} /></button>}
      {/* Akkoord van de klant (Tom 8 dec): één venster voor e-mail, telefoon, papier ... met optioneel bewijs.
          Ook bij een offerte die buiten het platform verstuurd werd (nog Nieuw) of verlopen is. */}
      {magBewerken && !raming && (s === 'nieuw' || s === 'verzonden' || s === 'verlopen') &&
        <button type="button" className={knopCls} title="Akkoord van de klant" aria-label="Akkoord van de klant"
          onClick={() => zetManueelOpen(true)}><Check size={16} strokeWidth={2} /></button>}
      {magBewerken && s === 'verzonden' && <>
        <button type="button" className={knopCls} title="Geweigerd door de klant" aria-label="Geweigerd door de klant"
          onClick={() => zetWeigerOpen(true)}><X size={16} strokeWidth={2} /></button>
      </>}
      {magBewerken && (s === 'verzonden' || s === 'geweigerd' || s === 'verlopen') &&
        // Wijzigen opent de offerte; Opslaan maakt dan de nieuwe versie (Tom 8 dec).
        <button type="button" className={knopCls} title="Wijzigen in een nieuwe versie" aria-label="Wijzigen in een nieuwe versie"
          onClick={() => naarEditor(offerte.id, true)}><Pencil size={15} strokeWidth={1.8} /></button>}
      {offerte.signature &&
        <button type="button" className={knopCls} title="Getekend document openen" aria-label="Getekend document openen"
          onClick={() => openGetekend(offerte.id, zetAkkoordInfo)}><FileCheck size={15} strokeWidth={1.8} /></button>}
      {magBewerken && s === 'nieuw' &&
        <button type="button" className={knopCls.replace('hover:text-bronze-600', 'hover:text-corten-600')} title={`${doc} verwijderen`} aria-label={`${doc} verwijderen`}
          onClick={() => zetVerwijderOpen(true)}><Trash2 size={15} strokeWidth={1.8} /></button>}

      <Modaal open={!!akkoordInfo} titel={`Akkoord ${offerte.nummer} v${offerte.versieOfferte}`} onSluit={() => zetAkkoordInfo(null)}>
        {akkoordInfo && (
          <div className="space-y-3 text-sm text-inkt-body">
            <p>
              {akkoordInfo.provider === 'manual' ? `Akkoord van de klant${akkoordInfo.manualChannel ? ` via ${kanaalTekst(akkoordInfo.manualChannel)}` : ''}` : 'Online getekend'}
              {akkoordInfo.signedAt && <> op {new Date(akkoordInfo.signedAt).toLocaleDateString('nl-BE', { day: '2-digit', month: 'short', year: 'numeric' })}</>}
              {akkoordInfo.signerName && <> door {akkoordInfo.signerName}</>}.
            </p>
            {akkoordInfo.manualNote && <p className="whitespace-pre-wrap rounded-control bg-vlak-sunken px-3 py-2">{akkoordInfo.manualNote}</p>}
            <p className="text-inkt-muted">Er werd geen bewijs opgeladen bij dit akkoord.</p>
            <div className="flex justify-end"><Knop type="button" variant="ghost" onClick={() => zetAkkoordInfo(null)}>Sluiten</Knop></div>
          </div>
        )}
      </Modaal>
      {manueelOpen && <ManueelVenster offerte={offerte} onSluit={() => zetManueelOpen(false)} onKlaar={() => { zetManueelOpen(false); klaar() }} />}
      <VerzendWizard offerteId={offerte.id} raming={raming} open={verzendOpen} onSluit={() => { zetVerzendOpen(false); onGewijzigd?.() }} />
      <Modaal open={weigerOpen} titel={`${offerte.nummer} v${offerte.versieOfferte} geweigerd`} onSluit={() => zetWeigerOpen(false)}>
        <form className="space-y-4" onSubmit={e => { e.preventDefault(); weigeren.mutate() }}>
          <TekstVak label="Reden van de klant" value={reden} onChange={e => zetReden(e.target.value)} required />
          <div className="flex justify-end gap-2">
            <Knop type="button" variant="ghost" onClick={() => zetWeigerOpen(false)}>Annuleren</Knop>
            <Knop variant="primair" disabled={weigeren.isPending}>Bevestigen</Knop>
          </div>
        </form>
      </Modaal>
      <Modaal open={verwijderOpen} titel={`${doc} verwijderen`} onSluit={() => zetVerwijderOpen(false)}>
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

const KANALEN: [string, string][] = [
  ['email', 'Per e-mail'], ['phone', 'Telefonisch'], ['post', 'Per post'], ['office', 'Afgegeven op kantoor'],
  ['site_visit', 'Bij het plaatsbezoek'], ['whatsapp', 'Via WhatsApp'], ['other', 'Anders']
]
export const kanaalTekst = (c?: string | null) => ({
  post: 'post', email: 'e-mail', phone: 'telefoon', office: 'kantoor', site_visit: 'plaatsbezoek', whatsapp: 'WhatsApp', other: 'anders'
} as Record<string, string>)[c ?? ''] ?? ''

/* Label next to the status: online or manual, and how a manual one came in. A click opens
   the signed file through a temporary link. */
export function SignatureLabel({ signature, quoteId }: { signature?: Signature | null; quoteId?: string }) {
  if (!signature) return null
  const tekst = signature.provider === 'manual'
    ? `Akkoord${signature.channel ? ` · ${kanaalTekst(signature.channel)}` : ''}`
    : 'Getekend · e-sign'
  const cls = 'inline-flex items-center gap-1 rounded-chip bg-olive-500/[.16] px-2 py-0.5 text-[11px] font-semibold text-olive-600'
  if (!quoteId) return <span className={cls} title={signature.signedAt ? new Date(signature.signedAt).toLocaleDateString('nl-BE') : undefined}><FileSignature size={12} />{tekst}</span>
  return (
    <button type="button" className={cls + ' hover:bg-olive-500/25'} title="Getekend document openen"
      onClick={e => { e.stopPropagation(); openGetekend(quoteId) }}><FileSignature size={12} />{tekst}</button>
  )
}

export type AkkoordGegevens = {
  url?: string | null; provider?: string | null; manualChannel?: string | null; manualNote?: string | null
  signedAt?: string | null; signerName?: string | null
}

// Opens the signed file or proof. A manual approval without proof has no file: then the
// details go to toonInfo instead of a tab that closed again without a word (Tom 10 dec, TS-05 L45).
export async function openGetekend(quoteId: string, toonInfo?: (g: AkkoordGegevens) => void) {
  const venster = window.open('', '_blank')
  try {
    const s = await api.get<AkkoordGegevens | null>(`/offertes/${quoteId}/signature`)
    if (s?.url && venster) { venster.location.href = s.url; return }
    venster?.close()
    if (s && toonInfo) toonInfo(s)
  } catch { venster?.close() }
}

export function ManueelVenster({ offerte, onSluit, onKlaar }: { offerte: Rij; onSluit: () => void; onKlaar: () => void }) {
  const vandaag = new Date().toISOString().slice(0, 10)
  const [bestand, zetBestand] = useState<File | null>(null)
  const [kanaal, zetKanaal] = useState('')
  const [kanaalFout, zetKanaalFout] = useState(false)
  const [datum, zetDatum] = useState(vandaag)
  const [naam, zetNaam] = useState('')
  const [opmerking, zetOpmerking] = useState('')
  const [fout, zetFout] = useState<string>()
  const opladen = useMutation({
    mutationFn: () => {
      const form = new FormData()
      if (bestand) form.append('file', bestand)
      form.append('channel', kanaal)
      form.append('signedOn', datum)
      if (naam.trim()) form.append('signerName', naam.trim())
      if (opmerking.trim()) form.append('note', opmerking.trim())
      return api.formulier(`/offertes/${offerte.id}/manual-signature`, form)
    },
    onSuccess: onKlaar,
    onError: f => zetFout((f as Error).message)
  })
  return (
    <Modaal open titel={`Akkoord van de klant · ${offerte.nummer} v${offerte.versieOfferte}`} onSluit={onSluit}>
      <form className="space-y-4" onSubmit={e => {
        e.preventDefault()
        // Melding onder het veld met buzzer, zoals overal (Tom 8 dec).
        if (!kanaal) { zetKanaalFout(true); setTimeout(() => buzz(document.getElementById('akkoord-via')), 0); return }
        zetFout(undefined); opladen.mutate()
      }}>
        {/* Geen uitlegtekst meer bovenaan (Tom 10 dec, TS-05 L36). */}
        <div>
          <span className="mb-1 block text-sm font-medium text-inkt-body">Bewijs (pdf, foto of e-mail als .eml, max. 20 MB) <span className="font-normal text-inkt-faint">· optioneel</span></span>
          <input type="file" accept="application/pdf,image/jpeg,image/png,image/heic,message/rfc822,.eml"
            onChange={e => zetBestand(e.target.files?.[0] ?? null)}
            className="block w-full text-sm text-inkt-body file:mr-3 file:rounded-control file:border-0 file:bg-bronze-500/15 file:px-3 file:py-2 file:text-sm file:font-semibold file:text-bronze-600" />
        </div>
        <div className="grid grid-cols-2 gap-3">
          <div id="akkoord-via">
            <Selecteer label="Akkoord via" value={kanaal} onChange={e => { zetKanaal(e.target.value); zetKanaalFout(false) }}>
              <option value="">Kies</option>
              {KANALEN.map(([w, t]) => <option key={w} value={w}>{t}</option>)}
            </Selecteer>
            {kanaalFout && <p className="mt-1 flex items-center gap-1 text-xs font-semibold text-corten-600"><span aria-hidden="true">●</span>Kies hoe het akkoord binnenkwam.</p>}
          </div>
          <Invoer label="Datum van het akkoord" type="date" max={vandaag} value={datum} onChange={e => zetDatum(e.target.value)} required />
        </div>
        <Invoer label="Naam van wie akkoord gaf" optioneel value={naam} onChange={e => zetNaam(e.target.value)} />
        <TekstVak label="Opmerking" optioneel rows={2} value={opmerking} onChange={e => zetOpmerking(e.target.value)} />
        {fout && <Melding soort="fout">{fout}</Melding>}
        <div className="flex justify-end gap-2">
          <Knop type="button" variant="ghost" onClick={onSluit}>Annuleren</Knop>
          <Knop variant="primair" disabled={opladen.isPending}>{opladen.isPending ? 'Bezig…' : 'Akkoord registreren'}</Knop>
        </div>
      </form>
    </Modaal>
  )
}
