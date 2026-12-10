import { useState } from 'react'
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { useNavigate } from '@tanstack/react-router'
import { clsx } from 'clsx'
import { api } from './lib/api'
import { weergaveNaam } from './lib/formaat'
import ContactHeader, { contactUit, klantBody, KopChip } from './ContactHeader'
import type { Klant } from './lib/types'
import { Invoer, Knop, Melding, Modaal, Selecteer } from './ui'
import { BtwInvoer, vulAan } from './Opzoeken'

/* Opdrachtgever (aannemer, architect, syndicus) die bestelt voor de eindklant
   (migratie 0064 op het dossier, 0067 op de lead). Gedeeld door dossier en lead:
   de kop met de gegevens, de kiezer (zoeken of nieuw aanmaken) en de keuze wie de
   offerte krijgt. De opdrachtgever bestaat vaak nog niet: aanmaken staat vooraan. */

type NieuweOpdrachtgever = { type: 'particulier' | 'bedrijf'; voornaam: string; naam: string; bedrijfsnaam: string; btwNummer: string; email: string; telefoon: string }

export function OpdrachtgeverKiezer({ open, uitsluitenId, onKies, onSluit }: {
  open: boolean; uitsluitenId?: string | null; onKies: (k: Klant) => Promise<void> | void; onSluit: () => void
}) {
  const [term, zetTerm] = useState('')
  const leegNieuw: NieuweOpdrachtgever = { type: 'bedrijf', voornaam: '', naam: '', bedrijfsnaam: '', btwNummer: '', email: '', telefoon: '' }
  const [nieuw, zetNieuw] = useState<NieuweOpdrachtgever | null>(null)
  const [fout, zetFout] = useState('')
  const { data: klanten } = useQuery({
    queryKey: ['opdrachtgever-zoek', term],
    queryFn: () => api.get<Klant[]>(`/klanten?${new URLSearchParams(term ? { zoek: term } : {})}`),
    enabled: open && !nieuw && term.trim().length > 0
  })
  const sluit = () => { zetNieuw(null); zetTerm(''); zetFout(''); onSluit() }
  const kies = useMutation({
    mutationFn: async (k: Klant) => { await onKies(k) },
    onSuccess: sluit, onError: (f: Error) => zetFout(f.message)
  })
  const maak = useMutation({
    mutationFn: async () => {
      const v = nieuw!
      const k = await api.post<Klant>('/klanten', {
        type: v.type, naam: v.naam || v.bedrijfsnaam, voornaam: v.voornaam || null,
        bedrijfsnaam: v.type === 'bedrijf' ? v.bedrijfsnaam || null : null,
        btwNummer: v.type === 'bedrijf' ? v.btwNummer || null : null,
        straat: null, postcode: null, gemeente: null, email: v.email || null, telefoon: v.telefoon || null,
        communicatietaal: 'nl', communicatievoorkeur: null
      })
      await onKies(k)
    },
    onSuccess: sluit, onError: (f: Error) => zetFout(f.message)
  })
  return (
    <Modaal open={open} titel="Opdrachtgever" onSluit={sluit}>
      {fout && <div className="mb-3"><Melding soort="fout">{fout}</Melding></div>}
      {!nieuw ? (
        <div className="space-y-3">
          <Invoer label="Zoek een bestaande klant" value={term} onChange={e => zetTerm(e.target.value)} autoFocus />
          {term.trim() && (
            <ul className="max-h-72 divide-y divide-inkt/[.06] overflow-y-auto">
              {(klanten ?? []).filter(k => k.id !== uitsluitenId).slice(0, 20).map(k => (
                <li key={k.id}>
                  <button type="button" onClick={() => kies.mutate(k)} disabled={kies.isPending}
                    className="focusring flex w-full items-baseline justify-between gap-3 px-2 py-2 text-left text-sm hover:bg-bronze-500/10">
                    <span className="font-semibold text-inkt">{weergaveNaam(k)}</span>
                    <span className="text-xs text-inkt-muted">{[k.gemeente, k.email].filter(Boolean).join(' · ')}</span>
                  </button>
                </li>
              ))}
              {klanten && klanten.filter(k => k.id !== uitsluitenId).length === 0 && (
                <li className="px-2 py-2 text-sm text-inkt-muted">Geen klant gevonden.</li>
              )}
            </ul>
          )}
          <div className="flex justify-between gap-2 pt-1">
            <Knop variant="primair" onClick={() => zetNieuw({ ...leegNieuw, bedrijfsnaam: term })}>+ Nieuwe opdrachtgever</Knop>
            <Knop variant="ghost" onClick={sluit}>Annuleren</Knop>
          </div>
        </div>
      ) : (
        <form className="space-y-3" onSubmit={e => { e.preventDefault(); maak.mutate() }}>
          <Selecteer label="Soort" value={nieuw.type} onChange={e => zetNieuw({ ...nieuw, type: e.target.value as 'particulier' | 'bedrijf' })}>
            <option value="bedrijf">Firma</option>
            <option value="particulier">Natuurlijk persoon</option>
          </Selecteer>
          {nieuw.type === 'bedrijf' && (
            <div className="grid grid-cols-2 gap-3">
              <Invoer label="Firmanaam" value={nieuw.bedrijfsnaam} onChange={e => zetNieuw({ ...nieuw, bedrijfsnaam: e.target.value })} required autoFocus />
              {/* Een firma heeft altijd een btw-nummer (databankregel klant_bedrijf_btw). */}
              <BtwInvoer required placeholder="BE0123456789" value={nieuw.btwNummer} onChange={e => zetNieuw({ ...nieuw, btwNummer: e.target.value })} onGevonden={(r, o) => zetNieuw(v => v && vulAan(v, r, o))} />
            </div>
          )}
          <div className="grid grid-cols-2 gap-3">
            <Invoer label={nieuw.type === 'bedrijf' ? 'Voornaam contact' : 'Voornaam'} optioneel value={nieuw.voornaam} onChange={e => zetNieuw({ ...nieuw, voornaam: e.target.value })} />
            <Invoer label={nieuw.type === 'bedrijf' ? 'Naam contact' : 'Naam'} optioneel={nieuw.type === 'bedrijf'} required={nieuw.type !== 'bedrijf'}
              value={nieuw.naam} onChange={e => zetNieuw({ ...nieuw, naam: e.target.value })} />
            <Invoer label="Email" optioneel value={nieuw.email} onChange={e => zetNieuw({ ...nieuw, email: e.target.value })} />
            <Invoer label="Telefoon" optioneel value={nieuw.telefoon} onChange={e => zetNieuw({ ...nieuw, telefoon: e.target.value })} />
          </div>
          <div className="flex justify-end gap-2 pt-1">
            <Knop type="button" variant="ghost" onClick={() => zetNieuw(null)}>Terug</Knop>
            <Knop variant="primair" disabled={maak.isPending}>{maak.isPending ? 'Bezig…' : 'Opslaan'}</Knop>
          </div>
        </form>
      )}
    </Modaal>
  )
}

// Kop met de gegevens van de opdrachtgever, of de knop om er een te kiezen.
export function OpdrachtgeverKop({ opdrachtgever, uitsluitenId, onZet, vast }: {
  opdrachtgever: Klant | null; uitsluitenId?: string | null; onZet: (klantId: string | null) => Promise<unknown>
  // Gevalideerd project: geen andere opdrachtgever kiezen of loskoppelen (0071).
  vast?: boolean
}) {
  const qc = useQueryClient()
  const navigeer = useNavigate()
  const [open, zetOpen] = useState(false)
  return (
    <>
      {opdrachtgever ? (
        <ContactHeader gegevens={contactUit(opdrachtgever)} bewerkbaar
          onBewaar={async g => { await api.patch(`/klanten/${opdrachtgever.id}`, klantBody(g, opdrachtgever.communicatietaal)); await qc.invalidateQueries() }}
          links={<>
            <KopChip>Opdrachtgever</KopChip>
            <span>{opdrachtgever.type === 'bedrijf' ? 'Firma' : 'Natuurlijk persoon'}</span>
            <button type="button" onClick={() => navigeer({ to: '/klanten/$klantId', params: { klantId: opdrachtgever.id } })}
              className="text-xs font-semibold text-[#E4D6B6] underline-offset-2 hover:underline">Contactpersonen ↗</button>
            {!vast && <button type="button" onClick={async () => { await onZet(null); await qc.invalidateQueries() }}
              className="text-xs font-semibold text-[#CFC6AD] underline-offset-2 hover:underline">Loskoppelen</button>}
          </>} />
      ) : (
        <button type="button" onClick={() => zetOpen(true)}
          className="focusring mb-6 flex w-full items-center justify-center gap-1 rounded-card border border-dashed border-inkt/25 py-3 text-sm font-semibold text-inkt-muted hover:border-bronze-500 hover:text-bronze-600">
          + Opdrachtgever (aannemer, architect, syndicus …)</button>
      )}
      <OpdrachtgeverKiezer open={open} uitsluitenId={uitsluitenId} onSluit={() => zetOpen(false)}
        onKies={async k => { await onZet(k.id); await qc.invalidateQueries() }} />
    </>
  )
}

/* Opdrachtgever in de groene projectkop (Tom 7 dec): compact, met Gegevens (de volledige
   kop in een venster), Contactpersonen en Loskoppelen; zonder opdrachtgever een knop. */
export function OpdrachtgeverInKop({ opdrachtgever, uitsluitenId, onZet, vast }: {
  opdrachtgever: Klant | null; uitsluitenId?: string | null; onZet: (klantId: string | null) => Promise<unknown>; vast?: boolean
}) {
  const qc = useQueryClient()
  const navigeer = useNavigate()
  const [kiezen, zetKiezen] = useState(false)
  const [gegevens, zetGegevens] = useState(false)
  const link = 'text-xs font-semibold text-white underline-offset-2 hover:underline'
  return (
    <div className="min-w-0">
      <div className="text-[11px] font-semibold uppercase tracking-[0.12em] text-[#F1E6CF]">Opdrachtgever</div>
      {opdrachtgever ? (
        <>
          <div className="truncate text-sm font-semibold text-[#FBF8F1]">
            {weergaveNaam(opdrachtgever) || opdrachtgever.naam}
            <span className="font-normal text-[#F1E6CF]"> · {opdrachtgever.type === 'bedrijf' ? 'firma' : 'natuurlijk persoon'}</span>
          </div>
          <div className="mt-0.5 flex flex-wrap gap-3">
            <button type="button" className={link} onClick={() => zetGegevens(true)}>Gegevens</button>
            <button type="button" className={link} onClick={() => navigeer({ to: '/klanten/$klantId', params: { klantId: opdrachtgever.id } })}>Contactpersonen ↗</button>
            {!vast && <button type="button" className="text-xs font-semibold text-[#F1E6CF] underline-offset-2 hover:underline"
              onClick={async () => { await onZet(null); await qc.invalidateQueries() }}>Loskoppelen</button>}
          </div>
          <Modaal open={gegevens} titel="Opdrachtgever" extraBreed onSluit={() => zetGegevens(false)}>
            <ContactHeader gegevens={contactUit(opdrachtgever)} bewerkbaar
              onBewaar={async g => { await api.patch(`/klanten/${opdrachtgever.id}`, klantBody(g, opdrachtgever.communicatietaal)); await qc.invalidateQueries() }}
              links={<><KopChip>Opdrachtgever</KopChip><span>{opdrachtgever.type === 'bedrijf' ? 'Firma' : 'Natuurlijk persoon'}</span></>} />
          </Modaal>
        </>
      ) : vast ? (
        <div className="text-sm text-[#F1E6CF]">Geen</div>
      ) : (
        <button type="button" onClick={() => zetKiezen(true)}
          className="mt-0.5 rounded-control border border-dashed border-white/50 px-3 py-1 text-xs font-semibold text-white hover:border-white">
          + Opdrachtgever</button>
      )}
      <OpdrachtgeverKiezer open={kiezen} uitsluitenId={uitsluitenId} onSluit={() => zetKiezen(false)}
        onKies={async k => { await onZet(k.id); await qc.invalidateQueries() }} />
    </div>
  )
}

// Wie krijgt de offerte: de eindklant of de opdrachtgever.
export function OntvangerKeuze({ label, waarde, bezig, onZet }: {
  label: string; waarde: 'eindklant' | 'opdrachtgever'; bezig?: boolean; onZet: (v: 'eindklant' | 'opdrachtgever') => void
}) {
  return (
    <span className="flex items-center gap-2 text-xs text-inkt-muted">
      {label}
      <span className="inline-flex overflow-hidden rounded-control border border-inkt/15">
        {(['eindklant', 'opdrachtgever'] as const).map(v => (
          <button key={v} type="button" onClick={() => onZet(v)} disabled={bezig}
            className={clsx('px-2.5 py-1 font-semibold', waarde === v ? 'bg-bronze-500 text-stone2-50' : 'bg-vlak-surface text-inkt-muted hover:text-inkt')}>
            {v === 'eindklant' ? 'Eindklant' : 'Opdrachtgever'}</button>
        ))}
      </span>
    </span>
  )
}
