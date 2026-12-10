import { useEffect, useState } from 'react'
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { Paperclip, X } from 'lucide-react'
import { api } from '../lib/api'
import { Invoer, Knop, Melding, Modaal, TekstVak } from '../ui'

/* Verzendwizard voor een offerte (TS-05 L10): werkt als een kleine mailclient.
   Aan is ingevuld met de ontvanger van de offerte; je kan een adres bijtypen (wordt
   niet bewaard) of iemand kiezen uit klant, opdrachtgever en contactpersonen.
   Die keuzelijst staat er enkel als er echt iemand te kiezen valt. */

type Kandidaat = { naam: string; email: string; rol: string }
type Voorstel = {
  aan: string | null; kandidaten: Kandidaat[]; onderwerp: string; tekst: string
  handtekeningHtml: string; bijlage: string
}

const geldig = (e: string) => /^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(e)

/* Also used for other mails that leave from the portal, such as "Vraag foto's aan"
   (Tom 10 dec, TS-04 L33): pass voorstelPad, verzendPad, titel and an optional hint. */
export default function VerzendWizard({ offerteId, open, onSluit, raming, voorstelPad, verzendPad, titel, hint, onVerzonden }:
  { offerteId?: string; open: boolean; onSluit: () => void; raming?: boolean
    voorstelPad?: string; verzendPad?: string; titel?: string; hint?: string; onVerzonden?: () => void }) {
  const qc = useQueryClient()
  const vPad = voorstelPad ?? `/offertes/${offerteId}/verzendvoorstel`
  const zPad = verzendPad ?? `/offertes/${offerteId}/verzenden`
  const { data: voorstel } = useQuery({
    queryKey: ['verzendvoorstel', vPad],
    queryFn: () => api.get<Voorstel>(vPad),
    enabled: open, staleTime: 0
  })
  const [aan, zetAan] = useState<string[]>([])
  const [typ, zetTyp] = useState('')
  const [onderwerp, zetOnderwerp] = useState('')
  const [tekst, zetTekst] = useState('')
  const [fout, zetFout] = useState<string>()

  // Bij elke opening opnieuw vanuit het voorstel beginnen.
  useEffect(() => {
    if (!open || !voorstel) return
    zetAan(voorstel.aan ? [voorstel.aan] : []); zetTyp('')
    zetOnderwerp(voorstel.onderwerp); zetTekst(voorstel.tekst); zetFout(undefined)
  }, [open, voorstel])

  const voegToe = (e: string) => {
    const adres = e.trim().replace(/[,;]$/, '')
    if (!adres) return true
    if (!geldig(adres)) { zetFout(`${adres} is geen geldig e-mailadres.`); return false }
    zetFout(undefined)
    zetAan(lijst => lijst.some(x => x.toLowerCase() === adres.toLowerCase()) ? lijst : [...lijst, adres])
    return true
  }
  const keuzes = (voorstel?.kandidaten ?? []).filter(k => !aan.some(a => a.toLowerCase() === k.email.toLowerCase()))

  const versturen = useMutation({
    mutationFn: () => api.post(zPad, { aan, cc: [], onderwerp, tekst }),
    onSuccess: () => { qc.invalidateQueries(); onVerzonden?.(); onSluit() },
    onError: f => zetFout((f as Error).message)
  })

  return (
    <Modaal open={open} titel={titel ?? (raming ? 'Prijsraming verzenden' : 'Offerte verzenden')} onSluit={onSluit} breed>
      {!voorstel ? <p className="text-sm text-inkt-muted">Laden…</p> : (
        <form className="space-y-4" onSubmit={e => {
          e.preventDefault()
          if (typ && !voegToe(typ)) return
          const lijst = typ.trim() ? [...aan, typ.trim()] : aan
          if (lijst.length === 0) { zetFout('Vul minstens één ontvanger in.'); return }
          zetTyp('')
          versturen.mutate()
        }}>
          <div>
            <div className="mb-1 text-sm font-medium text-inkt-body">Aan</div>
            <div className="focusring flex min-h-10 flex-wrap items-center gap-1.5 rounded-control border border-inkt/15 bg-white px-2 py-1.5">
              {aan.map(a => (
                <span key={a} className="flex items-center gap-1 rounded-full bg-bronze-500/10 py-0.5 pl-2.5 pr-1 text-sm text-inkt">
                  {a}
                  <button type="button" aria-label={`${a} verwijderen`} onClick={() => zetAan(l => l.filter(x => x !== a))}
                    className="rounded-full p-0.5 text-inkt-muted hover:bg-bronze-500/20 hover:text-inkt"><X size={13} /></button>
                </span>
              ))}
              <input value={typ} onChange={e => zetTyp(e.target.value)} type="email" aria-label="E-mailadres toevoegen"
                placeholder={aan.length ? 'Nog een adres toevoegen' : 'E-mailadres'}
                className="min-w-[12rem] flex-1 bg-transparent px-1 py-1 text-sm outline-none"
                onKeyDown={e => {
                  if (e.key === 'Enter' || e.key === ',' || e.key === ';') {
                    if (!typ.trim()) return
                    e.preventDefault(); if (voegToe(typ)) zetTyp('')
                  } else if (e.key === 'Backspace' && !typ && aan.length) zetAan(l => l.slice(0, -1))
                }}
                onBlur={() => { if (typ.trim() && voegToe(typ)) zetTyp('') }} />
            </div>
            <p className="mt-1 text-xs text-inkt-muted">Een adres dat je hier bijtypt, wordt niet bewaard bij de klant.</p>
            {keuzes.length > 0 && (
              <select className="focusring mt-2 h-9 w-full rounded-control border border-inkt/15 bg-white px-2 text-sm"
                value="" aria-label="Kies uit contacten"
                onChange={e => { if (e.target.value) voegToe(e.target.value) }}>
                <option value="">Kies uit klant, opdrachtgever en contactpersonen…</option>
                {keuzes.map(k => <option key={k.email} value={k.email}>{k.naam ? `${k.naam} · ` : ''}{k.rol} · {k.email}</option>)}
              </select>
            )}
          </div>
          <Invoer label="Onderwerp" className="[&_input]:bg-white" value={onderwerp} onChange={e => zetOnderwerp(e.target.value)} required />
          <TekstVak label="Bericht" className="[&_textarea]:bg-white" rows={9} value={tekst} onChange={e => zetTekst(e.target.value)} required />
          {hint && <p className="-mt-2 text-xs text-inkt-muted">{hint}</p>}
          <div className="rounded-control border border-inkt/10 bg-[#F3EEE4] px-4 py-4">
            <div className="mb-3 text-xs text-inkt-muted">Handtekening</div>
            <div dangerouslySetInnerHTML={{ __html: voorstel.handtekeningHtml }} />
          </div>
          {voorstel.bijlage && (
            <div className="flex items-center gap-2 text-sm text-inkt-body">
              <Paperclip size={15} className="text-bronze-600" /> {voorstel.bijlage}
            </div>
          )}
          {fout && <Melding soort="fout">{fout}</Melding>}
          <div className="flex justify-end gap-2">
            <Knop type="button" variant="ghost" onClick={onSluit}>Annuleren</Knop>
            <Knop variant="primair" disabled={versturen.isPending}>{versturen.isPending ? 'Bezig…' : 'Versturen'}</Knop>
          </div>
        </form>
      )}
    </Modaal>
  )
}
