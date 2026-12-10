import { useEffect, useState, type ReactNode } from 'react'
import { useQuery, useQueryClient } from '@tanstack/react-query'
import { clsx } from 'clsx'
import { geldigTelefoon, Knop, TELEFOON_FOUT, useEscAnnuleer } from './ui'
import { api } from './lib/api'
import { useBtwControle, usePostcodeGemeente, vulAan } from './Opzoeken'
import { ContactpersonenPaneel } from './paginas/ContactpersonenPaneel'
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
  // Taal van de hoofdcontact voor offertes en mails (TS-04 L23): nl, fr of en.
  taal: string
}

export function contactUit(b: {
  klantType?: string; type?: string; voornaam?: string | null; naam?: string | null; telefoon?: string | null
  email?: string | null; straat?: string | null; postcode?: string | null; gemeente?: string | null
  bedrijfsnaam?: string | null; btwNummer?: string | null
  mobiel?: string | null; facturatieEmail?: string | null; btwPlichtig?: boolean; communicatietaal?: string | null
}): ContactGegevens {
  return {
    bedrijf: (b.klantType ?? b.type) === 'bedrijf',
    voornaam: b.voornaam ?? '', naam: b.naam ?? '', telefoon: b.telefoon ?? '', email: b.email ?? '',
    straat: b.straat ?? '', postcode: b.postcode ?? '', gemeente: b.gemeente ?? '',
    bedrijfsnaam: b.bedrijfsnaam ?? '', btwNummer: b.btwNummer ?? '',
    uitgebreid: 'btwPlichtig' in b, mobiel: b.mobiel ?? '', facturatieEmail: b.facturatieEmail ?? '',
    btwPlichtig: !!b.btwPlichtig, taal: b.communicatietaal || 'nl'
  }
}

// De klant bewaren vanuit de kop (PATCH /klanten/{id} is een volledige vervanging).
export function klantBody(g: ContactGegevens, communicatietaal: string) {
  return {
    type: g.bedrijf ? 'bedrijf' : 'particulier', naam: g.naam, voornaam: g.voornaam || null,
    bedrijfsnaam: g.bedrijf ? (g.bedrijfsnaam || null) : null, btwNummer: g.btwNummer || null,
    straat: g.straat || null, postcode: g.postcode || null, gemeente: g.gemeente || null,
    email: g.email || null, telefoon: g.telefoon || null,
    communicatietaal: g.taal || communicatietaal, communicatievoorkeur: null,
    ...(g.uitgebreid ? { mobiel: g.mobiel, facturatieEmail: g.facturatieEmail, btwPlichtig: g.btwPlichtig } : {})
  }
}

// Bewaren naar de bron: de klant zodra die bestaat, anders de lead (SSOT).
export async function bewaarNaarBron(bron: { klant?: Klant; leadId?: string }, g: ContactGegevens) {
  if (bron.klant) return api.patch(`/klanten/${bron.klant.id}`, klantBody(g, bron.klant.communicatietaal))
  if (bron.leadId) return api.patch(`/leads/${bron.leadId}`, {
    voornaam: g.voornaam, naam: g.naam, telefoon: g.telefoon, email: g.email,
    straat: g.straat, postcode: g.postcode, gemeente: g.gemeente,
    bedrijfsnaam: g.bedrijf ? g.bedrijfsnaam : '', btwNummer: g.bedrijf ? g.btwNummer : '', communicatietaal: g.taal
  })
  throw new Error('Geen klant of lead om te bewaren.')
}

const TALEN: [string, string][] = [['nl', 'Nederlands'], ['fr', 'Frans'], ['en', 'Engels']]

// Statuschip die leesbaar blijft op de donkere kop.
export function KopChip({ children }: { children: ReactNode }) {
  return <span className="inline-flex items-center rounded-chip bg-[#D6C194]/20 px-2.5 py-0.5 text-xs font-semibold text-[#E4D6B6]">{children}</span>
}

export default function ContactHeader({ gegevens, links, bewerkbaar, onBewaar, ontvanger, uitklap }: {
  gegevens: ContactGegevens; links?: ReactNode; bewerkbaar: boolean
  onBewaar: (g: ContactGegevens) => Promise<unknown>
  // Lead (TS-04 L20): vinkje "Ontvangt de offerte" voor de hoofdcontact, meteen bewaard.
  ontvanger?: { aan: boolean; onZet: (aan: boolean) => void; bezig?: boolean }
  // Andere schermen (TS-06 L81): uitklapbaar deel met contactpersonen en Factuur aan.
  uitklap?: ReactNode
}) {
  const [open, zetOpen] = useState(false)
  const [uit, zetUit] = useState(() => { try { return localStorage.getItem('pl.contactkop.open') === '1' } catch { return false } })
  const wisselUit = () => zetUit(v => { try { localStorage.setItem('pl.contactkop.open', v ? '0' : '1') } catch { /* privé venster */ } return !v })
  const [vorm, zetVorm] = useState(gegevens)
  const [bewaard, zetBewaard] = useState(false)
  const [bezig, zetBezig] = useState(false)
  // Gemeente uit de postcode en btw via VIES, enkel tijdens het bewerken (TS-04 L19).
  const pc = usePostcodeGemeente(vorm.postcode, { gemeente: vorm.gemeente, onGemeente: g => zetVorm(v => ({ ...v, gemeente: g })),
    straat: vorm.straat, onStraat: st => zetVorm(v => ({ ...v, straat: st })), actief: open })
  const btw = useBtwControle(vorm.btwNummer, r => zetVorm(v => vulAan(v, r)), open && !!gegevens.bedrijf)
  const sleutel = JSON.stringify(gegevens)
  // Enkel herladen als je niet aan het bewerken bent, zodat een herladen bij
  // terugkeren naar het venster je wijzigingen niet wist.
  useEffect(() => { if (!open) zetVorm(gegevens) }, [sleutel])
  const annuleer = () => { zetVorm(gegevens); zetOpen(false) }
  useEscAnnuleer(open, annuleer, JSON.stringify(vorm) !== JSON.stringify(gegevens)) // Esc = Annuleren, met vraag bij wijzigingen
  const [telFout, zetTelFout] = useState<string>()
  const bewaar = () => {
    // Telefoon en mobiel controleren voor het bewaren (TS-04 L25).
    if (!geldigTelefoon(vorm.telefoon) || !geldigTelefoon(vorm.mobiel)) { zetTelFout(TELEFOON_FOUT); return }
    zetTelFout(undefined)
    zetBezig(true)
    onBewaar(vorm).then(() => {
      zetOpen(false); zetBewaard(true); window.setTimeout(() => zetBewaard(false), 2500)
    }).catch(() => {}).finally(() => zetBezig(false))
  }
  const invoerCls = clsx('w-full rounded-lg px-2.5 py-2 text-sm font-medium outline-none transition',
    open ? 'border border-bronze-300 bg-white text-inkt focus:border-bronze-500'
      : 'border border-transparent bg-white/[.07] text-[#F2ECDC]')
  const veld = (label: string, sleutelNaam: 'voornaam' | 'naam' | 'telefoon' | 'email' | 'straat' | 'postcode' | 'gemeente' | 'bedrijfsnaam' | 'btwNummer' | 'mobiel' | 'facturatieEmail', onder?: ReactNode) => (
    <div key={sleutelNaam}>
      <div className="mb-1 text-[10px] font-bold uppercase tracking-[0.12em] text-[#A99E7E]">{label}</div>
      <input value={vorm[sleutelNaam]} readOnly={!open}
        onChange={e => zetVorm({ ...vorm, [sleutelNaam]: e.target.value })} className={invoerCls} />
      {open && onder}
    </div>
  )
  const pcKeuze = pc.opties.length > 1 && (
    <div className="mt-1 flex flex-wrap gap-1">{pc.opties.map(o => (
      <button key={o} type="button" onClick={() => pc.kies(o)}
        className={clsx('rounded-full px-2 py-0.5 text-[11px] font-semibold', vorm.gemeente.toLowerCase() === o.toLowerCase() ? 'bg-[#B8935A] text-[#1B2219]' : 'bg-white/10 text-[#E4D6B6] hover:bg-white/20')}>{o}</button>
    ))}</div>)
  const btwStatus = (btw.bezig || btw.r) && (
    <div className={clsx('mt-1 text-[11px] font-semibold', btw.r?.status === 'geldig' ? 'text-[#C9D3A4]' : btw.r?.status?.startsWith('ongeldig') ? 'text-[#E8A48A]' : 'text-[#A99E7E]')}>
      {btw.bezig ? 'VIES controleren…' : btw.r?.status === 'geldig' ? `✓ Gekend in VIES${btw.r.naam ? ` · ${btw.r.naam}` : ''}`
        : btw.r?.status === 'ongeldig' ? '● Niet gekend in VIES' : btw.r?.status === 'ongeldig_formaat' ? '● Geen geldig btw nummer' : 'VIES niet bereikbaar'}
    </div>)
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
        {veld('Postcode', 'postcode', pcKeuze)}
        {veld('Gemeente', 'gemeente')}
        {/* Taal van de hoofdcontact (TS-04 L23): bepaalt de taal van offertes en mails. */}
        <div key="taal">
          <div className="mb-1 text-[10px] font-bold uppercase tracking-[0.12em] text-[#A99E7E]">Taal</div>
          {open ? (
            <div role="group" aria-label="Taal" className="flex h-[38px] gap-1 rounded-lg border border-bronze-300 bg-white p-1">
              {TALEN.map(([k, t]) => (
                <button key={k} type="button" aria-pressed={vorm.taal === k} onClick={() => zetVorm({ ...vorm, taal: k })}
                  className={clsx('flex-1 rounded-md text-xs font-semibold transition',
                    vorm.taal === k ? 'bg-bronze-500 text-stone2-50' : 'text-inkt-muted hover:text-inkt')}>{t}</button>
              ))}
            </div>
          ) : (
            <div className={invoerCls}>{TALEN.find(([k]) => k === vorm.taal)?.[1] ?? 'Nederlands'}</div>
          )}
        </div>
        {gegevens.bedrijf && veld('Bedrijfsnaam', 'bedrijfsnaam')}
        {gegevens.uitgebreid && veld('Mobiel', 'mobiel')}
        {/* Facturatie email enkel tonen als ze ingevuld is of tijdens het bewerken (Tom 8 dec). */}
        {gegevens.uitgebreid && (open || !!gegevens.facturatieEmail) && veld('Facturatie email', 'facturatieEmail')}
        {gegevens.bedrijf && veld('Btw nummer', 'btwNummer', btwStatus)}
        {/* Enkel bij een bedrijf: een particulier is nooit btw-plichtig (Tom 6 dec). */}
        {gegevens.uitgebreid && gegevens.bedrijf && (
          <label className="flex items-end gap-2 pb-2 text-sm text-[#E7DFC9]">
            <input type="checkbox" disabled={!open} checked={vorm.btwPlichtig}
              onChange={e => zetVorm({ ...vorm, btwPlichtig: e.target.checked })} className="h-4 w-4 accent-[#B8935A]" />
            Btw-plichtig
          </label>
        )}
        {ontvanger && (
          <label className="flex cursor-pointer items-end gap-2.5 pb-2 text-sm text-[#E7DFC9]">
            <span aria-hidden="true" className={clsx('flex h-[18px] w-[18px] flex-none items-center justify-center rounded-[6px] border text-[11px] font-bold transition',
              ontvanger.aan ? 'border-[#B8935A] bg-[#B8935A] text-[#1B2219]' : 'border-white/30 text-transparent')}>✓</span>
            <input type="checkbox" className="sr-only" checked={ontvanger.aan} disabled={ontvanger.bezig}
              onChange={e => ontvanger.onZet(e.target.checked)} />
            Ontvangt de offerte
          </label>
        )}
      </div>
      {uitklap && (
        <>
          <div className="mt-3 flex justify-end">
            <button type="button" onClick={wisselUit} aria-expanded={uit}
              aria-label={uit ? 'Contactpersonen en facturatie verbergen' : 'Contactpersonen en facturatie tonen'}
              title={uit ? 'Verbergen' : 'Contactpersonen en Factuur aan tonen'}
              className="flex h-8 w-8 items-center justify-center rounded-control text-[#E4D6B6] transition hover:bg-white/10">
              <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2"
                className={clsx('transition-transform', uit && 'rotate-180')}><path d="M6 9l6 6 6-6" /></svg>
            </button>
          </div>
          {uit && <div className="mt-2 border-t border-white/10 pt-4">{uitklap}</div>}
        </>
      )}
      {open && telFout && <div className="mt-3 text-[13px] font-semibold text-[#E8A48A]">● {telFout}</div>}
      {bewaard && <div className="mt-3 text-right text-[13px] font-semibold text-[#E4D6B6]">✓ Opgeslagen</div>}
    </section>
  )
}

/* Uitklapbaar deel van de groene kop (Tom 10 dec, TS-06 L81): contactpersonen onder elkaar
   en wie de factuur krijgt per project. Niet op de lead: daar staat het kader Contactpersonen. */
type KopInfo = {
  contactpersonen: { id: string; voornaam?: string | null; naam: string; functie?: string | null; telefoon?: string | null; email?: string | null; ontvangtOfferte: boolean; bedrijfsnaam?: string | null }[]
  factuurAan: { projectId: string; project: string; naam?: string | null; partij: Partij }[]
  klant: Partij
}
type Partij = { soort: 'eindklant' | 'opdrachtgever'; id: string; naam: string; email?: string | null; btwNummer?: string | null }
export function KopDetails({ klantId }: { klantId: string }) {
  const { data } = useQuery({ queryKey: ['klant-kop', klantId], queryFn: () => api.get<KopInfo>(`/klanten/${klantId}/kop`) })
  const qc = useQueryClient()
  const [fout, zetFout] = useState<string>()
  if (!data) return <p className="text-sm text-[#A99E7E]">Laden…</p>
  const kop = 'mb-2 text-[10px] font-bold uppercase tracking-[0.12em] text-[#A99E7E]'
  const link = 'hover:text-[#E4D6B6] hover:underline'
  const partij = (p: Partij) => (
    <span className="text-[#E7DFC9]">
      <span className="font-semibold">{p.naam}</span>
      <span className="ml-1.5 rounded-chip bg-white/10 px-1.5 py-0.5 text-[11px] font-semibold text-[#E4D6B6]">{p.soort === 'opdrachtgever' ? 'Opdrachtgever' : 'Eindklant'}</span>
      {p.email && <> · <a className={link} href={`mailto:${p.email}`}>{p.email}</a></>}
      {p.btwNummer && <span className="text-[#CFC6AD]"> · {p.btwNummer}</span>}
    </span>
  )
  // Eén regel per project, of één regel als alle projecten naar dezelfde partij gaan.
  const zelfde = data.factuurAan.length > 0 && data.factuurAan.every(f => f.partij.id === data.factuurAan[0].partij.id)
  return (
    <div className="grid gap-6 md:grid-cols-2">
      <div>
        <div className={kop}>Contactpersonen</div>
        {data.contactpersonen.length === 0
          ? <p className="text-sm text-[#CFC6AD]">Geen contactpersonen</p>
          : <ul className="space-y-1.5 text-sm text-[#E7DFC9]">
            {data.contactpersonen.map(c => (
              <li key={c.id} className="flex flex-wrap items-center gap-x-2 gap-y-0.5">
                <span className="font-semibold">{[c.voornaam, c.naam].filter(Boolean).join(' ')}</span>
                {c.functie && <span className="text-[#CFC6AD]">{c.functie}</span>}
                {c.telefoon && <a className={link} href={`tel:${c.telefoon.replace(/\s/g, '')}`}>{c.telefoon}</a>}
                {c.email && <a className={link} href={`mailto:${c.email}`}>{c.email}</a>}
                {c.ontvangtOfferte && <span className="rounded-chip bg-[#C9D3A4]/20 px-1.5 py-0.5 text-[11px] font-semibold text-[#C9D3A4]">Ontvangt offerte</span>}
              </li>
            ))}
          </ul>}
        {!data.contactpersonen.some(c => c.ontvangtOfferte) && <p className="mt-2 text-xs text-[#A99E7E]">De offerte gaat naar de hoofdcontact.</p>}
        <ContactpersonenPaneel kop basisPad={`/klanten/${klantId}`} personen={[]} onFout={zetFout}
          onVervers={() => { zetFout(undefined); void qc.invalidateQueries() }} />
        {fout && <p className="mt-1 text-xs text-[#E8A48A]">{fout}</p>}
      </div>
      <div>
        <div className={kop}>Factuur aan</div>
        <div className="space-y-1.5 text-sm">
          {data.factuurAan.length === 0 || zelfde
            ? <div>{partij(data.factuurAan[0]?.partij ?? data.klant)}</div>
            : data.factuurAan.map(f => (
              <div key={f.projectId}><span className="mr-2 text-[#A99E7E]">{f.naam ? `${f.project} · ${f.naam}` : f.project}:</span>{partij(f.partij)}</div>
            ))}
        </div>
      </div>
    </div>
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
      uitklap={<KopDetails klantId={klant.id} />}
      links={<>{links}<span>{klant.type === 'bedrijf' ? 'Bedrijf' : 'Particulier'}</span></>} />
  )
}
