import { useRef, useState } from 'react'
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { Link, useNavigate, useParams } from '@tanstack/react-router'
import { clsx } from 'clsx'
import { api } from '../lib/api'
import { datum, euro, leeg, weergaveNaam } from '../lib/formaat'
import ContactHeader, { contactUit, klantBody, KopChip, KopDetails } from '../ContactHeader'
import type { ContactpersoonRij } from './ContactpersonenPaneel'
import { ProjectMenu } from './dossier/ProjectActies'
import type { Klant, MedewerkerKeuze, Offerte, Signature, Onderdeel, OnderdeelStatus, PlanningsItemRij, ProductieData, WerkbonRij } from '../lib/types'
import { faseTekst } from './Planning'
import { groepeerVersies } from '../lib/offertes'
import OfferteRijActies, { SignatureLabel } from './offerte/OfferteRijActies'
import { ArrowRightLeft, ChevronDown, Pencil } from 'lucide-react'
import { werkbonTitel } from './Veld'
import { Badge, Invoer, Knop, Melding, Modaal, PaginaKop, Paneel, PlusKnop, PotloodKnop, Selecteer, Selectievak, Th, Td, VuilbakKnop, rijKlik, statusTekst } from '../ui'
import ProductieTab from './dossier/ProductieTab'
import GlobaalOverzichtTab from './dossier/GlobaalOverzichtTab'
import type { LsbType } from './dossier/lsb'
import VoorstelDetail from './facturatie/VoorstelDetail'
import { soortTekst } from './facturatie/gedeeld'
import { BtwInvoer, PostcodeInvoer, vulAan } from '../Opzoeken'

interface ProjectKort { id: string; nummer?: number; naam?: string; volgnummer: number; werfadres: string; status: string; vergrendeld?: boolean
  subprojecten?: { id: string; naam: string }[] }
interface DossierShell { dossier: { id: string; nummer: number; klant: Klant }; projecten: ProjectKort[] }
// Offertes, orders en facturen van alle projecten samen (Tom 6 dec): het dossier is
// de map van de klant, de data blijft per project, dit is de weergave erover.
interface DossierFinancieel {
  projecten: { id: string; nummer?: number; naam?: string; volgnummer: number }[]
  offertes: { id: string; nummer: string; versieOfferte: number; soort: string; status: string; offerteDatum: string
    geldigTot: string; totaalExclBtw: number; projectId?: string; leadId?: string; uitRamingId?: string | null; signature?: Signature | null }[]
  orders: { id: string; offerteId: string; datumGoedkeuring: string; status: string }[]
  facturen: { id: string; soort: 'eind' | 'voorschot'; status: string; totaalExclBtw: number; totaalInclBtw: number
    exactNummer?: string; aangemaaktOp: string; gefactureerdOp?: string; projectId: string }[]
}
interface Dossier {
  project: { id: string; nummer?: number; dossierId: string; naam?: string; volgnummer?: number; werfadres: string; omschrijving?: string; status: string; garantieMaanden: number; klant: Klant; factuurAan?: 'eindklant' | 'opdrachtgever'
    vergrendeld?: boolean; gevalideerdOp?: string | null }
  offertes: Offerte[]
  order?: { id: string; datumGoedkeuring: string; status: string }
  communicatie: { id: string; onderwerp: string; verzondenOp: string; status: string }[]
  contactmomenten: { id: string; type: string; datum: string; notitie?: string }[]
  // De lead waaruit het project ontstond (TS-06 sectie 9.7).
  leadId?: string
  // Opdrachtgever van dit project (migratie 0069).
  opdrachtgever?: Klant | null
  // Contactpersonen van de klant (Tom 8 dec): vervangen de opdrachtgever in de kop.
  contactpersonen?: ContactpersoonRij[]
}

export default function DossierDetail() {
  const { projectId } = useParams({ from: '/app/dossiers/$projectId' })
  const navigeer = useNavigate()
  const qc = useQueryClient()
  // Plaatsing, Herstelling of Onderhoud van het gekozen project (lijst links, Tom 7 dec).
  const [werkSoort, zetWerkSoort] = useState<LsbType>('plaatsing')
  const [tab, zetTab] = useState<'globaal' | 'overzicht' | 'productie' | 'offertes' | 'facturatie' | 'communicatie'>('globaal')
  const [offerteOpen, zetOfferteOpen] = useState<string | null>(null) // uitgeklapte versies per offertenummer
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
  // Prijsraming of prijsofferte op dit project (Tom 9 dec, TS-05 L28).
  const maakOfferte = useMutation({
    mutationFn: (soort: 'prijsraming' | 'offerte' = 'offerte') =>
      api.post<Offerte>(`/projecten/${projectId}/offertes`, { taal: null, soort }),
    onSuccess: o => { qc.invalidateQueries(); navigeer({ to: '/offertes/$offerteId', params: { offerteId: o.id }, search: { bewerk: true } }) },
    onError: f => zetOmzetFout((f as Error).message)
  })
  // Een prijsraming één keer omzetten naar een offerte; de raming blijft los bewerkbaar.
  const [omzetten, zetOmzetten] = useState<{ id: string; nummer: string; versieOfferte: number } | null>(null)
  const zetOm = useMutation({
    mutationFn: (id: string) => api.post<Offerte>(`/offertes/${id}/naar-offerte`),
    onSuccess: o => { zetOmzetten(null); qc.invalidateQueries(); navigeer({ to: '/offertes/$offerteId', params: { offerteId: o.id }, search: { bewerk: true } }) },
    onError: f => { zetOmzetten(null); zetOmzetFout((f as Error).message) }
  })
  const [omzetFout, zetOmzetFout] = useState<string>()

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
    ['offertes', `Ramingen en offertes (${(fin ? groepeerVersies(fin.offertes) : groepeerVersies(offertes)).length})`],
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
      <ContactHeader gegevens={contactUit(project.klant)} bewerkbaar uitklap={<KopDetails klantId={project.klant.id} />}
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
      <div className="mb-5 flex gap-1 border-b border-inkt/10">
        {tabs.map(([sleutel, tekst]) => (
          <button key={sleutel} onClick={() => zetTab(sleutel)}
            className={clsx('focusring px-4 py-2 text-sm font-semibold',
              tab === sleutel ? 'border-b-2 border-bronze-500 text-inkt' : 'text-inkt-muted hover:text-inkt')}>
            {tekst}
          </button>
        ))}
      </div>
      {/* Projecten als tabbladkaarten (Tom 7 dec), chronologisch Project 1, Project 2, ...
          met status en de drie puntjes; het plusje maakt een nieuw project. */}
      {tab === 'globaal' && (
        <div role="tablist" className="flex items-end gap-1 border-b border-inkt/10">
          {[...dossierProjecten].sort((a, b) => a.volgnummer - b.volgnummer).map(p => {
            const aan = p.id === projectId
            return (
              <div key={p.id} role="tab" aria-selected={aan}
                className={clsx('relative flex h-[52px] min-w-[180px] items-center gap-2 rounded-t-card border border-t-[3px] pl-4 pr-1 transition',
                  aan ? '-mb-px border-inkt/10 border-b-[#F3EEE4] border-t-bronze-500 bg-[#F3EEE4]' : 'border-transparent hover:bg-inkt/[.03]')}>
                <button type="button" onClick={() => { zetSubFilter(''); navigeer({ to: '/dossiers/$projectId', params: { projectId: p.id } }) }}
                  className={clsx('focusring flex-1 whitespace-nowrap py-2 text-left text-sm font-semibold', aan ? 'text-inkt' : 'text-inkt-muted')}>
                  {`Project ${p.volgnummer}`}
                </button>
                {/* Geen status op de projecttab (Tom 7 dec); die staat in de planningkanban. */}
                <ProjectMenu project={{ id: p.id, naam: `Project ${p.volgnummer}` }} vergrendeld={!!p.vergrendeld}
                  magVerwijderen={isBeheerder} onVerwijderd={() => {
                    // Naar een ander project van dit dossier, of terug naar de dossiers als er geen meer is.
                    const ander = dossierProjecten.find(x => x.id !== p.id)
                    if (p.id !== projectId) return
                    if (ander) navigeer({ to: '/dossiers/$projectId', params: { projectId: ander.id } })
                    else navigeer({ to: '/dossiers' })
                  }} />
              </div>
            )
          })}
          <span className="mb-1.5 ml-1"><PlusKnop onClick={() => maakProject.mutate()} label="Project toevoegen" /></span>
        </div>
      )}
      {/* Minstens een schermhoogte, zodat een korter tabblad (Communicatie) de pagina
          niet laat terugspringen naar boven (Tom 6 dec). Bij Projecten loopt het gekozen
          projecttabblad naadloos over in dit vlak. */}
      <div className={clsx('flex min-h-[100vh] items-start gap-6',
        tab === 'globaal' && 'rounded-b-card border border-t-0 border-inkt/10 bg-[#F3EEE4] p-4')}>
        <div className="min-w-0 flex-1">
          {/* Projectkop (Tom 7 dec): alles wat voor het hele project geldt, in brons uit de huisstijl
              (Tom 7 dec, eerst groen): naam met potlood, werfadres, gevalideerd, opdrachtgever en wie de
              offerte en factuur krijgt. */}
          {tab === 'globaal' && (
            <div className="mb-4 flex flex-wrap items-center justify-between gap-x-8 gap-y-3 rounded-card bg-bronze-600 px-5 py-4">
              <div className="min-w-0">
                <div className="flex items-center gap-2">
                  {/* Titel is altijd Project N, zoals het tabblad (Tom 7 dec). */}
                  <span className="truncate text-lg font-semibold text-[#FBF8F1]">{project.volgnummer ? `Project ${project.volgnummer}` : 'Project'}</span>
                  {!project.vergrendeld && (
                    <button type="button" aria-label="Project bewerken" title="Project bewerken"
                      onClick={() => zetProjBewerk({ naam: project.naam ?? '', werfadres: project.werfadres ?? '' })}
                      className="focusring flex h-7 w-7 items-center justify-center rounded-control text-[#F1E6CF] hover:bg-white/15 hover:text-white">
                      <Pencil size={14} /></button>
                  )}
                  {project.vergrendeld && (
                    <span title="De inhoud ligt vast tot iemand ontgrendelt; de status per lijn blijft wijzigbaar."
                      className="rounded-chip bg-white/20 px-2 py-0.5 text-[11px] font-semibold text-white">
                      Gevalideerd{project.gevalideerdOp ? ` op ${datum(project.gevalideerdOp)}` : ''}</span>
                  )}
                </div>
                <div className="mt-0.5 text-sm text-[#F1E6CF]">{project.werfadres || 'Nog geen werfadres'}</div>
              </div>
              <div className="flex flex-wrap items-center gap-x-8 gap-y-3">
                {/* Contactpersonen van de klant en wie de factuur krijgt; vervangt de opdrachtgever (Tom 8 dec). */}
                <ContactpersonenInKop projectId={projectId} klantId={project.klant.id} personen={data?.contactpersonen ?? []}
                  opdrachtgeverId={data?.opdrachtgever?.id ?? null} factuurAan={project.factuurAan ?? 'eindklant'} vast={!!project.vergrendeld} />
              </div>
            </div>
          )}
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

      {tab === 'globaal' && <GlobaalOverzichtTab projectId={projectId} projectNaam={project.naam || 'Project'} projectStatus={project.status}
        filter={subFilter} zetFilter={zetSubFilter} vast={!!project.vergrendeld}
        werkTab={werkSoort} zetWerkTab={zetWerkSoort} boom
        onHernoem={() => zetProjBewerk({ naam: project.naam ?? '', werfadres: project.werfadres ?? '' })} />}

      {tab === 'productie' && <ProductieTab projectId={projectId} />}

      {tab === 'offertes' && (
        <div className="space-y-8">
          {omzetFout && <Melding soort="fout" onSluit={() => zetOmzetFout(undefined)}>{omzetFout}</Melding>}
          {/* Prijsramingen en offertes als twee aparte blokken, elk met een eigen knop (Tom 9 dec, TS-05 L28). */}
          {(['prijsraming', 'offerte'] as const).map(soort => {
            const raming = soort === 'prijsraming'
            const lijst = (fin?.offertes ?? []).filter(o => o.soort === soort)
            const groepen = groepeerVersies(lijst)
            const omgezetNaar = (ids: string[]) => (fin?.offertes ?? []).filter(o => o.soort === 'offerte' && o.uitRamingId && ids.includes(o.uitRamingId))
              .sort((a, b) => b.versieOfferte - a.versieOfferte)[0]
            return (
              <section key={soort}>
                <div className="mb-3 flex items-center justify-between gap-3">
                  <h2 className="text-base font-semibold text-inkt">{raming ? 'Prijsramingen' : 'Offertes'} <span className="font-normal text-inkt-muted">({groepen.length})</span></h2>
                  <Knop variant="secundair" disabled={maakOfferte.isPending} onClick={() => maakOfferte.mutate(soort)}>
                    {raming ? 'Prijsraming maken ↗' : 'Prijsofferte maken ↗'}</Knop>
                </div>
                <table className="w-full border-separate border-spacing-0">
                  <thead><tr><Th>Nummer</Th><Th>Project</Th><Th>Datum</Th><Th>Status</Th><Th>{raming ? 'Offerte' : 'Order'}</Th><Th rechts>Totaal excl.</Th><Th /></tr></thead>
                  <tbody>
                    {/* Eén rij per nummer, oudere versies via het pijltje (TS-05 L13). */}
                    {groepen.flatMap(({ laatste, ouder }) => [laatste, ...(offerteOpen === laatste.nummer ? ouder : [])].map((o, i) => {
                      const ord = fin?.orders.find(x => x.offerteId === o.id)
                      const oud = i > 0
                      const off = raming && !oud ? omgezetNaar([laatste, ...ouder].map(x => x.id)) : undefined
                      return (
                        <tr key={o.id} className={clsx(rijKlik, oud && 'bg-inkt/[.02] text-inkt-muted')}
                          onClick={() => navigeer({ to: '/offertes/$offerteId', params: { offerteId: o.id } })}>
                          <Td className={oud ? 'pl-8' : 'font-semibold'}>
                            <span className="inline-flex items-center gap-1">
                              {oud ? <span>v{o.versieOfferte}</span>
                                : <>{o.nummer} <span className="font-normal text-inkt-muted">v{o.versieOfferte}</span></>}
                              {!oud && ouder.length > 0 && (
                                <button type="button" aria-expanded={offerteOpen === o.nummer}
                                  aria-label={offerteOpen === o.nummer ? 'Vorige versies verbergen' : 'Vorige versies tonen'}
                                  title={offerteOpen === o.nummer ? 'Vorige versies verbergen' : `Vorige versies tonen (${ouder.length})`}
                                  onClick={e => { e.stopPropagation(); zetOfferteOpen(offerteOpen === o.nummer ? null : o.nummer) }}
                                  className="focusring ml-1 flex h-7 w-7 items-center justify-center rounded-control text-inkt-muted hover:bg-bronze-500/10 hover:text-bronze-600">
                                  <ChevronDown size={15} strokeWidth={1.8} className={clsx('transition', offerteOpen === o.nummer && 'rotate-180')} />
                                </button>
                              )}
                            </span>
                          </Td>
                          <Td>{projectNaam(o.projectId)}</Td>
                          <Td className="whitespace-nowrap">{datum(o.offerteDatum)}</Td>
                          <Td><span className="flex flex-wrap items-center gap-1.5"><Badge status={o.status} />{!raming && <SignatureLabel signature={o.signature} quoteId={o.id} />}</span></Td>
                          <Td className="whitespace-nowrap">
                            {raming
                              ? (oud || !off ? leeg(null)
                                : <button type="button" className="font-semibold text-bronze-600 hover:underline"
                                    onClick={e => { e.stopPropagation(); navigeer({ to: '/offertes/$offerteId', params: { offerteId: off.id } }) }}>Bekijk {off.nummer}</button>)
                              : ord ? <>{datum(ord.datumGoedkeuring)} · <Badge status={ord.status} /></> : leeg(null)}
                          </Td>
                          <Td rechts>{euro(o.totaalExclBtw)}</Td>
                          {/* Bewerken, pdf, verzenden, akkoord (enkel offerte) en nieuwe versie (Tom 7 dec). */}
                          <Td className="w-px whitespace-nowrap">
                            <span className="inline-flex items-center">
                            {/* Omzetten als icoon (Tom 10 dec, TS-05 L35); grijs zodra omgezet. */}
                            {raming && !oud && (
                              <button type="button" aria-disabled={!!off || undefined} onClick={e => { e.stopPropagation(); if (!off) zetOmzetten(o) }}
                                title={off ? `Reeds omgezet naar prijsofferte ${off.nummer}` : 'Omzetten naar offerte'}
                                aria-label={off ? `Reeds omgezet naar prijsofferte ${off.nummer}` : 'Omzetten naar offerte'}
                                className="focusring flex h-8 w-8 items-center justify-center rounded-control text-inkt-muted hover:bg-bronze-500/10 hover:text-bronze-600 aria-disabled:cursor-not-allowed aria-disabled:text-inkt-faint aria-disabled:opacity-50 aria-disabled:hover:bg-transparent aria-disabled:hover:text-inkt-faint">
                                <ArrowRightLeft size={15} strokeWidth={1.8} />
                              </button>
                            )}
                            <OfferteRijActies offerte={o} raming={raming}
                              onGewijzigd={() => qc.invalidateQueries({ queryKey: ['dossier-financieel', dossierId] })} />
                            </span>
                          </Td>
                        </tr>
                      )
                    }))}
                    {fin && !groepen.length && <tr><Td className="text-inkt-muted">{raming ? 'Nog geen prijsramingen in dit dossier.' : 'Nog geen offertes in dit dossier.'}</Td></tr>}
                  </tbody>
                </table>
              </section>
            )
          })}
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
                  <Knop variant="primair" disabled={zetOm.isPending} onClick={() => zetOm.mutate(omzetten.id)}>{zetOm.isPending ? 'Bezig…' : 'Omzetten'}</Knop>
                </div>
              </div>
            )}
          </Modaal>
        </div>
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
                <BtwInvoer value={klantVorm.btwNummer} onChange={e => zetKlantVorm({ ...klantVorm, btwNummer: e.target.value })} onGevonden={(r, o) => zetKlantVorm(v => v && vulAan(v, r, o))} required />
              </div>
            )}
            <div className="grid grid-cols-2 gap-4">
              <Invoer label="Voornaam" optioneel value={klantVorm.voornaam} onChange={e => zetKlantVorm({ ...klantVorm, voornaam: e.target.value })} />
              <Invoer label="Naam" value={klantVorm.naam} onChange={e => zetKlantVorm({ ...klantVorm, naam: e.target.value })} required />
            </div>
            <Invoer label="Straat en huisnummer" optioneel value={klantVorm.straat} onChange={e => zetKlantVorm({ ...klantVorm, straat: e.target.value })} />
            <div className="grid grid-cols-2 gap-4">
              <PostcodeInvoer optioneel value={klantVorm.postcode} onChange={e => zetKlantVorm({ ...klantVorm, postcode: e.target.value })} gemeente={klantVorm.gemeente} onGemeente={g => zetKlantVorm(v => v && { ...v, gemeente: g })} straat={klantVorm.straat} onStraat={st => zetKlantVorm(v => v && { ...v, straat: st })} />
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

/* Contactpersonen in de projectkop (Tom 8 dec, 0101): de contactpersonen van de klant als chips
   (klik opent de klantfiche, waar je ze beheert) en de keuze wie de factuur krijgt: de klant of een
   contactpersoon. Een contactpersoon krijgt daarvoor een eigen klantfiche (Maak klant). */
function ContactpersonenInKop({ projectId, klantId, personen, opdrachtgeverId, factuurAan, vast }: {
  projectId: string; klantId: string; personen: ContactpersoonRij[]; opdrachtgeverId: string | null
  factuurAan: 'eindklant' | 'opdrachtgever'; vast?: boolean
}) {
  const qc = useQueryClient()
  const navigeer = useNavigate()
  const [fout, zetFout] = useState<string>()
  const zet = useMutation({
    mutationFn: (contactpersoonId: string | null) => api.put(`/projecten/${projectId}/factuur-ontvanger`, { contactpersoonId }),
    onSuccess: () => { zetFout(undefined); qc.invalidateQueries({ queryKey: ['dossier', projectId] }) },
    onError: f => zetFout((f as Error).message)
  })
  const naarKlant = () => navigeer({ to: '/klanten/$klantId', params: { klantId } })
  const huidig = factuurAan === 'opdrachtgever'
    ? personen.find(p => p.eigenKlantId && p.eigenKlantId === opdrachtgeverId)?.id ?? '' : ''
  const label = 'text-[11px] font-semibold uppercase tracking-[0.12em] text-[#F1E6CF]'
  return (
    <div className="flex flex-wrap items-start gap-x-8 gap-y-3">
      <div className="min-w-0">
        <div className={label}>Contactpersonen</div>
        <div className="mt-1 flex flex-wrap items-center gap-1.5">
          {personen.map(p => (
            <button key={p.id} type="button" onClick={naarKlant} title="Beheer op de klantfiche"
              className="rounded-chip bg-white/15 px-2.5 py-0.5 text-xs font-semibold text-[#FBF8F1] hover:bg-white/25">
              {[p.voornaam, p.naam].filter(Boolean).join(' ')}{p.functie ? <span className="font-normal text-[#F1E6CF]"> · {p.functie}</span> : null}
            </button>
          ))}
          <button type="button" onClick={naarKlant}
            className="rounded-control border border-dashed border-white/50 px-3 py-0.5 text-xs font-semibold text-white hover:border-white">
            + Contactpersoon</button>
        </div>
      </div>
      {personen.length > 0 && (
        <div>
          <div className={label}>Factuur aan</div>
          <select value={huidig} disabled={vast || zet.isPending} onChange={e => zet.mutate(e.target.value || null)}
            className="focusring mt-1 rounded-control border border-white/35 bg-transparent px-2 py-1 text-xs font-semibold text-white [&>option]:text-inkt">
            <option value="">Klant</option>
            {personen.map(p => <option key={p.id} value={p.id}>{[p.voornaam, p.naam].filter(Boolean).join(' ')}{p.functie ? ` (${p.functie})` : ''}</option>)}
          </select>
          {fout && <div className="mt-1 text-xs text-white">{fout}</div>}
        </div>
      )}
    </div>
  )
}

/* Opdrachtgever van het dossier (Tom 6 dec, migratie 0064): een klant (firma of natuurlijk
   persoon) die bestelt voor de eindklant. Zelfde kop als de eindklant, bewerken gaat naar
   die klant (SSOT). Zonder opdrachtgever: een gestippelde knop om er een te kiezen of te maken. */
function FactuurAanKeuze({ projectId, waarde, vast, donker }: { projectId: string; waarde: 'eindklant' | 'opdrachtgever'; vast?: boolean; donker?: boolean }) {
  const qc = useQueryClient()
  const zet = useMutation({
    mutationFn: (v: string) => api.put(`/projecten/${projectId}/factuur-aan`, { factuurAan: v }),
    onSuccess: () => qc.invalidateQueries({ queryKey: ['dossier', projectId] })
  })
  return (
    <span className={clsx('flex items-center gap-2 text-xs', donker ? 'flex-col items-start gap-1 text-[#F1E6CF]' : 'ml-auto text-inkt-muted')}>
      <span className={donker ? 'text-[11px] font-semibold uppercase tracking-[0.12em]' : ''}>Offerte en factuur aan</span>
      <span className={clsx('inline-flex overflow-hidden rounded-control border', donker ? 'border-white/35' : 'border-inkt/15')}>
        {(['eindklant', 'opdrachtgever'] as const).map(v => (
          <button key={v} type="button" onClick={() => zet.mutate(v)} disabled={zet.isPending || vast}
            className={clsx('px-2.5 py-1 font-semibold',
              donker ? (waarde === v ? 'bg-[#FBF8F1] text-bronze-600' : 'bg-transparent text-[#F1E6CF] hover:text-white')
                : waarde === v ? 'bg-bronze-500 text-stone2-50' : 'bg-vlak-surface text-inkt-muted hover:text-inkt')}>
            {v === 'eindklant' ? 'Eindklant' : 'Opdrachtgever'}</button>
        ))}
      </span>
    </span>
  )
}
