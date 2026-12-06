import { useRef, useState } from 'react'
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { Link, useNavigate, useParams } from '@tanstack/react-router'
import { clsx } from 'clsx'
import { api } from '../lib/api'
import { datum, euro, leeg, weergaveNaam } from '../lib/formaat'
import ContactHeader, { contactUit, klantBody, KopChip } from '../ContactHeader'
import type { Klant, MedewerkerKeuze, Offerte, Onderdeel, OnderdeelStatus, PlanningsItemRij, ProductieData, WerkbonRij } from '../lib/types'
import { faseTekst } from './Planning'
import { werkbonTitel } from './Veld'
import { Badge, Invoer, Knop, Melding, Modaal, PaginaKop, Paneel, PlusKnop, PotloodKnop, Selecteer, Selectievak, Th, Td, VuilbakKnop, rijKlik, statusTekst } from '../ui'
import ProductieTab from './dossier/ProductieTab'
import GlobaalOverzichtTab from './dossier/GlobaalOverzichtTab'
import VoorstelDetail from './facturatie/VoorstelDetail'
import { soortTekst } from './facturatie/gedeeld'

interface ProjectKort { id: string; nummer?: number; naam?: string; volgnummer: number; werfadres: string; status: string
  subprojecten?: { id: string; naam: string }[] }
interface DossierShell { dossier: { id: string; nummer: number; klant: Klant; opdrachtgeverKlantId?: string | null }; projecten: ProjectKort[]; opdrachtgever?: Klant | null }
// Offertes, orders en facturen van alle projecten samen (Tom 6 dec): het dossier is
// de map van de klant, de data blijft per project, dit is de weergave erover.
interface DossierFinancieel {
  projecten: { id: string; nummer?: number; naam?: string; volgnummer: number }[]
  offertes: { id: string; nummer: string; versieOfferte: number; soort: string; status: string; offerteDatum: string
    geldigTot: string; totaalExclBtw: number; projectId?: string; leadId?: string }[]
  orders: { id: string; offerteId: string; datumGoedkeuring: string; status: string }[]
  facturen: { id: string; soort: 'eind' | 'voorschot'; status: string; totaalExclBtw: number; totaalInclBtw: number
    exactNummer?: string; aangemaaktOp: string; gefactureerdOp?: string; projectId: string }[]
}
interface Dossier {
  project: { id: string; nummer?: number; dossierId: string; naam?: string; werfadres: string; omschrijving?: string; status: string; garantieMaanden: number; klant: Klant; factuurAan?: 'eindklant' | 'opdrachtgever' }
  offertes: Offerte[]
  order?: { id: string; datumGoedkeuring: string; status: string }
  communicatie: { id: string; onderwerp: string; verzondenOp: string; status: string }[]
  contactmomenten: { id: string; type: string; datum: string; notitie?: string }[]
  // De lead waaruit het project ontstond (TS-06 sectie 9.7).
  leadId?: string
}

export default function DossierDetail() {
  const { projectId } = useParams({ from: '/app/dossiers/$projectId' })
  const navigeer = useNavigate()
  const qc = useQueryClient()
  const [tab, zetTab] = useState<'globaal' | 'overzicht' | 'productie' | 'offertes' | 'facturatie' | 'communicatie'>('globaal')
  const [openFactuur, zetOpenFactuur] = useState<string | null>(null)
  // Gekozen subproject in de projectenlijst links (filtert de samenstelling).
  const [subFilter, zetSubFilter] = useState('')
  const { data } = useQuery({ queryKey: ['dossier', projectId], queryFn: () => api.get<Dossier>(`/projecten/${projectId}`) })
  const { data: mij } = useQuery({ queryKey: ['mij'], queryFn: () => api.get<{ rollen: string[] }>('/medewerkers/mij'), staleTime: 5 * 60 * 1000 })
  const isBeheerder = mij?.rollen.includes('beheerder') ?? false
  const [verwijderOpen, zetVerwijderOpen] = useState(false)
  const verwijderDossier = useMutation({
    mutationFn: () => api.del(`/projecten/${projectId}`),
    onSuccess: () => { qc.invalidateQueries({ queryKey: ['dossiers'] }); navigeer({ to: '/dossiers' }) },
    onError: () => zetVerwijderOpen(false)
  })
  const { data: planning } = useQuery({
    queryKey: ['dossier-planning', projectId],
    queryFn: () => api.get<PlanningsItemRij[]>(`/projecten/${projectId}/planning`)
  })
  const { data: werkbonnen } = useQuery({
    queryKey: ['dossier-werkbonnen', projectId],
    queryFn: () => api.get<WerkbonRij[]>(`/projecten/${projectId}/werkbonnen`)
  })
  const { data: medewerkerKeuzes } = useQuery({
    queryKey: ['medewerker-overzicht'],
    queryFn: () => api.get<MedewerkerKeuze[]>('/medewerkers/overzicht'), staleTime: 5 * 60 * 1000
  })
  const [bonOpen, zetBonOpen] = useState(false)
  const [bonVorm, zetBonVorm] = useState({ type: 'plaatsing', plaatserId: '', uitvoeringsdatum: '' })
  const [bonFout, zetBonFout] = useState<string>()
  const maakBon = useMutation({
    mutationFn: () => api.post<{ id: string }>('/werkbonnen', {
      projectId, type: bonVorm.type,
      plaatserId: bonVorm.plaatserId || null,
      uitvoeringsdatum: bonVorm.uitvoeringsdatum || null
    }),
    // Na het aanmaken meteen door naar het invulscherm, dat is de volgende stap.
    onSuccess: bon => {
      qc.invalidateQueries({ queryKey: ['dossier-werkbonnen', projectId] })
      zetBonOpen(false)
      zetBonFout(undefined)
      navigeer({ to: '/veld', search: { bon: bon.id } })
    },
    // Zonder dit bleef het venster gewoon staan bij een fout en leek er niets te gebeuren.
    onError: f => zetBonFout(f instanceof Error ? f.message : 'Er ging iets mis.')
  })
  // Prijsraming (nog zonder plaatsbezoek) of meteen een offerte na opmeting.
  const maakOfferte = useMutation({
    mutationFn: (soort: 'prijsraming' | 'offerte' = 'offerte') =>
      api.post<Offerte>(`/projecten/${projectId}/offertes`, { taal: null, soort }),
    onSuccess: o => { qc.invalidateQueries({ queryKey: ['dossier', projectId] }); navigeer({ to: '/offertes/$offerteId', params: { offerteId: o.id }, search: { bewerk: true } }) }
  })

  // Contactmoment rechtstreeks vanaf het dossier loggen (zelfde record als op de klantfiche).
  const [momentOpen, zetMomentOpen] = useState(false)
  const [momentVorm, zetMomentVorm] = useState({ type: 'telefoon', notitie: '' })
  const logMoment = useMutation({
    mutationFn: () => api.post(`/klanten/${data!.project.klant.id}/contactmomenten`, {
      projectId, type: momentVorm.type, notitie: momentVorm.notitie || null
    }),
    onSuccess: () => { qc.invalidateQueries({ queryKey: ['dossier', projectId] }); zetMomentOpen(false) }
  })

  // SSOT: de klant is 1 record; hier bewerken werkt overal door (klantenlijst, fiche, offerte).
  const [klantFout, zetKlantFout] = useState<string>()
  const [klantOpen, zetKlantOpen] = useState(false)
  const [klantVorm, zetKlantVorm] = useState<{ type: string; voornaam: string; naam: string; bedrijfsnaam: string; btwNummer: string
    straat: string; postcode: string; gemeente: string; email: string; telefoon: string } | null>(null)
  function openKlantBewerk() {
    const k = data!.project.klant
    zetKlantVorm({
      type: k.type, voornaam: k.voornaam ?? '', naam: k.naam, bedrijfsnaam: k.bedrijfsnaam ?? '', btwNummer: k.btwNummer ?? '',
      straat: k.straat ?? '', postcode: k.postcode ?? '', gemeente: k.gemeente ?? '', email: k.email ?? '', telefoon: k.telefoon ?? ''
    })
    zetKlantFout(undefined); zetKlantOpen(true)
  }
  const bewaarKlant = useMutation({
    mutationFn: () => api.patch(`/klanten/${data!.project.klant.id}`, {
      ...klantVorm, voornaam: klantVorm!.voornaam || null,
      bedrijfsnaam: klantVorm!.type === 'bedrijf' ? (klantVorm!.bedrijfsnaam || null) : null,
      btwNummer: klantVorm!.type === 'bedrijf' ? (klantVorm!.btwNummer || null) : null,
      straat: klantVorm!.straat || null, postcode: klantVorm!.postcode || null, gemeente: klantVorm!.gemeente || null,
      email: klantVorm!.email || null, telefoon: klantVorm!.telefoon || null,
      communicatietaal: data!.project.klant.communicatietaal, communicatievoorkeur: null
    }),
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ['dossier', projectId] })
      qc.invalidateQueries({ queryKey: ['klanten'] })
      zetKlantOpen(false)
    },
    onError: f => zetKlantFout((f as Error).message)
  })
  // Het dossier met al zijn projecten, voor het linkerpaneel (migratie 0054).
  const dossierId = data?.project.dossierId
  const { data: shell } = useQuery({
    queryKey: ['dossier-shell', dossierId],
    queryFn: () => api.get<DossierShell>(`/dossiers/${dossierId}`),
    enabled: !!dossierId
  })
  const dossierProjecten = shell?.projecten ?? []
  const { data: fin } = useQuery({
    queryKey: ['dossier-financieel', dossierId],
    queryFn: () => api.get<DossierFinancieel>(`/dossiers/${dossierId}/financieel`),
    enabled: !!dossierId
  })
  const maakProject = useMutation({
    mutationFn: () => api.post<{ id: string }>('/projecten', { dossierId, werfadres: '' }),
    onSuccess: p => { qc.invalidateQueries({ queryKey: ['dossier-shell', dossierId] }); navigeer({ to: '/dossiers/$projectId', params: { projectId: p.id } }) }
  })
  const [hernoemId, zetHernoemId] = useState<string | null>(null)
  const [hernoemNaam, zetHernoemNaam] = useState('')
  const hernoemProject = useMutation({
    mutationFn: (p: { id: string; naam: string }) => api.patch(`/projecten/${p.id}`, { naam: p.naam }),
    // Ook de projectkop rechts verversen, anders blijft daar de oude naam staan.
    onSuccess: () => { qc.invalidateQueries({ queryKey: ['dossier-shell', dossierId] }); qc.invalidateQueries({ queryKey: ['dossier', projectId] }); zetHernoemId(null) }
  })
  // Naam en werfadres van het project zelf bewerken (werfadres per project, Tom 28 nov).
  const [projBewerk, zetProjBewerk] = useState<null | { naam: string; werfadres: string }>(null)
  const bewerkProject = useMutation({
    mutationFn: () => api.patch(`/projecten/${projectId}`, { naam: projBewerk!.naam, werfadres: projBewerk!.werfadres }),
    onSuccess: () => { qc.invalidateQueries({ queryKey: ['dossier', projectId] }); qc.invalidateQueries({ queryKey: ['dossier-shell', dossierId] }); zetProjBewerk(null) }
  })
  if (!data) return null
  const { project, offertes, order, communicatie, contactmomenten } = data
  // Klant en planning en Productie zijn hier bewust verborgen (Tom 28 nov); de
  // code blijft staan omdat we die velden later nog nodig hebben.
  // Vier tabbladen op dossierniveau (Tom 6 dec): Projecten toont links de projecten
  // met hun subprojecten en rechts de samenstelling; de andere drie gaan over het hele dossier.
  const tabs = [
    ['globaal', 'Projecten'],
    ['communicatie', 'Communicatie'],
    ['offertes', `Offertes (${fin?.offertes.length ?? offertes.length})`],
    ['facturatie', `Facturatie (${fin?.facturen.length ?? 0})`]
  ] as const
  const projectNaam = (id?: string) => {
    const p = fin?.projecten.find(x => x.id === id)
    return p ? (p.naam || `Project ${p.volgnummer}`) : 'Op de lead'
  }
  const magBoekhouden = (mij?.rollen ?? []).some(r => ['boekhouding', 'beheerder'].includes(r))
  return (
    <>
      {/* Geen paginatitel en geen knoppen Verwijderen en Offerte bovenaan meer: de contactkop
          toont de klant, offertes staan in het tabblad Offertes (Tom 6 dec). Een project
          verwijderen kan nog in Project bewerken (beheerder). */}
      <div className="h-2" />
      <Modaal open={verwijderOpen} titel="Project verwijderen?" onSluit={() => zetVerwijderOpen(false)}>
        <p className="text-sm text-inkt-body">Dit verwijdert project {project.naam || ''} van {weergaveNaam(project.klant)} uit de werking. De audit trail bewaart de historiek.</p>
        <div className="mt-6 flex justify-end gap-2">
          <Knop type="button" variant="ghost" onClick={() => zetVerwijderOpen(false)}>Annuleren</Knop>
          <Knop variant="destructief" disabled={verwijderDossier.isPending} onClick={() => verwijderDossier.mutate()}>{verwijderDossier.isPending ? 'Bezig…' : 'Verwijderen'}</Knop>
        </div>
      </Modaal>
      {/* Dezelfde contactkop als op de lead en de klantfiche; bewerken past de klant overal aan (SSOT). */}
      <ContactHeader gegevens={contactUit(project.klant)} bewerkbaar
        onBewaar={async g => {
          try {
            await api.patch(`/klanten/${project.klant.id}`, klantBody(g, project.klant.communicatietaal))
            await qc.invalidateQueries()
          } catch (f) { zetKlantFout((f as Error).message); throw f }
        }}
        links={<>
          <KopChip>{shell?.dossier.nummer ? `Dossier ${shell.dossier.nummer}` : 'Dossier'}</KopChip>
          <span>{project.klant.type === 'bedrijf' ? 'Bedrijf' : 'Particulier'}</span>
        </>} />
      {klantFout && <div className="mb-4"><Melding soort="fout">{klantFout}</Melding></div>}
      {/* Opdrachtgever die bestelt voor deze eindklant (migratie 0064). */}
      {shell && <OpdrachtgeverKop dossierId={shell.dossier.id} eindklantId={shell.dossier.klant.id} opdrachtgever={shell.opdrachtgever ?? null} />}
      <div className="mb-5 flex gap-1 border-b border-inkt/10">
        {tabs.map(([sleutel, tekst]) => (
          <button key={sleutel} onClick={() => zetTab(sleutel)}
            className={clsx('focusring px-4 py-2 text-sm font-semibold',
              tab === sleutel ? 'border-b-2 border-bronze-500 text-inkt' : 'text-inkt-muted hover:text-inkt')}>
            {tekst}
          </button>
        ))}
      </div>
      {/* Minstens een schermhoogte, zodat een korter tabblad (Communicatie) de pagina
          niet laat terugspringen naar boven (Tom 6 dec). */}
      <div className="flex min-h-[100vh] items-start gap-6">
        {tab === 'globaal' && <aside className="w-72 flex-none">
          <div className="rounded-card border border-inkt/[.07] bg-vlak-surface shadow-sm">
            <header className="flex items-center justify-between border-b border-inkt/[.07] px-4 py-3">
              <h2 className="font-sans text-base font-semibold text-inkt">Projecten</h2>
              <PlusKnop onClick={() => maakProject.mutate()} label="Project toevoegen" />
            </header>
            <ul className="p-2">
              {dossierProjecten.map(p => (
                <li key={p.id}>
                  {hernoemId === p.id ? (
                    <input autoFocus value={hernoemNaam}
                      onChange={e => zetHernoemNaam(e.target.value)}
                      onBlur={() => hernoemNaam.trim() ? hernoemProject.mutate({ id: p.id, naam: hernoemNaam.trim() }) : zetHernoemId(null)}
                      onKeyDown={e => { if (e.key === 'Enter') (e.target as HTMLInputElement).blur(); if (e.key === 'Escape') zetHernoemId(null) }}
                      className="focusring h-8 w-full rounded-control border border-inkt/15 bg-vlak-surface px-2 text-sm" />
                  ) : (
                    <div className={clsx('group flex items-center justify-between gap-1 rounded-control px-2',
                      p.id === projectId ? 'bg-bronze-500/10' : 'hover:bg-bronze-500/[.06]')}>
                      <button type="button" onClick={() => { zetSubFilter(''); navigeer({ to: '/dossiers/$projectId', params: { projectId: p.id } }) }}
                        className={clsx('focusring flex-1 truncate py-1.5 text-left text-sm font-semibold',
                          p.id === projectId ? 'text-bronze-600' : 'text-inkt-body')}>
                        {p.naam || `Project ${p.volgnummer}`}
                      </button>
                      <span className="flex-none whitespace-nowrap"><Badge status={p.status} /></span>
                      <PotloodKnop onClick={() => { zetHernoemId(p.id); zetHernoemNaam(p.naam || `Project ${p.volgnummer}`) }} label="Project hernoemen" />
                    </div>
                  )}
                  {/* Subprojecten onder hun project. */}
                  {!!p.subprojecten?.length && (
                    <ul className="mb-1 ml-3 border-l border-inkt/10 pl-2">
                      {p.subprojecten.map(sp => {
                        const actief = p.id === projectId && subFilter === `s:${sp.id}`
                        return (
                          <li key={sp.id}>
                            <button type="button"
                              onClick={() => { zetSubFilter(`s:${sp.id}`); if (p.id !== projectId) navigeer({ to: '/dossiers/$projectId', params: { projectId: p.id } }) }}
                              className={clsx('focusring w-full truncate rounded-control px-2 py-1 text-left text-[13px]',
                                actief ? 'bg-bronze-500/10 font-semibold text-bronze-600' : 'text-inkt-muted hover:bg-bronze-500/[.06]')}>
                              {sp.naam}</button>
                          </li>
                        )
                      })}
                    </ul>
                  )}
                </li>
              ))}
            </ul>
          </div>
        </aside>}
        <div className="min-w-0 flex-1">
          {tab === 'globaal' && <div className="mb-3 flex items-baseline gap-2">
            <span className="text-lg font-semibold text-inkt">{project.naam || 'Project'}</span>
            {project.werfadres && <span className="text-sm text-inkt-muted">· {project.werfadres}</span>}
            <PotloodKnop label="Project bewerken" onClick={() => zetProjBewerk({ naam: project.naam ?? '', werfadres: project.werfadres ?? '' })} />
            {shell?.opdrachtgever && <FactuurAanKeuze projectId={projectId} waarde={project.factuurAan ?? 'eindklant'} />}
          </div>}
      {tab === 'overzicht' && (
        <div className="grid grid-cols-2 gap-6">
          <Paneel titel="Klantgegevens" actie={<PotloodKnop onClick={openKlantBewerk} />}>
            <dl className="space-y-2 text-sm">
              <div className="flex justify-between"><dt className="text-inkt-muted">Type</dt><dd>{project.klant.type === 'bedrijf' ? 'Bedrijf' : 'Particulier'}</dd></div>
              {project.klant.bedrijfsnaam && <div className="flex justify-between"><dt className="text-inkt-muted">Bedrijfsnaam</dt><dd className="font-semibold">{project.klant.bedrijfsnaam}</dd></div>}
              <div className="flex justify-between"><dt className="text-inkt-muted">Voornaam</dt><dd>{leeg(project.klant.voornaam)}</dd></div>
              <div className="flex justify-between"><dt className="text-inkt-muted">Naam</dt><dd className="font-semibold">{leeg(project.klant.naam)}</dd></div>
              <div className="flex justify-between"><dt className="text-inkt-muted">Adres</dt><dd>{leeg([project.klant.straat, project.klant.postcode, project.klant.gemeente].filter(Boolean).join(', '))}</dd></div>
              <div className="flex justify-between"><dt className="text-inkt-muted">Email</dt><dd>{leeg(project.klant.email)}</dd></div>
              <div className="flex justify-between"><dt className="text-inkt-muted">Telefoon</dt><dd>{leeg(project.klant.telefoon)}</dd></div>
              {project.klant.btwNummer && <div className="flex justify-between"><dt className="text-inkt-muted">Btw</dt><dd>{project.klant.btwNummer}</dd></div>}
            </dl>
          </Paneel>
          <Paneel titel="Contactmomenten" actie={
            <Knop variant="secundair" className="h-8 px-3 text-xs"
              onClick={() => { zetMomentVorm({ type: 'telefoon', notitie: '' }); zetMomentOpen(true) }}>Loggen</Knop>}>
            {contactmomenten.length === 0 ? <p className="text-sm text-inkt-muted">Nog geen contactmomenten.</p> : (
              <ul className="space-y-2 text-sm">
                {contactmomenten.map(c => (
                  <li key={c.id} className="flex justify-between gap-4">
                    <span className="text-inkt-body">{c.type} · {leeg(c.notitie)}</span>
                    <span className="whitespace-nowrap text-inkt-muted">{datum(c.datum)}</span>
                  </li>
                ))}
              </ul>
            )}
          </Paneel>
          <Paneel titel="Dossier" className="col-span-2">
            <dl className="mb-3 grid grid-cols-3 gap-x-8 gap-y-2 text-sm">
              <div className="flex justify-between"><dt className="text-inkt-muted">Werfadres</dt><dd className="font-semibold">{leeg(project.werfadres)}</dd></div>
              <div className="flex justify-between"><dt className="text-inkt-muted">Status</dt><dd><Badge status={project.status} /></dd></div>
              <div className="flex justify-between"><dt className="text-inkt-muted">Garantie</dt><dd>{project.garantieMaanden} maanden</dd></div>
            </dl>
            <div className="border-t border-inkt/[.06] pt-2.5">
              <div className="mb-1 text-[11px] font-bold uppercase tracking-[0.14em] text-inkt-muted">Omschrijving</div>
              <p className="text-sm text-inkt-body">{leeg(project.omschrijving)}</p>
            </div>
          </Paneel>

          <Paneel titel="Werkbonnen" className="col-span-2"
            actie={<Knop variant="secundair" className="h-8 px-3 text-xs"
              onClick={() => { zetBonVorm({ type: 'plaatsing', plaatserId: '', uitvoeringsdatum: '' }); zetBonOpen(true) }}>
              Werkbon aanmaken</Knop>}>
            {(werkbonnen ?? []).length === 0 ? (
              <p className="text-sm text-inkt-muted">Nog geen werkbonnen. De planner maakt ze hier aan; de plaatser vult ze in op de pagina Veld.</p>
            ) : (
              <ul className="space-y-2 text-sm">
                {werkbonnen!.map(b => (
                  <li key={b.id} className="flex items-center justify-between gap-4">
                    <span className="font-medium">{werkbonTitel(b)} · {b.plaatser}</span>
                    <span className="flex items-center gap-3">
                      <Badge status={b.status} />
                      <span className="whitespace-nowrap text-inkt-muted">{datum(b.uitvoeringsdatum)}</span>
                      {/* De bon invullen gebeurt op de pagina Veld. Vanuit het dossier
                          openen wij ze rechtstreeks, ook wanneer een ander de plaatser is. */}
                      <Link to="/veld" search={{ bon: b.id }}
                        className="focusring text-xs font-semibold text-bronze-600 hover:underline">Invullen</Link>
                      <button type="button" onClick={() => api.download(`/werkbonnen/${b.id}/pdf`)}
                        className="focusring text-xs font-semibold text-bronze-600 hover:underline">PDF</button>
                    </span>
                  </li>
                ))}
              </ul>
            )}
          </Paneel>

          <Paneel titel="Planning" className="col-span-2"
            actie={<Link to="/planning" className="focusring text-xs font-semibold text-bronze-600 hover:underline">Open planning</Link>}>
            {(planning ?? []).length === 0 ? (
              <p className="text-sm text-inkt-muted">Nog geen fases ingepland. De planner plant in via de pagina Planning.</p>
            ) : (
              <ul className="space-y-2 text-sm">
                {planning!.map(item => (
                  <li key={item.id} className="flex items-center justify-between gap-4">
                    <span className="font-medium">{faseTekst[item.fase]} · {item.toegewezene}</span>
                    <span className="flex items-center gap-3">
                      <Badge status={item.status} />
                      <span className="whitespace-nowrap text-inkt-muted">{datum(item.geplandeDatum)}</span>
                    </span>
                  </li>
                ))}
              </ul>
            )}
          </Paneel>
        </div>
      )}

      {tab === 'globaal' && <GlobaalOverzichtTab projectId={projectId} projectNaam={project.naam || 'Project'}
        filter={subFilter} zetFilter={zetSubFilter}
        onHernoem={() => zetProjBewerk({ naam: project.naam ?? '', werfadres: project.werfadres ?? '' })} />}

      {tab === 'productie' && <ProductieTab projectId={projectId} />}

      {tab === 'offertes' && (
        <>
          <p className="mb-3 text-sm text-inkt-muted">Alle ramingen en offertes van dit dossier, over alle projecten heen.</p>
          <table className="w-full border-separate border-spacing-0">
            <thead><tr><Th>Nummer</Th><Th>Project</Th><Th>Soort</Th><Th>Datum</Th><Th>Status</Th><Th>Order</Th><Th rechts>Totaal excl.</Th></tr></thead>
            <tbody>
              {(fin?.offertes ?? []).map(o => {
                const ord = fin?.orders.find(x => x.offerteId === o.id)
                return (
                  <tr key={o.id} className={rijKlik}
                    onClick={() => navigeer({ to: '/offertes/$offerteId', params: { offerteId: o.id } })}>
                    <Td className="font-semibold">{o.nummer} <span className="font-normal text-inkt-muted">v{o.versieOfferte}</span></Td>
                    <Td>{projectNaam(o.projectId)}</Td>
                    <Td>{o.soort === 'prijsraming' ? 'Prijsraming' : 'Offerte'}</Td>
                    <Td className="whitespace-nowrap">{datum(o.offerteDatum)}</Td>
                    <Td><Badge status={o.status} /></Td>
                    <Td className="whitespace-nowrap">{ord ? <>{datum(ord.datumGoedkeuring)} · <Badge status={ord.status} /></> : leeg(null)}</Td>
                    <Td rechts>{euro(o.totaalExclBtw)}</Td>
                  </tr>
                )
              })}
              {fin && !fin.offertes.length && <tr><Td className="text-inkt-muted">Nog geen offertes in dit dossier.</Td></tr>}
            </tbody>
          </table>
        </>
      )}

      {tab === 'facturatie' && (
        <>
          <p className="mb-3 text-sm text-inkt-muted">Alle factuurvoorstellen van dit dossier, over alle projecten heen.</p>
          <table className="w-full border-separate border-spacing-0">
            <thead><tr><Th>Soort</Th><Th>Project</Th><Th>Aangemaakt</Th><Th>Status</Th><Th>Exact</Th><Th rechts>Excl. btw</Th><Th rechts>Incl. btw</Th></tr></thead>
            <tbody>
              {(fin?.facturen ?? []).map(f => (
                <tr key={f.id} className={rijKlik} onClick={() => zetOpenFactuur(f.id)}>
                  <Td className="font-semibold">{soortTekst[f.soort]}</Td>
                  <Td>{projectNaam(f.projectId)}</Td>
                  <Td className="whitespace-nowrap">{datum(f.aangemaaktOp)}</Td>
                  <Td><Badge status={f.status} /></Td>
                  <Td>{leeg(f.exactNummer)}</Td>
                  <Td rechts>{euro(f.totaalExclBtw)}</Td>
                  <Td rechts>{euro(f.totaalInclBtw)}</Td>
                </tr>
              ))}
              {fin && !fin.facturen.length && <tr><Td className="text-inkt-muted">Nog geen factuurvoorstellen in dit dossier.</Td></tr>}
            </tbody>
          </table>
          {openFactuur && <VoorstelDetail id={openFactuur} magBoekhouden={magBoekhouden}
            onSluit={() => zetOpenFactuur(null)}
            onWijzig={() => qc.invalidateQueries({ queryKey: ['dossier-financieel', dossierId] })} />}
        </>
      )}

      {tab === 'communicatie' && (
        <Paneel titel="Verzonden communicatie">
          {communicatie.length === 0 ? <p className="text-sm text-inkt-muted">Nog geen communicatie bij dit dossier.</p> : (
            <ul className="space-y-2 text-sm">
              {communicatie.map(c => (
                <li key={c.id} className="flex justify-between gap-4">
                  <span>{c.onderwerp}</span>
                  <span className="whitespace-nowrap text-inkt-muted">{datum(c.verzondenOp)}</span>
                </li>
              ))}
            </ul>
          )}
        </Paneel>
      )}
        </div>
      </div>

      <Modaal open={bonOpen} titel="Werkbon aanmaken" onSluit={() => { zetBonOpen(false); zetBonFout(undefined) }}>
        <form className="space-y-4" onSubmit={e => { e.preventDefault(); zetBonFout(undefined); maakBon.mutate() }}>
          {bonFout && <Melding soort="fout">{bonFout}</Melding>}
          <div className="grid grid-cols-2 gap-4">
            <Selecteer label="Type" value={bonVorm.type} onChange={e => zetBonVorm({ ...bonVorm, type: e.target.value })}>
              <option value="plaatsing">Plaatsing (nummer loopt automatisch op)</option>
              <option value="automatisatie">Automatisatie</option>
              <option value="onderhoud">Onderhoud</option>
              <option value="herstelling">Herstelling</option>
            </Selecteer>
            <Invoer label="Uitvoeringsdatum" optioneel type="date" value={bonVorm.uitvoeringsdatum}
              onChange={e => zetBonVorm({ ...bonVorm, uitvoeringsdatum: e.target.value })} />
          </div>
          <Selecteer label="Plaatser" value={bonVorm.plaatserId} onChange={e => zetBonVorm({ ...bonVorm, plaatserId: e.target.value })} required>
            <option value="">Kies een plaatser…</option>
            {medewerkerKeuzes?.map(m => <option key={m.id} value={m.id}>{m.naam}</option>)}
          </Selecteer>
          <div className="flex justify-end gap-2">
            <Knop type="button" variant="ghost" onClick={() => zetBonOpen(false)}>Annuleren</Knop>
            <Knop variant="primair" disabled={maakBon.isPending || !bonVorm.plaatserId}>
              {maakBon.isPending ? 'Bezig…' : 'Aanmaken'}</Knop>
          </div>
        </form>
      </Modaal>

      <Modaal open={momentOpen} titel="Contactmoment loggen" onSluit={() => zetMomentOpen(false)}>
        <form className="space-y-4" onSubmit={e => { e.preventDefault(); logMoment.mutate() }}>
          <Selecteer label="Type" value={momentVorm.type} onChange={e => zetMomentVorm({ ...momentVorm, type: e.target.value })}>
            <option value="telefoon">Telefoon</option>
            <option value="email">Email</option>
            <option value="bezoek">Bezoek</option>
            <option value="showroom">Showroom</option>
            <option value="andere">Andere</option>
          </Selecteer>
          <Invoer label="Notitie" optioneel placeholder="Kort verslag van het contact"
            value={momentVorm.notitie} onChange={e => zetMomentVorm({ ...momentVorm, notitie: e.target.value })} />
          <div className="flex justify-end gap-2">
            <Knop type="button" variant="ghost" onClick={() => zetMomentOpen(false)}>Annuleren</Knop>
            <Knop variant="primair" disabled={logMoment.isPending}>{logMoment.isPending ? 'Bezig…' : 'Loggen'}</Knop>
          </div>
        </form>
      </Modaal>

      <Modaal open={!!projBewerk} titel="Project bewerken" onSluit={() => zetProjBewerk(null)}>
        {projBewerk && (
          <form className="space-y-4" onSubmit={e => { e.preventDefault(); bewerkProject.mutate() }}>
            <Invoer label="Naam" value={projBewerk.naam} onChange={e => zetProjBewerk({ ...projBewerk, naam: e.target.value })} required />
            <Invoer label="Werfadres" optioneel value={projBewerk.werfadres} onChange={e => zetProjBewerk({ ...projBewerk, werfadres: e.target.value })} />
            <div className="flex items-center justify-end gap-2">
              {isBeheerder && <Knop type="button" variant="ghost" className="mr-auto text-corten-600"
                onClick={() => { zetProjBewerk(null); zetVerwijderOpen(true) }}>Project verwijderen</Knop>}
              <Knop type="button" variant="ghost" onClick={() => zetProjBewerk(null)}>Annuleren</Knop>
              <Knop variant="primair" disabled={bewerkProject.isPending || !projBewerk.naam.trim()}>{bewerkProject.isPending ? 'Bezig…' : 'Opslaan'}</Knop>
            </div>
          </form>
        )}
      </Modaal>

      <Modaal open={klantOpen} titel="Klantgegevens bewerken" onSluit={() => zetKlantOpen(false)}>
        {klantVorm && (
          <form className="space-y-4" onSubmit={e => { e.preventDefault(); bewaarKlant.mutate() }}>
            {klantFout && <Melding soort="fout">{klantFout}</Melding>}
            <Selecteer label="Type" value={klantVorm.type} onChange={e => zetKlantVorm({ ...klantVorm, type: e.target.value })}>
              <option value="particulier">Particulier</option>
              <option value="bedrijf">Bedrijf</option>
            </Selecteer>
            {klantVorm.type === 'bedrijf' && (
              <div className="grid grid-cols-2 gap-4">
                <Invoer label="Bedrijfsnaam" value={klantVorm.bedrijfsnaam} onChange={e => zetKlantVorm({ ...klantVorm, bedrijfsnaam: e.target.value })} required />
                <Invoer label="Btw nummer" value={klantVorm.btwNummer} onChange={e => zetKlantVorm({ ...klantVorm, btwNummer: e.target.value })} required />
              </div>
            )}
            <div className="grid grid-cols-2 gap-4">
              <Invoer label="Voornaam" optioneel value={klantVorm.voornaam} onChange={e => zetKlantVorm({ ...klantVorm, voornaam: e.target.value })} />
              <Invoer label="Naam" value={klantVorm.naam} onChange={e => zetKlantVorm({ ...klantVorm, naam: e.target.value })} required />
            </div>
            <Invoer label="Straat en huisnummer" optioneel value={klantVorm.straat} onChange={e => zetKlantVorm({ ...klantVorm, straat: e.target.value })} />
            <div className="grid grid-cols-2 gap-4">
              <Invoer label="Postcode" optioneel value={klantVorm.postcode} onChange={e => zetKlantVorm({ ...klantVorm, postcode: e.target.value })} />
              <Invoer label="Stad of gemeente" optioneel value={klantVorm.gemeente} onChange={e => zetKlantVorm({ ...klantVorm, gemeente: e.target.value })} />
            </div>
            <div className="grid grid-cols-2 gap-4">
              <Invoer label="Email" optioneel type="email" value={klantVorm.email} onChange={e => zetKlantVorm({ ...klantVorm, email: e.target.value })} />
              <Invoer label="Telefoon" optioneel value={klantVorm.telefoon} onChange={e => zetKlantVorm({ ...klantVorm, telefoon: e.target.value })} />
            </div>
            <div className="flex justify-end gap-2">
              <Knop type="button" variant="ghost" onClick={() => zetKlantOpen(false)}>Annuleren</Knop>
              <Knop variant="primair" disabled={bewaarKlant.isPending || !klantVorm.naam.trim()}>
                {bewaarKlant.isPending ? 'Bezig…' : 'Opslaan'}</Knop>
            </div>
          </form>
        )}
      </Modaal>
    </>
  )
}

/* Opdrachtgever van het dossier (Tom 6 dec, migratie 0064): een klant (firma of natuurlijk
   persoon) die bestelt voor de eindklant. Zelfde kop als de eindklant, bewerken gaat naar
   die klant (SSOT). Zonder opdrachtgever: een gestippelde knop om er een te kiezen of te maken. */
function OpdrachtgeverKop({ dossierId, eindklantId, opdrachtgever }: { dossierId: string; eindklantId: string; opdrachtgever: Klant | null }) {
  const qc = useQueryClient()
  const navigeer = useNavigate()
  const [kiesOpen, zetKiesOpen] = useState(false)
  const [term, zetTerm] = useState('')
  const [nieuw, zetNieuw] = useState<null | { type: 'particulier' | 'bedrijf'; voornaam: string; naam: string; bedrijfsnaam: string; email: string; telefoon: string }>(null)
  const [fout, zetFout] = useState('')
  const { data: klanten } = useQuery({
    queryKey: ['opdrachtgever-zoek', term],
    queryFn: () => api.get<Klant[]>(`/klanten?${new URLSearchParams(term ? { zoek: term } : {})}`),
    enabled: kiesOpen && !nieuw
  })
  const zet = useMutation({
    mutationFn: (klantId: string | null) => api.put(`/dossiers/${dossierId}/opdrachtgever`, { klantId }),
    onSuccess: () => { qc.invalidateQueries(); zetKiesOpen(false); zetNieuw(null); zetTerm('') },
    onError: (f: Error) => zetFout(f.message)
  })
  const maak = useMutation({
    mutationFn: async () => {
      const v = nieuw!
      const k = await api.post<Klant>('/klanten', {
        type: v.type, naam: v.naam, voornaam: v.voornaam || null, bedrijfsnaam: v.type === 'bedrijf' ? v.bedrijfsnaam || null : null,
        btwNummer: null, straat: null, postcode: null, gemeente: null, email: v.email || null, telefoon: v.telefoon || null,
        communicatietaal: 'nl', communicatievoorkeur: null
      })
      await api.put(`/dossiers/${dossierId}/opdrachtgever`, { klantId: k.id })
    },
    onSuccess: () => { qc.invalidateQueries(); zetKiesOpen(false); zetNieuw(null) },
    onError: (f: Error) => zetFout(f.message)
  })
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
            <button type="button" onClick={() => zet.mutate(null)}
              className="text-xs font-semibold text-[#CFC6AD] underline-offset-2 hover:underline">Loskoppelen</button>
          </>} />
      ) : (
        <button type="button" onClick={() => { zetFout(''); zetKiesOpen(true) }}
          className="focusring mb-6 flex w-full items-center justify-center gap-1 rounded-card border border-dashed border-inkt/25 py-3 text-sm font-semibold text-inkt-muted hover:border-bronze-500 hover:text-bronze-600">
          + Opdrachtgever (aannemer, architect, syndicus …)</button>
      )}
      <Modaal open={kiesOpen} titel="Opdrachtgever kiezen" onSluit={() => { zetKiesOpen(false); zetNieuw(null) }}>
        {fout && <div className="mb-3"><Melding soort="fout">{fout}</Melding></div>}
        {!nieuw ? (
          <div className="space-y-3">
            <Invoer label="Zoek een bestaande klant" value={term} onChange={e => zetTerm(e.target.value)} autoFocus />
            <ul className="max-h-72 divide-y divide-inkt/[.06] overflow-y-auto">
              {(klanten ?? []).filter(k => k.id !== eindklantId).slice(0, 20).map(k => (
                <li key={k.id}>
                  <button type="button" onClick={() => zet.mutate(k.id)} disabled={zet.isPending}
                    className="focusring flex w-full items-baseline justify-between gap-3 px-2 py-2 text-left text-sm hover:bg-bronze-500/10">
                    <span className="font-semibold text-inkt">{weergaveNaam(k)}</span>
                    <span className="text-xs text-inkt-muted">{[k.gemeente, k.email].filter(Boolean).join(' · ')}</span>
                  </button>
                </li>
              ))}
            </ul>
            <div className="flex justify-between gap-2 pt-1">
              <Knop variant="secundair" onClick={() => zetNieuw({ type: 'bedrijf', voornaam: '', naam: '', bedrijfsnaam: term, email: '', telefoon: '' })}>Nieuwe opdrachtgever</Knop>
              <Knop variant="ghost" onClick={() => zetKiesOpen(false)}>Annuleren</Knop>
            </div>
          </div>
        ) : (
          <form className="space-y-3" onSubmit={e => { e.preventDefault(); maak.mutate() }}>
            <Selecteer label="Soort" value={nieuw.type} onChange={e => zetNieuw({ ...nieuw, type: e.target.value as 'particulier' | 'bedrijf' })}>
              <option value="bedrijf">Firma</option>
              <option value="particulier">Natuurlijk persoon</option>
            </Selecteer>
            {nieuw.type === 'bedrijf' && <Invoer label="Firmanaam" value={nieuw.bedrijfsnaam} onChange={e => zetNieuw({ ...nieuw, bedrijfsnaam: e.target.value })} required />}
            <div className="grid grid-cols-2 gap-3">
              <Invoer label="Voornaam" optioneel value={nieuw.voornaam} onChange={e => zetNieuw({ ...nieuw, voornaam: e.target.value })} />
              <Invoer label="Naam" value={nieuw.naam} onChange={e => zetNieuw({ ...nieuw, naam: e.target.value })} required />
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
    </>
  )
}

/* Per project: wie krijgt de offerte en de factuur (Tom 6 dec, migratie 0064). */
function FactuurAanKeuze({ projectId, waarde }: { projectId: string; waarde: 'eindklant' | 'opdrachtgever' }) {
  const qc = useQueryClient()
  const zet = useMutation({
    mutationFn: (v: string) => api.put(`/projecten/${projectId}/factuur-aan`, { factuurAan: v }),
    onSuccess: () => qc.invalidateQueries({ queryKey: ['dossier', projectId] })
  })
  return (
    <span className="ml-auto flex items-center gap-2 text-xs text-inkt-muted">
      Offerte en factuur aan
      <span className="inline-flex overflow-hidden rounded-control border border-inkt/15">
        {(['eindklant', 'opdrachtgever'] as const).map(v => (
          <button key={v} type="button" onClick={() => zet.mutate(v)} disabled={zet.isPending}
            className={clsx('px-2.5 py-1 font-semibold', waarde === v ? 'bg-bronze-500 text-stone2-50' : 'bg-vlak-surface text-inkt-muted hover:text-inkt')}>
            {v === 'eindklant' ? 'Eindklant' : 'Opdrachtgever'}</button>
        ))}
      </span>
    </span>
  )
}
