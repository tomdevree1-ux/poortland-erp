import { useEffect, useState, type ReactNode } from 'react'
import { useQuery, useQueryClient } from '@tanstack/react-query'
import { clsx } from 'clsx'
import { Knop, useEscAnnuleer } from './ui'
import { api } from './lib/api'
import type { Klant } from './lib/types'

/* De donkere kop met de contactgegevens, dezelfde op de lead, het dossier en de
   klantfiche (Tom 2026-12-06). Eén bron: de pagina geeft de gegevens van de bron
   door (de klant zodra die bestaat, anders de lead) en bewaart daarheen; de
   backend houdt klant en gekoppelde leads gelijk. Volgorde van links naar rechts:
   voornaam, naam, telefoon, email, straat, postcode, gemeente. */
export interface ContactGegevens {
  bedrijf: boolean
  voornaam: string; naam: string; telefoon: string; email: string
  straat: string; postcode: string; gemeente: string
  bedrijfsnaam: string; btwNummer: string
  // Enkel bij een klant (migratie 0064): algemeen mobiel, facturatie-e-mail, btw-plichtig.
  uitgebreid: boolean; mobiel: string; facturatieEmail: string; btwPlichtig: boolean
}

export function contactUit(b: {
  klantType?: string; type?: string; voornaam?: string | null; naam?: string | null; telefoon?: string | null
  email?: string | null; straat?: string | null; postcode?: string | null; gemeente?: string | null
  bedrijfsnaam?: string | null; btwNummer?: string | null
  mobiel?: string | null; facturatieEmail?: string | null; btwPlichtig?: boolean
}): ContactGegevens {
  return {
    bedrijf: (b.klantType ?? b.type) === 'bedrijf',
    voornaam: b.voornaam ?? '', naam: b.naam ?? '', telefoon: b.telefoon ?? '', email: b.email ?? '',
    straat: b.straat ?? '', postcode: b.postcode ?? '', gemeente: b.gemeente ?? '',
    bedrijfsnaam: b.bedrijfsnaam ?? '', btwNummer: b.btwNummer ?? '',
    uitgebreid: 'btwPlichtig' in b, mobiel: b.mobiel ?? '', facturatieEmail: b.facturatieEmail ?? '',
    btwPlichtig: !!b.btwPlichtig
  }
}

// De klant bewaren vanuit de kop (PATCH /klanten/{id} is een volledige vervanging).
export function klantBody(g: ContactGegevens, communicatietaal: string) {
  return {
    type: g.bedrijf ? 'bedrijf' : 'particulier', naam: g.naam, voornaam: g.voornaam || null,
    bedrijfsnaam: g.bedrijf ? (g.bedrijfsnaam || null) : null, btwNummer: g.btwNummer || null,
    straat: g.straat || null, postcode: g.postcode || null, gemeente: g.gemeente || null,
    email: g.email || null, telefoon: g.telefoon || null,
    communicatietaal, communicatievoorkeur: null,
    ...(g.uitgebreid ? { mobiel: g.mobiel, facturatieEmail: g.facturatieEmail, btwPlichtig: g.btwPlichtig } : {})
  }
}

// Bewaren naar de bron: de klant zodra die bestaat, anders de lead (SSOT).
export async function bewaarNaarBron(bron: { klant?: Klant; leadId?: string }, g: ContactGegevens) {
  if (bron.klant) return api.patch(`/klanten/${bron.klant.id}`, klantBody(g, bron.klant.communicatietaal))
  if (bron.leadId) return api.patch(`/leads/${bron.leadId}`, {
    voornaam: g.voornaam, naam: g.naam, telefoon: g.telefoon, email: g.email,
    straat: g.straat, postcode: g.postcode, gemeente: g.gemeente,
    bedrijfsnaam: g.bedrijf ? g.bedrijfsnaam : '', btwNummer: g.bedrijf ? g.btwNummer : ''
  })
  throw new Error('Geen klant of lead om te bewaren.')
}

// Statuschip die leesbaar blijft op de donkere kop.
export function KopChip({ children }: { children: ReactNode }) {
  return <span className="inline-flex items-center rounded-chip bg-[#D6C194]/20 px-2.5 py-0.5 text-xs font-semibold text-[#E4D6B6]">{children}</span>
}

export default function ContactHeader({ gegevens, links, bewerkbaar, onBewaar }: {
  gegevens: ContactGegevens; links?: ReactNode; bewerkbaar: boolean
  onBewaar: (g: ContactGegevens) => Promise<unknown>
}) {
  const [open, zetOpen] = useState(false)
  const [vorm, zetVorm] = useState(gegevens)
  const [bewaard, zetBewaard] = useState(false)
  const [bezig, zetBezig] = useState(false)
  const sleutel = JSON.stringify(gegevens)
  // Enkel herladen als je niet aan het bewerken bent, zodat een herladen bij
  // terugkeren naar het venster je wijzigingen niet wist.
  useEffect(() => { if (!open) zetVorm(gegevens) }, [sleutel])
  const annuleer = () => { zetVorm(gegevens); zetOpen(false) }
  useEscAnnuleer(open, annuleer) // Esc = Annuleren (Tom 7 dec)
  const bewaar = () => {
    zetBezig(true)
    onBewaar(vorm).then(() => {
      zetOpen(false); zetBewaard(true); window.setTimeout(() => zetBewaard(false), 2500)
    }).catch(() => {}).finally(() => zetBezig(false))
  }
  const invoerCls = clsx('w-full rounded-lg px-2.5 py-2 text-sm font-medium outline-none transition',
    open ? 'border border-bronze-300 bg-white text-inkt focus:border-bronze-500'
      : 'border border-transparent bg-white/[.07] text-[#F2ECDC]')
  const veld = (label: string, sleutelNaam: 'voornaam' | 'naam' | 'telefoon' | 'email' | 'straat' | 'postcode' | 'gemeente' | 'bedrijfsnaam' | 'btwNummer' | 'mobiel' | 'facturatieEmail') => (
    <div key={sleutelNaam}>
      <div className="mb-1 text-[10px] font-bold uppercase tracking-[0.12em] text-[#A99E7E]">{label}</div>
      <input value={vorm[sleutelNaam]} readOnly={!open}
        onChange={e => zetVorm({ ...vorm, [sleutelNaam]: e.target.value })} className={invoerCls} />
    </div>
  )
  return (
    <section className="mb-6 rounded-card border border-[#222A21] bg-[#2A3329] p-5 shadow-sm">
      <div className="mb-4 flex items-start justify-between gap-3">
        <div className="flex flex-wrap items-center gap-3 text-sm text-[#CFC6AD]">{links}</div>
        {bewerkbaar && (open ? (
          <div className="flex items-center gap-2">
            <button type="button" onClick={annuleer}
              className="rounded-control border border-white/15 px-3 py-1.5 text-sm font-semibold text-[#CFC6AD] hover:bg-white/10">Annuleren</button>
            <Knop variant="primair" onClick={bewaar} disabled={bezig}>{bezig ? 'Bezig…' : 'Opslaan'}</Knop>
          </div>
        ) : (
          <button type="button" onClick={() => zetOpen(true)} aria-label="Bewerken" title="Bewerken"
            className="flex h-8 w-8 items-center justify-center rounded-control border border-white/15 bg-white/10 text-[#E7DFC9] hover:bg-white/20">
            <svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2"><path d="M12 20h9M16.5 3.5a2.1 2.1 0 013 3L7 19l-4 1 1-4z" /></svg>
          </button>
        ))}
      </div>
      <div className="grid grid-cols-2 gap-x-7 gap-y-4 md:grid-cols-4">
        {veld('Voornaam', 'voornaam')}
        {veld('Naam', 'naam')}
        {veld('Telefoon', 'telefoon')}
        {veld('Email', 'email')}
        {veld('Straat en nummer', 'straat')}
        {veld('Postcode', 'postcode')}
        {veld('Gemeente', 'gemeente')}
        {gegevens.bedrijf && veld('Bedrijfsnaam', 'bedrijfsnaam')}
        {gegevens.uitgebreid && veld('Mobiel', 'mobiel')}
        {/* Facturatie email enkel tonen als ze ingevuld is of tijdens het bewerken (Tom 8 dec). */}
        {gegevens.uitgebreid && (open || !!gegevens.facturatieEmail) && veld('Facturatie email', 'facturatieEmail')}
        {gegevens.bedrijf && veld('Btw nummer', 'btwNummer')}
        {/* Enkel bij een bedrijf: een particulier is nooit btw-plichtig (Tom 6 dec). */}
        {gegevens.uitgebreid && gegevens.bedrijf && (
          <label className="flex items-end gap-2 pb-2 text-sm text-[#E7DFC9]">
            <input type="checkbox" disabled={!open} checked={vorm.btwPlichtig}
              onChange={e => zetVorm({ ...vorm, btwPlichtig: e.target.checked })} className="h-4 w-4 accent-[#B8935A]" />
            Btw-plichtig
          </label>
        )}
      </div>
      {bewaard && <div className="mt-3 text-right text-[13px] font-semibold text-[#E4D6B6]">✓ Opgeslagen</div>}
    </section>
  )
}

/* Zelfstandige kop voor elke pagina die een dossier opent (werkbon, servicemelding,
   factuurvoorstel...). Geef de klant of het project mee; de volledige klant wordt
   opgehaald en bewaren gaat altijd naar die ene bron (SSOT). Bewerken enkel voor wie
   klanten mag wijzigen (PATCH /klanten: verkoop, planning, boekhouding, beheerder). */
export function KlantKop({ klantId, projectId, links }: { klantId?: string; projectId?: string; links?: ReactNode }) {
  const qc = useQueryClient()
  const { data: project } = useQuery({
    queryKey: ['dossier', projectId],
    queryFn: () => api.get<{ project: { klant: Klant } }>(`/projecten/${projectId}`),
    enabled: !klantId && !!projectId
  })
  const id = klantId ?? project?.project.klant.id
  const { data: klantData } = useQuery({
    queryKey: ['klant', id],
    queryFn: () => api.get<{ klant: Klant }>(`/klanten/${id}`),
    enabled: !!id
  })
  const { data: mij } = useQuery({
    queryKey: ['mij'], queryFn: () => api.get<{ rollen: string[] }>('/medewerkers/mij'), staleTime: 5 * 60 * 1000
  })
  const klant = klantData?.klant ?? project?.project.klant
  if (!klant) return null
  const magBewerken = (mij?.rollen ?? []).some(r => ['verkoop', 'planning', 'boekhouding', 'beheerder'].includes(r))
  return (
    <ContactHeader gegevens={contactUit(klant)} bewerkbaar={magBewerken}
      onBewaar={async g => { await bewaarNaarBron({ klant }, g); await qc.invalidateQueries() }}
      links={<>{links}<span>{klant.type === 'bedrijf' ? 'Bedrijf' : 'Particulier'}</span></>} />
  )
}
