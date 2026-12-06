import { useEffect, useState } from 'react'
import { keepPreviousData, useQuery, useMutation, useQueryClient } from '@tanstack/react-query'
import { useNavigate } from '@tanstack/react-router'
import { FolderPlus, TrendingDown, Archive, Trash2, RotateCcw, Columns3, List, RefreshCw } from 'lucide-react'
import { clsx } from 'clsx'
import { api } from '../lib/api'
import { useZoekterm } from '../lib/zoek'
import { datum, leeg, weergaveNaam } from '../lib/formaat'
import type { Klant, Lead, LeadStatus } from '../lib/types'
import { OpdrachtgeverKiezer } from '../Opdrachtgever'
import { Badge, Invoer, Knop, Melding, Modaal, PaginaKop, Schakelaar, Selecteer, Selectievak, TekstVak, Th, Td, rijKlik, statusTekst } from '../ui'

// Snelknop in de leadtabel: rustig gedempt, kleurt op bij hover, met tooltip.
const actieBtn = 'inline-flex h-8 w-8 items-center justify-center rounded-control text-inkt-faint transition'

const kanaalTekst: Record<string, string> = {
  telefoon: 'Telefoon', email: 'Email', webformulier: 'Webformulier', socialeMedia: 'Sociale media',
  contactWebsite: 'Contact (website)', offerteaanvraagWebsite: 'Offerteaanvraag (website)'
}
// Gelijk aan de keuzes op het contactformulier van de website (1 op 1 mapping).
export const typeAanvraagOpties = [
  ['poorten', 'Poorten'], ['overkappingen', 'Overkappingen'], ['automatisatie', 'Automatisatie'],
  ['onderhoud', 'Onderhoud'], ['andere', 'Andere vraag']
] as const
export const timingOpties = [
  ['zo-snel', 'Zo snel mogelijk'], ['3-maand', 'Binnen drie maanden'],
  ['6-maand', 'Binnen zes maanden'], ['orientatie', 'Nog in oriëntatie']
] as const

// De vijf kolommen van het bord, in de volgorde van de verkoopweg (TS-04 sectie 3).
const kolommen: LeadStatus[] = ['nieuw', 'prijsraming', 'prijsofferte', 'gewonnen', 'verloren']
const BEWAARDE_WEERGAVE = 'pl-leads-aanzicht'

/* Wat er gebeurt als een kaart in een andere kolom valt (TS-04 sectie 3). De kolom
   is afgeleid maar kan altijd overruld worden door te slepen. Apart gehouden zodat
   de regels los van de knoppen getest kunnen worden.
   - server: de server zet de kolom rechtstreeks (manueel, tot iemand ze weer wijzigt)
   - fiche:  verliezen vraagt een reden, dus we openen de fiche met die actie al gestart
   - nee:    niets te doen */
export type Sleepstap =
  | { soort: 'server'; status: LeadStatus }
  | { soort: 'fiche'; actie: 'verliezen' }
  | { soort: 'nee' }
export function sleepstap(van: LeadStatus, naar: LeadStatus): Sleepstap {
  if (van === naar) return { soort: 'nee' }
  if (naar === 'verloren') return { soort: 'fiche', actie: 'verliezen' }
  return { soort: 'server', status: naar }
}

export default function Leads() {
  const qc = useQueryClient()
  const navigeer = useNavigate()
  const { data: mij } = useQuery({
    queryKey: ['mij'], queryFn: () => api.get<{ rollen: string[] }>('/medewerkers/mij'), staleTime: 5 * 60 * 1000
  })
  const isBeheerder = mij?.rollen.includes('beheerder') ?? false
  // De icoonknop opent de fiche en start daar exact dezelfde actie als de knoppen.
  const ga = (id: string, actie: string) => navigeer({ to: '/leads/$leadId', params: { leadId: id }, search: { actie } })
  const [status, zetStatus] = useState('nieuw')
  const { invoer, zetInvoer, term } = useZoekterm()
  const [weergave, zetWeergave] = useState('actief')
  const [nieuwOpen, zetNieuwOpen] = useState(false)
  // Lijst of bord. De keuze blijft bewaard per toestel, zodat wie met het bord
  // werkt het bord terugvindt na een herlaad (vraag Tom 2026-11-09).
  const [aanzicht, zetAanzicht] = useState<'lijst' | 'kanban'>(() =>
    (localStorage.getItem(BEWAARDE_WEERGAVE) === 'lijst' ? 'lijst' : 'kanban'))
  useEffect(() => { localStorage.setItem(BEWAARDE_WEERGAVE, aanzicht) }, [aanzicht])
  // Het bord toont alle statussen naast elkaar; de statusfilter hoort dan niet mee.
  const statusVraag = aanzicht === 'kanban' ? '' : status
  const { data: leads, isFetching } = useQuery({
    queryKey: ['leads', statusVraag, term, weergave],
    queryFn: () => api.get<Lead[]>(`/leads?${new URLSearchParams({
      ...(statusVraag ? { status: statusVraag } : {}), ...(term ? { zoek: term } : {}),
      ...(weergave === 'archief' ? { archief: 'true' } : {}) })}`),
    placeholderData: keepPreviousData
  })
  const leegVorm = { kanaal: 'telefoon', naam: '', voornaam: '', email: '', telefoon: '', eersteVraag: '', typeAanvraag: '',
    klantType: 'particulier', bedrijfsnaam: '', btwNummer: '', straat: '', postcode: '', gemeente: '', gewensteTiming: '' }
  const [vorm, zetVorm] = useState(leegVorm)
  // Extra contactpersonen die meteen bij het aanmaken meegaan (feedback 2026-08-06).
  // Zelfde velden als het contactpersonenpaneel op de fiche.
  const leegPersoon = { voornaam: '', naam: '', email: '', telefoon: '', type: 'particulier',
    bedrijfsnaam: '', btwNummer: '', ontvangtOfferte: false }
  const [personen, zetPersonen] = useState<typeof leegPersoon[]>([])
  // Opdrachtgever (0067): bestaat vaak nog niet en wordt dan meteen aangemaakt.
  const [opdrachtgever, zetOpdrachtgever] = useState<Klant | null>(null)
  const [ogOpen, zetOgOpen] = useState(false)
  const wijzigPersoon = (i: number, deel: Partial<typeof leegPersoon>) =>
    zetPersonen(personen.map((p, idx) => idx === i ? { ...p, ...deel } : p))
  function openNieuw() { zetVorm(leegVorm); zetPersonen([]); zetOpdrachtgever(null); maak.reset(); zetNieuwOpen(true) }
  const maak = useMutation({
    mutationFn: () => api.post<Lead>('/leads', {
      ...vorm,
      typeAanvraag: vorm.typeAanvraag || undefined, gewensteTiming: vorm.gewensteTiming || undefined,
      bedrijfsnaam: vorm.klantType === 'bedrijf' ? (vorm.bedrijfsnaam || undefined) : undefined,
      btwNummer: vorm.klantType === 'bedrijf' ? (vorm.btwNummer || undefined) : undefined,
      straat: vorm.straat || undefined, postcode: vorm.postcode || undefined,
      gemeente: vorm.gemeente || undefined,
      opdrachtgeverKlantId: opdrachtgever?.id,
      contactpersonen: personen.filter(p => p.naam.trim()).map(p => ({
        naam: p.naam, voornaam: p.voornaam || undefined, email: p.email || undefined,
        telefoon: p.telefoon || undefined, type: p.type,
        bedrijfsnaam: p.type === 'bedrijf' ? (p.bedrijfsnaam || undefined) : undefined,
        btwNummer: p.type === 'bedrijf' ? (p.btwNummer || undefined) : undefined,
        ontvangtOfferte: p.ontvangtOfferte
      }))
    }),
    onSuccess: () => { qc.invalidateQueries({ queryKey: ['leads'] }); zetNieuwOpen(false) }
  })
  // Verwijderen gebeurt inline vanuit de tabel: bevestigen, de rij verdwijnt en een korte melding blijft in beeld.
  const [teVerwijderen, zetTeVerwijderen] = useState<Lead | null>(null)
  const [melding, zetMelding] = useState<{ soort: 'ok' | 'fout'; tekst: string } | null>(null)
  useEffect(() => {
    if (!melding) return
    const t = setTimeout(() => zetMelding(null), 4000)
    return () => clearTimeout(t)
  }, [melding])
  const verwijderen = useMutation({
    mutationFn: (lead: Lead) => api.del(`/leads/${lead.id}`),
    onSuccess: (_data, lead) => {
      qc.invalidateQueries({ queryKey: ['leads'] })
      zetMelding({ soort: 'ok', tekst: `Lead "${weergaveNaam(lead) || leeg(lead.email)}" verwijderd.` })
      zetTeVerwijderen(null)
    },
    onError: (f: unknown) => {
      zetMelding({ soort: 'fout', tekst: f instanceof Error ? f.message : 'Verwijderen mislukt.' })
      zetTeVerwijderen(null)
    }
  })

  /* Slepen op het bord: elke kolom kan rechtstreeks, behalve verloren, dat een
     reden vraagt en daarom de fiche opent met verliezen klaar. */
  const verzet = useMutation({
    mutationFn: ({ id, status }: { id: string; status: LeadStatus }) => api.post(`/leads/${id}/kolom`, { status }),
    onSuccess: () => qc.invalidateQueries({ queryKey: ['leads'] }),
    onError: (f: unknown) =>
      zetMelding({ soort: 'fout', tekst: f instanceof Error ? f.message : 'Verplaatsen mislukt.' })
  })
  const [sleept, zetSleept] = useState<string | null>(null)
  const [boven, zetBoven] = useState<LeadStatus | null>(null)
  function laatVallen(doel: LeadStatus) {
    const lead = leads?.find(l => l.id === sleept)
    zetSleept(null); zetBoven(null)
    if (!lead || lead.status === doel) return
    if (lead.gearchiveerdOp) {
      zetMelding({ soort: 'fout', tekst: 'Herstel de lead eerst uit het archief.' })
      return
    }
    const stap = sleepstap(lead.status, doel)
    if (stap.soort === 'server') verzet.mutate({ id: lead.id, status: stap.status })
    else if (stap.soort === 'fiche') ga(lead.id, stap.actie)
  }

  // Dezelfde snelknoppen in de lijst en op de kaarten.
  const Acties = ({ lead }: { lead: Lead }) => (
    <div className="flex items-center gap-0.5" onClick={e => e.stopPropagation()}>
      {!lead.omgezetProjectId && lead.status !== 'verloren' && !lead.gearchiveerdOp && (
        <button type="button" title="Dossier aanmaken" aria-label="Dossier aanmaken"
          onClick={() => ga(lead.id, 'omzetten')}
          className={`${actieBtn} hover:bg-bronze-500/10 hover:text-bronze-600`}><FolderPlus size={17} /></button>
      )}
      {lead.status !== 'verloren' && lead.status !== 'gewonnen' && !lead.gearchiveerdOp && (
        <button type="button" title="Verliezen" aria-label="Verliezen"
          onClick={() => ga(lead.id, 'verliezen')}
          className={`${actieBtn} hover:bg-inkt/[.06] hover:text-inkt`}><TrendingDown size={17} /></button>
      )}
      {lead.gearchiveerdOp
        ? <button type="button" title="Herstellen" aria-label="Herstellen"
            onClick={() => ga(lead.id, 'herstellen')}
            className={`${actieBtn} hover:bg-inkt/[.06] hover:text-inkt-body`}><RotateCcw size={17} /></button>
        : <button type="button" title="Archiveren" aria-label="Archiveren"
            onClick={() => ga(lead.id, 'archiveren')}
            className={`${actieBtn} hover:bg-inkt/[.06] hover:text-inkt-body`}><Archive size={17} /></button>}
      {isBeheerder && (
        <button type="button" title="Verwijderen" aria-label="Verwijderen"
          onClick={() => zetTeVerwijderen(lead)}
          className={`${actieBtn} hover:bg-corten-500/10 hover:text-corten-600`}><Trash2 size={17} /></button>
      )}
    </div>
  )

  return (
    <>
      <PaginaKop titel="Leads"
        actie={<Knop variant="primair" onClick={openNieuw}>Nieuwe lead ↗</Knop>} />
      {melding && (
        <div className="fixed left-1/2 top-4 z-50 w-full max-w-md -translate-x-1/2 px-4 drop-shadow-lg">
          <Melding soort={melding.soort}>{melding.tekst}</Melding>
        </div>
      )}
      <div className="mb-4 flex flex-wrap items-center gap-3">
        {aanzicht === 'lijst' && (
          <Selecteer value={status} onChange={e => zetStatus(e.target.value)} className="w-48">
            <option value="">Alle statussen</option>
            <option value="nieuw">Nieuw</option>
            <option value="prijsraming">Prijsraming</option>
            <option value="prijsofferte">Prijsofferte</option>
            <option value="gewonnen">Gewonnen</option>
            <option value="verloren">Verloren</option>
          </Selecteer>
        )}
        <Selecteer value={weergave} onChange={e => zetWeergave(e.target.value)} className="w-36">
          <option value="actief">Actief</option>
          <option value="archief">Archief</option>
        </Selecteer>
        <Invoer placeholder="Zoek naam, email of vraag…" value={invoer} onChange={e => zetInvoer(e.target.value)} className="w-full sm:w-72" />
        {/* Weergaveschakelaar en vernieuwen rechts (Tom 6 dec) */}
        <div className="ml-auto flex items-center gap-3">
          <Schakelaar<'lijst' | 'kanban'> waarde={aanzicht} onKies={zetAanzicht} label="Weergave"
            opties={[
              { waarde: 'lijst', label: 'Lijst', icoon: <List size={15} /> },
              { waarde: 'kanban', label: 'Kanban', icoon: <Columns3 size={15} /> }
            ]} />
          <button type="button" title="Vernieuwen" aria-label="Vernieuwen"
            onClick={() => qc.invalidateQueries({ queryKey: ['leads'] })} disabled={isFetching}
            className="flex h-10 w-10 shrink-0 items-center justify-center rounded-control border border-inkt/15 text-inkt-body transition hover:bg-inkt/[.06] hover:text-inkt disabled:opacity-50">
            <RefreshCw size={18} className={isFetching ? 'animate-spin' : ''} />
          </button>
        </div>
      </div>
      {aanzicht === 'kanban' ? (
        <div className="grid grid-cols-1 gap-4 md:grid-cols-3 2xl:grid-cols-5">
          {kolommen.map(kol => {
            const kaarten = (leads ?? []).filter(l => l.status === kol)
            return (
              <section key={kol}
                onDragOver={e => { e.preventDefault(); zetBoven(kol) }}
                onDragLeave={() => zetBoven(b => (b === kol ? null : b))}
                onDrop={e => { e.preventDefault(); laatVallen(kol) }}
                className={clsx('flex min-h-48 flex-col rounded-card border bg-vlak-sunken p-3 transition',
                  boven === kol && sleept ? 'border-bronze-500 bg-bronze-500/[.06]' : 'border-inkt/10')}>
                <header className="mb-3 flex items-center justify-between px-1">
                  <span className="text-xs font-bold uppercase tracking-[0.14em] text-inkt-muted">{statusTekst[kol]}</span>
                  <span className="cijfers text-xs text-inkt-faint">{kaarten.length}</span>
                </header>
                <div className="space-y-2">
                  {kaarten.map(lead => (
                    <article key={lead.id} draggable={!lead.gearchiveerdOp}
                      onDragStart={() => zetSleept(lead.id)}
                      onDragEnd={() => { zetSleept(null); zetBoven(null) }}
                      onClick={() => navigeer({ to: '/leads/$leadId', params: { leadId: lead.id } })}
                      className={clsx('cursor-pointer overflow-hidden rounded-card border border-inkt/10 bg-vlak-surface shadow-sm transition hover:border-bronze-500/40',
                        sleept === lead.id && 'opacity-40')}>
                      {/* Kop in bosgroen, zoals de contactkop, zodat de kaarten opvallen (Tom 6 dec). */}
                      <div className="flex items-start justify-between gap-2 bg-[#2A3329] px-3 py-2">
                        <span className="text-sm font-semibold leading-snug text-[#F4EEE1]">
                          {weergaveNaam(lead) || leeg(lead.email)}
                        </span>
                        <span className="cijfers whitespace-nowrap text-xs text-[#C9BC9C]">{datum(lead.aangemaaktOp)}</span>
                      </div>
                      <div className="p-3">
                        {lead.opdrachtgeverNaam && (
                          <span title="Opdrachtgever" className="mb-1.5 inline-flex max-w-full items-center truncate rounded-chip bg-bronze-500/15 px-2 py-0.5 text-[11px] font-semibold text-bronze-600">
                            via {lead.opdrachtgeverNaam}</span>
                        )}
                        {lead.eersteVraag && (
                          <p className="line-clamp-2 text-xs leading-snug text-inkt-muted">{lead.eersteVraag}</p>
                        )}
                        <div className="mt-2 flex items-center justify-between gap-2">
                          <span className="text-2xs uppercase tracking-[0.12em] text-inkt-faint">
                            {/* Kanaal en gemeente staan niet meer op de kaart (Tom 2026-12-06). */}
                            {lead.statusManueel && lead.status !== 'verloren' && (
                              <span title="Manueel in deze kolom gezet; ze volgt niet meer automatisch.">manueel</span>
                            )}
                          </span>
                          <Acties lead={lead} />
                        </div>
                      </div>
                    </article>
                  ))}
                  {kaarten.length === 0 && (
                    <p className="px-1 py-6 text-center text-xs text-inkt-faint">Niets in deze kolom.</p>
                  )}
                </div>
              </section>
            )
          })}
        </div>
      ) : (
        <table className="w-full border-separate border-spacing-0">
          <thead><tr>
            <Th>Naam</Th><Th>Kanaal</Th><Th>Eerste vraag</Th><Th>Status</Th><Th>Datum</Th><Th rechts>Acties</Th>
          </tr></thead>
          <tbody>
            {leads?.map(lead => (
              <tr key={lead.id} className={rijKlik}
                onClick={() => navigeer({ to: '/leads/$leadId', params: { leadId: lead.id } })}>
                <Td className="font-semibold">{weergaveNaam(lead) || leeg(lead.email)}</Td>
                <Td>{kanaalTekst[lead.kanaal] ?? lead.kanaal}</Td>
                <Td className="max-w-72 truncate text-inkt-muted">{leeg(lead.eersteVraag)}</Td>
                <Td><Badge status={lead.status} /></Td>
                <Td className="whitespace-nowrap">{datum(lead.aangemaaktOp)}</Td>
                <Td>
                  <div className="flex justify-end"><Acties lead={lead} /></div>
                </Td>
              </tr>
            ))}
          </tbody>
        </table>
      )}
      {leads?.length === 0 && term && (
        <p className="mt-4 text-sm text-inkt-muted">Geen resultaten voor "{term}".</p>
      )}
      <Modaal open={nieuwOpen} titel="Nieuwe lead" onSluit={() => zetNieuwOpen(false)}>
        <form className="space-y-4" onSubmit={e => { e.preventDefault(); maak.mutate() }}>
          <Selecteer label="Kanaal" value={vorm.kanaal} onChange={e => zetVorm({ ...vorm, kanaal: e.target.value })}>
            <option value="telefoon">Telefoon</option>
            <option value="email">Email</option>
            <option value="socialeMedia">Sociale media</option>
            <option value="contactWebsite">Contact (website)</option>
            <option value="offerteaanvraagWebsite">Offerteaanvraag (website)</option>
          </Selecteer>
          <div className="grid grid-cols-2 gap-4">
            <Selecteer label="Type klant" value={vorm.klantType} onChange={e => zetVorm({ ...vorm, klantType: e.target.value })}>
              <option value="particulier">Particulier</option>
              <option value="bedrijf">Bedrijf</option>
            </Selecteer>
            {vorm.klantType === 'bedrijf' && (
              <Invoer label="Bedrijfsnaam" value={vorm.bedrijfsnaam} onChange={e => zetVorm({ ...vorm, bedrijfsnaam: e.target.value })} required />
            )}
          </div>
          {vorm.klantType === 'bedrijf' && (
            <Invoer label="Btw nummer" value={vorm.btwNummer} onChange={e => zetVorm({ ...vorm, btwNummer: e.target.value })} required />
          )}
          <div className="grid grid-cols-2 gap-4">
            <Invoer label="Voornaam" value={vorm.voornaam} onChange={e => zetVorm({ ...vorm, voornaam: e.target.value })} required />
            <Invoer label="Naam" value={vorm.naam} onChange={e => zetVorm({ ...vorm, naam: e.target.value })} required />
          </div>
          <div className="grid grid-cols-2 gap-4">
            <Invoer label="Email" type="email" value={vorm.email} onChange={e => zetVorm({ ...vorm, email: e.target.value })} required />
            <Invoer label="Telefoon" value={vorm.telefoon} onChange={e => zetVorm({ ...vorm, telefoon: e.target.value })} required />
          </div>
          <div className="grid grid-cols-2 gap-4">
            <Selecteer label="Type aanvraag" optioneel value={vorm.typeAanvraag} onChange={e => zetVorm({ ...vorm, typeAanvraag: e.target.value })}>
              <option value="">Nog niet gekend</option>
              {typeAanvraagOpties.map(([w, tekst]) => <option key={w} value={w}>{tekst}</option>)}
            </Selecteer>
            <Selecteer label="Gewenste timing" optioneel value={vorm.gewensteTiming} onChange={e => zetVorm({ ...vorm, gewensteTiming: e.target.value })}>
              <option value="">Nog niet gekend</option>
              {timingOpties.map(([w, tekst]) => <option key={w} value={w}>{tekst}</option>)}
            </Selecteer>
          </div>
          <Invoer label="Straat en huisnummer" value={vorm.straat} onChange={e => zetVorm({ ...vorm, straat: e.target.value })} required />
          <div className="grid grid-cols-2 gap-4">
            {/* Bij manuele ingave verplicht (Tom 6 dec); het adres is het adres van plaatsing. */}
            <Invoer label="Postcode" required value={vorm.postcode} onChange={e => zetVorm({ ...vorm, postcode: e.target.value })} />
            <Invoer label="Stad of gemeente" required value={vorm.gemeente} onChange={e => zetVorm({ ...vorm, gemeente: e.target.value })} />
          </div>
          <TekstVak label="Omschrijving van het project" optioneel value={vorm.eersteVraag} onChange={e => zetVorm({ ...vorm, eersteVraag: e.target.value })} />
          {/* Opdrachtgever die de aanvraag doet voor de eindklant (aannemer, architect, syndicus). */}
          <div className="flex items-center justify-between gap-3 border-t border-inkt/10 pt-4">
            <span className="text-xs font-semibold uppercase tracking-wider text-inkt-muted">
              Opdrachtgever <span className="font-normal normal-case tracking-normal">· optioneel</span>
            </span>
            {opdrachtgever ? (
              <span className="flex items-center gap-3 text-sm">
                <span className="font-semibold text-inkt">{weergaveNaam(opdrachtgever)}</span>
                <button type="button" onClick={() => zetOpdrachtgever(null)} className="text-xs font-semibold text-inkt-muted hover:text-corten-600">Weghalen</button>
              </span>
            ) : (
              <Knop type="button" variant="secundair" className="h-8 px-3 text-sm" onClick={() => zetOgOpen(true)}>+ Opdrachtgever</Knop>
            )}
          </div>
          {/* Extra contactpersonen naast de hoofdcontactpersoon hierboven */}
          <div className="space-y-3 border-t border-inkt/10 pt-4">
            <div className="flex items-center justify-between">
              <span className="text-xs font-semibold uppercase tracking-wider text-inkt-muted">
                Extra contactpersonen <span className="font-normal normal-case tracking-normal">· optioneel</span>
              </span>
              <Knop type="button" variant="secundair" className="h-8 px-3 text-sm"
                onClick={() => zetPersonen([...personen, { ...leegPersoon }])}>
                + Contactpersoon
              </Knop>
            </div>
            {personen.map((p, i) => (
              <div key={i} className="space-y-3 rounded-control border border-inkt/10 bg-inkt/[.02] p-3">
                <div className="flex items-start justify-between gap-3">
                  <Selecteer label="Type" value={p.type} onChange={e => wijzigPersoon(i, { type: e.target.value })} className="w-40">
                    <option value="particulier">Particulier</option>
                    <option value="bedrijf">Bedrijf</option>
                  </Selecteer>
                  <button type="button" aria-label={`Contactpersoon ${i + 1} verwijderen`}
                    onClick={() => zetPersonen(personen.filter((_, idx) => idx !== i))}
                    className="mt-6 inline-flex h-8 w-8 items-center justify-center rounded-control text-inkt-faint transition hover:bg-corten-500/10 hover:text-corten-600">
                    <Trash2 size={16} />
                  </button>
                </div>
                {p.type === 'bedrijf' && (
                  <div className="grid grid-cols-2 gap-4">
                    <Invoer label="Bedrijfsnaam" value={p.bedrijfsnaam} onChange={e => wijzigPersoon(i, { bedrijfsnaam: e.target.value })} />
                    <Invoer label="Btw nummer" optioneel value={p.btwNummer} onChange={e => wijzigPersoon(i, { btwNummer: e.target.value })} />
                  </div>
                )}
                <div className="grid grid-cols-2 gap-4">
                  <Invoer label="Voornaam" optioneel value={p.voornaam} onChange={e => wijzigPersoon(i, { voornaam: e.target.value })} />
                  <Invoer label="Naam" value={p.naam} onChange={e => wijzigPersoon(i, { naam: e.target.value })} required />
                </div>
                <div className="grid grid-cols-2 gap-4">
                  <Invoer label="Email" type="email" optioneel value={p.email} onChange={e => wijzigPersoon(i, { email: e.target.value })} />
                  <Invoer label="Telefoon" optioneel value={p.telefoon} onChange={e => wijzigPersoon(i, { telefoon: e.target.value })} />
                </div>
                <Selectievak checked={p.ontvangtOfferte} onChange={v => wijzigPersoon(i, { ontvangtOfferte: v })}>
                  Deze persoon ontvangt de offerte
                </Selectievak>
              </div>
            ))}
          </div>
          {maak.isError && (
            <Melding soort="fout">
              {maak.error instanceof Error ? maak.error.message : 'Bewaren mislukt. Probeer opnieuw.'}
            </Melding>
          )}
          <div className="flex justify-end gap-2">
            <Knop type="button" variant="ghost" onClick={() => zetNieuwOpen(false)}>Annuleren</Knop>
            <Knop variant="primair" disabled={maak.isPending}>{maak.isPending ? 'Bezig…' : 'Bewaren'}</Knop>
          </div>
        </form>
      </Modaal>
      <OpdrachtgeverKiezer open={ogOpen} onSluit={() => zetOgOpen(false)} onKies={k => zetOpdrachtgever(k)} />
      <Modaal open={!!teVerwijderen} titel="Lead verwijderen?" onSluit={() => zetTeVerwijderen(null)}>
        <p className="text-sm text-inkt-body">
          Dit verwijdert de lead van {teVerwijderen && (weergaveNaam(teVerwijderen) || leeg(teVerwijderen.email))} uit de werking.
          De audit trail bewaart de historiek. Deze actie kan niet ongedaan worden gemaakt.
        </p>
        <div className="mt-6 flex justify-end gap-2">
          <Knop type="button" variant="ghost" onClick={() => zetTeVerwijderen(null)}>Annuleren</Knop>
          <Knop variant="destructief" disabled={verwijderen.isPending}
            onClick={() => teVerwijderen && verwijderen.mutate(teVerwijderen)}>
            {verwijderen.isPending ? 'Bezig…' : 'Verwijderen'}
          </Knop>
        </div>
      </Modaal>
    </>
  )
}
