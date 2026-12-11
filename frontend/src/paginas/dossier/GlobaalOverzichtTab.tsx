import { Fragment, useEffect, useRef, useState, type ReactNode } from 'react'
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { clsx } from 'clsx'
import { useNavigate } from '@tanstack/react-router'
import { Box, CalendarClock, Hammer, MoreHorizontal, PaintBucket, Plus, ShieldCheck, Wrench, X } from 'lucide-react'
import { api } from '../../lib/api'
import { datum } from '../../lib/formaat'
import ArtikelKiezer, { type ArtikelKeuze } from '../../ArtikelKiezer'
import NieuwArtikel, { useMagArtikelMaken } from '../../NieuwArtikel'
import { ToeleverancierKeuze, ToeleveranciersBeheer } from '../planning/Toeleveranciers'
import { NotitieJournaal, type NotitieHandle } from './Notities'
import { TyperingVelden, afgeleideKleur, algemeneInfoTekst, doorzichtTekst, glansTekst, materiaalTekst, matenTekst, typeringBody, type Typering } from './Typering'
import { type Kolom, type LsbType, kiesKolom, lsbKolommen, opKolom } from './lsb'
import { RalKiezer } from './RalKiezer'
import { DOORZICHTIGHEDEN, GEWICHTEN, KENMERK_RUBRIEKEN, LAKKLASSEN, MATERIALEN, POORTMODELLEN, POORTTYPES, VOORBEHANDELINGEN, type Kenmerk } from './kenmerken'
import { Badge, Invoer, Knop, Melding, Modaal, Paneel, PlusKnop, PotloodKnop, Selecteer, Selectievak, Th, Td, VuilbakKnop, Zwevend, useEscAnnuleer } from '../../ui'

/* Samenstelling van een dossier (migratie 0051, Tom 2026-11-18).
   Links de subprojecten met hun onderdelen en vleugelmaten, rechts het globaal
   overzicht in vier rubrieken. Achter elke regel kiest Jef op welke Leverings
   en Servicebon (LSB) ze komt; Plaatsing staat als laatste kolom en Jef kan er
   plaatsingen bijmaken. Een regel komt op precies een LSB. */

type OnderdeelS = { id: string; ouderId?: string | null; naam: string; breedteMm?: number | null; hoogteMm?: number | null }
type Bon = Samenstelling['werkbonnen'][number]
// Hoofdproject (Tom 7 dec): dezelfde gegevens als een subproject (0082, 0083).
type Hoofdproject = Typering & { naam?: string | null; locatie?: string | null; werfadres?: string | null; soort?: string | null; type?: string | null }
type Sub = { id: string; naam: string; locatie?: string | null; werfadres?: string | null; soort: string; type?: string | null; onderdelen: OnderdeelS[] } & Typering
export type Projectregel = {
  id: string; rubriek: Rubriek; subprojectId?: string | null; onderdeelId?: string | null
  artikelId?: string | null; artikelCode?: string | null; omschrijving: string; aantal: number
  opdrachtSoort?: string | null; geplandeDatum?: string | null
  lsbType?: LsbType | null; lsbPlaatsingNummer?: number | null
  werkbonId?: string | null // herstelling en onderhoud: het bezoek waar de lijn bij hoort (0075)
  aantalNotities?: number // notities bij deze lijn (0076)
  status?: string | null
  werksoort?: 'plaatsing' | 'herstelling' | 'onderhoud'
  // Behandeling per lijn (migratie 0060).
  voorbehandeling?: string | null; ralCode?: string | null; lakklasse?: string | null
  // Productfiche per lijn (migratie 0065).
  model?: string | null; materiaal?: string | null; breedteMm?: number | null; hoogteMm?: number | null; diepteMm?: number | null
  // Second wing of a double wing (DV) line (0118, TS-06 L93).
  tweedeBreedteMm?: number | null; tweedeHoogteMm?: number | null; tweedeDiepteMm?: number | null
  maatStandaard?: boolean; doorzichtigheid?: string | null; gewicht?: string | null
  toeleverancierVoorbehandeling?: string | null; toeleverancierLakwerk?: string | null; leverancier?: string | null; commentaar?: string | null
}
type Productfiche = Pick<Projectregel, 'voorbehandeling' | 'ralCode' | 'lakklasse' | 'model' | 'materiaal' | 'breedteMm' | 'hoogteMm'
  | 'diepteMm' | 'maatStandaard' | 'doorzichtigheid' | 'gewicht' | 'toeleverancierVoorbehandeling' | 'toeleverancierLakwerk'
  | 'leverancier' | 'commentaar' | 'tweedeBreedteMm' | 'tweedeHoogteMm' | 'tweedeDiepteMm'>
// A double wing (DV): the article name starts with DV (Tom 11 dec, TS-06 L93).
export const isDubbeleVleugel = (omschrijving?: string | null) => /^\s*dv\b/i.test(omschrijving ?? '')
// Sizes as text, with both wings for a DV line: "V1 1800 x 1900 x 60 · V2 1750 x 1900 x 60 mm".
export function maatTekst(r: { breedteMm?: number | null; hoogteMm?: number | null; diepteMm?: number | null
  tweedeBreedteMm?: number | null; tweedeHoogteMm?: number | null; tweedeDiepteMm?: number | null }) {
  const een = [r.breedteMm, r.hoogteMm, r.diepteMm], twee = [r.tweedeBreedteMm, r.tweedeHoogteMm, r.tweedeDiepteMm]
  const t = (m: (number | null | undefined)[]) => m.filter(Boolean).length ? m.map(x => x ?? '?').join(' x ') : null
  if (t(twee)) return `V1 ${t(een) ?? '?'} · V2 ${t(twee)} mm`
  return t(een) ? `${t(een)} mm` : null
}
type Samenstelling = {
  lsbPlaatsingen: number; subprojecten: Sub[]; regels: Projectregel[]; typering?: Hoofdproject
  werkbonnen: { id: string; type: LsbType; plaatsingNummer?: number | null; status: string; subprojectId?: string | null; uitvoeringsdatum?: string | null }[]
  kenmerken?: Kenmerk[]
}
type Rubriek = 'accessoires' | 'afsluitingen' | 'automatisering' | 'hekwerk' | 'opdracht'

// Volgorde van Tom (6 dec): Opdracht, Hekwerk, Automatisering, Accessoires, Afsluitingen.
export const RUBRIEKEN: { sleutel: Rubriek; titel: string }[] = [
  { sleutel: 'opdracht', titel: 'Opdracht' },
  { sleutel: 'hekwerk', titel: 'Hekwerk' },
  { sleutel: 'automatisering', titel: 'Automatisering' },
  { sleutel: 'accessoires', titel: 'Accessoires' },
  { sleutel: 'afsluitingen', titel: 'Afsluitingen' }
]
// Rubrieken per tabblad (Tom 6 dec, 0066 en 0068): herstelling en onderhoud enkel opdracht.
const RUBRIEKEN_PER_WERKSOORT: Record<string, Rubriek[]> = {
  plaatsing: ['opdracht', 'hekwerk', 'automatisering', 'accessoires', 'afsluitingen'],
  herstelling: ['opdracht'],
  onderhoud: ['opdracht']
}

// Statussen per lijn (migratie 0053). Artikellijnen en opdrachtlijnen hebben elk
// hun eigen set, elk met een eigen kleur. Lichte tinten, nooit een zwarte achtergrond.
type StatusDef = { code: string; label: string; bg: string; text: string }
export const ARTIKEL_STATUSSEN: StatusDef[] = [
  { code: 'VER', label: 'Vervangen', bg: '#f3e6e3', text: '#8a3b2e' },
  { code: 'BES', label: 'Besteld', bg: '#f6ecd9', text: '#8a6a1f' },
  { code: 'PRO', label: 'Doorgegeven aan productie', bg: '#e4ecf4', text: '#2f5577' },
  { code: 'GAL', label: 'Gegalvaniseerd', bg: '#e8eaec', text: '#4b5560' },
  { code: 'COA', label: 'Coating', bg: '#ece6f1', text: '#5a4a72' },
  { code: 'MCP', label: 'Metaliseren en coating', bg: '#e4efec', text: '#2f6b5a' },
  { code: 'STO', label: 'Terug in stock', bg: '#eef0e6', text: '#5f6a3a' },
  { code: 'GEP', label: 'Geplaatst', bg: '#e5efe1', text: '#3b6b2f' }
]
export const OPDRACHT_STATUSSEN: StatusDef[] = [
  { code: 'OTP', label: 'Te plannen', bg: '#eceae4', text: '#5f5e58' },
  { code: 'OGP', label: 'Gepland', bg: '#e4ecf4', text: '#2f5577' },
  { code: 'OAW', label: 'Af te werken', bg: '#f6ecd9', text: '#8a6a1f' },
  { code: 'OOK', label: 'Afgewerkt', bg: '#e5efe1', text: '#3b6b2f' },
  { code: 'OTF', label: 'Te factureren', bg: '#f3e3d6', text: '#8a5230' }
]
const SOORTEN = [
  { waarde: 'poort', tekst: 'Poort' }, { waarde: 'afsluiting', tekst: 'Afsluiting' },
  { waarde: 'garagepoort', tekst: 'Garagepoort' }, { waarde: 'overkapping', tekst: 'Overkapping' }
]
const OPDRACHTSOORTEN = [
  { waarde: 'plaatsing', tekst: 'Plaatsing' }, { waarde: 'automatisatie', tekst: 'Automatisatie' },
  { waarde: 'herstelling', tekst: 'Herstelling' }
]
// Voorstellen bij een nieuw onderdeel; Jef mag ook een eigen naam typen.
const STANDAARD_ONDERDELEN = ['Vleugel', 'Vleugel links', 'Vleugel rechts', 'Motor links', 'Motor rechts']

function invoerVan(r: Projectregel) {
  return {
    rubriek: r.rubriek, subprojectId: r.subprojectId ?? null, onderdeelId: r.onderdeelId ?? null,
    artikelId: r.artikelId ?? null, omschrijving: r.omschrijving, aantal: r.aantal,
    opdrachtSoort: r.opdrachtSoort ?? null, geplandeDatum: r.geplandeDatum || null,
    lsbType: r.lsbType ?? null, lsbPlaatsingNummer: r.lsbPlaatsingNummer ?? null
  }
}

// Onderdelen als platte lijst met inspringing, de boom volgt ouderId.
function boom(onderdelen: OnderdeelS[], ouder: string | null = null, diepte = 0): { o: OnderdeelS; diepte: number }[] {
  return onderdelen.filter(o => (o.ouderId ?? null) === ouder)
    .flatMap(o => [{ o, diepte }, ...boom(onderdelen, o.id, diepte + 1)])
}
const maat = (o: OnderdeelS) =>
  o.breedteMm || o.hoogteMm ? `${o.breedteMm ?? '?'} x ${o.hoogteMm ?? '?'} mm` : ''

// "Hoort bij" als een waarde: leeg = project, s:<sub>, o:<sub>:<onderdeel>.
const hoortBijWaarde = (r: { subprojectId?: string | null; onderdeelId?: string | null }) =>
  r.onderdeelId ? `o:${r.subprojectId}:${r.onderdeelId}` : r.subprojectId ? `s:${r.subprojectId}` : ''
const hoortBijUit = (w: string) => {
  const [soort, sub, onderdeel] = w.split(':')
  if (soort === 's') return { subprojectId: sub, onderdeelId: null }
  if (soort === 'o') return { subprojectId: sub, onderdeelId: onderdeel }
  return { subprojectId: null, onderdeelId: null }
}

export default function GlobaalOverzichtTab({ projectId, projectNaam, onHernoem, projectStatus, filter: filterVan, zetFilter: zetFilterVan, vast = false,
  werkTab: werkTabVan, zetWerkTab: zetWerkTabVan, boom: boomWeergave = false }: {
  projectId: string; projectNaam?: string; onHernoem?: () => void
  // Status van het project, boven de plaatsing (Tom 8 dec).
  projectStatus?: string
  // Optioneel van buitenaf gestuurd (Tom 7 dec): de lijst links op het dossier kiest
  // Plaatsing, Herstelling of Onderhoud; dan tonen we hier geen eigen tabbladen.
  werkTab?: LsbType; zetWerkTab?: (t: LsbType) => void
  // Boom links (Tom 7 dec): Volledig project en elk subproject met zijn Plaatsing, Herstelling
  // en Onderhoud; vervangt de kaarten van de subprojecten.
  boom?: boolean
  // Gevalideerd project (migratie 0071): de inhoud ligt vast, statussen blijven wijzigbaar.
  vast?: boolean
  // Optioneel van buitenaf gestuurd (de projectenlijst links kiest het subproject).
  filter?: string; zetFilter?: (f: string) => void
}) {
  const qc = useQueryClient()
  const naarBon = useNavigate()
  const sleutel = ['samenstelling', projectId]
  const { data } = useQuery({ queryKey: sleutel, queryFn: () => api.get<Samenstelling>(`/samenstelling/projecten/${projectId}`) })
  const [fout, zetFout] = useState<string>()
  const [melding, zetMelding] = useState<string>()
  const [filterEigen, zetFilterEigen] = useState<string>('')
  // Gekozen werktegel als tabblad (Tom 6 dec). Plaatsing staat standaard aan en toont
  // de samenstelling (de rubrieken); Herstelling en Onderhoud tonen hun bonnen.
  const [werkTabEigen, zetWerkTabEigen] = useState<LsbType>('plaatsing')
  const werkTab = werkTabVan ?? werkTabEigen
  const zetWerkTab = zetWerkTabVan ?? zetWerkTabEigen
  const werkTabExtern = !!werkTabVan
  const filter = filterVan ?? filterEigen
  const zetFilter = zetFilterVan ?? zetFilterEigen
  // Een melding hoort bij wat je net deed: ze verdwijnt als je naar een ander tabblad of (sub)project gaat (Tom 7 dec).
  useEffect(() => { zetMelding(undefined) }, [werkTab, filter])
  // Bewerkmodus: standaard lezen, pas na activeren kan je wijzigen (Tom 26 nov).
  // Geen aparte bewerkmodus meer: alles is meteen bewerkbaar (Tom 6 dec).
  const bewerkModus = !vast
  // Plaatsing (Tom 7 dec): na Aanmaken staat de samenstelling van de plaatsing dicht. Het
  // potlood opent ze; Opslaan werkt de plaatsingsbonnen bij en zet ze weer dicht.
  const [plaatsingOpen, zetPlaatsingOpen] = useState(false)
  // Ook de projectenlijst links (subprojecten) mee verversen.
  const ververs = () => { zetFout(undefined); qc.invalidateQueries({ queryKey: sleutel }); qc.invalidateQueries({ queryKey: ['dossier-shell'] }) }
  const bijFout = (f: unknown) => zetFout((f as Error).message)

  // ---- subprojecten en onderdelen ----
  const [subOpen, zetSubOpen] = useState<null | ({ id?: string; naam: string; locatie: string; soort: string; type: string; vleugels: string; werfadres: string } & Typering)>(null)
  const bewaarSub = useMutation({
    mutationFn: () => {
      const v = subOpen!
      const body = { naam: v.naam, locatie: v.locatie || null, werfadres: v.werfadres || null, soort: v.soort, type: v.type || null, vleugels: null,
        ...typeringBody(v) }
      return v.id ? api.patch(`/samenstelling/subprojecten/${v.id}`, body) : api.post(`/samenstelling/projecten/${projectId}/subprojecten`, body)
    },
    onSuccess: () => { zetSubOpen(null); ververs() }, onError: bijFout
  })
  const verwijderSub = useMutation({
    mutationFn: (id: string) => api.del(`/samenstelling/subprojecten/${id}`),
    onSuccess: () => { if (filter.startsWith('s:')) zetFilter(''); ververs() }, onError: bijFout
  })
  // Het hoofdproject (vroeger Volledig project): dezelfde gegevens als een subproject, via het potlood in de boom (Tom 7 dec, 0082, 0083).
  const [projTyp, zetProjTyp] = useState<Hoofdproject | null>(null)
  const bewaarProjTyp = useMutation({
    mutationFn: () => api.patch(`/samenstelling/projecten/${projectId}/typering`, {
      ...typeringBody(projTyp!),
      naam: projTyp!.naam || null, locatie: projTyp!.locatie || null, werfadres: projTyp!.werfadres || null,
      soort: projTyp!.soort || null, type: projTyp!.type || null
    }),
    onSuccess: () => { zetProjTyp(null); ververs(); qc.invalidateQueries({ queryKey: ['dossier', projectId] }); qc.invalidateQueries({ queryKey: ['dossier-shell'] }) },
    onError: bijFout
  })
  const [onderdeelOpen, zetOnderdeelOpen] = useState<null | { id?: string; subprojectId: string; ouderId?: string; naam: string; breedte: string; hoogte: string }>(null)
  const bewaarOnderdeel = useMutation({
    mutationFn: () => {
      const v = onderdeelOpen!
      const body = { naam: v.naam, ouderId: v.ouderId ?? null, breedteMm: v.breedte ? Number(v.breedte) : null, hoogteMm: v.hoogte ? Number(v.hoogte) : null }
      return v.id ? api.patch(`/samenstelling/onderdelen/${v.id}`, body) : api.post(`/samenstelling/subprojecten/${v.subprojectId}/onderdelen`, body)
    },
    onSuccess: () => { zetOnderdeelOpen(null); ververs() }, onError: bijFout
  })
  const verwijderOnderdeel = useMutation({
    mutationFn: (id: string) => api.del(`/samenstelling/onderdelen/${id}`), onSuccess: ververs, onError: bijFout
  })

  // ---- regels ----
  // Optimistisch: een vinkje of status staat meteen goed op het scherm, de server
  // volgt op de achtergrond; bij een fout halen we de echte stand terug (Tom 6 dec).
  const pasRegelAan = (id: string, wijzig: (r: Projectregel) => Projectregel) => {
    // Een lopende verversing mag het vinkje niet even terugzetten.
    qc.cancelQueries({ queryKey: sleutel })
    qc.setQueryData<Samenstelling>(sleutel, oud => oud && { ...oud, regels: oud.regels.map(x => x.id === id ? wijzig(x) : x) })
  }
  const wijzigRegel = useMutation({
    mutationFn: (r: Projectregel) => api.patch(`/samenstelling/regels/${r.id}`, invoerVan(r)),
    onMutate: r => { pasRegelAan(r.id, () => r); zetBewerk(null) },
    onSuccess: () => qc.invalidateQueries({ queryKey: sleutel }),
    onError: f => { bijFout(f); qc.invalidateQueries({ queryKey: sleutel }) }
  })
  const verwijderRegel = useMutation({
    mutationFn: (id: string) => api.del(`/samenstelling/regels/${id}`), onSuccess: ververs, onError: bijFout
  })
  const zetStatus = useMutation({
    mutationFn: (p: { id: string; status: string | null }) => api.post(`/samenstelling/regels/${p.id}/status`, { status: p.status }),
    onMutate: p => pasRegelAan(p.id, x => ({ ...x, status: p.status ?? undefined } as Projectregel)),
    onSuccess: () => qc.invalidateQueries({ queryKey: sleutel }),
    onError: f => { bijFout(f); qc.invalidateQueries({ queryKey: sleutel }) }
  })
  // Behandeling per lijn (migratie 0060), optimistisch zoals status en vinkjes.
  const bewaarBehandeling = useMutation({
    mutationFn: (v: Productfiche & { id: string }) => api.put(`/samenstelling/regels/${v.id}/behandeling`, v),
    onMutate: v => pasRegelAan(v.id, x => ({ ...x, ...v })),
    onSuccess: () => qc.invalidateQueries({ queryKey: sleutel }),
    onError: f => { bijFout(f); qc.invalidateQueries({ queryKey: sleutel }) }
  })
  // Kenmerken per rubriek en subproject (migratie 0059): meteen op het scherm, dan bewaren.
  const bewaarKenmerk = useMutation({
    mutationFn: (k: Kenmerk) => api.put(`/samenstelling/projecten/${projectId}/kenmerken`, k),
    onMutate: k => {
      qc.cancelQueries({ queryKey: sleutel })
      qc.setQueryData<Samenstelling>(sleutel, oud => oud && {
        ...oud,
        kenmerken: [...(oud.kenmerken ?? []).filter(x => !(x.rubriek === k.rubriek && (x.subprojectId ?? null) === (k.subprojectId ?? null))), k]
      })
    },
    onSuccess: () => qc.invalidateQueries({ queryKey: sleutel }),
    onError: f => { bijFout(f); qc.invalidateQueries({ queryKey: sleutel }) }
  })
  const plaatsingErbij = useMutation({
    mutationFn: () => api.post(`/samenstelling/projecten/${projectId}/plaatsingen`, {}), onSuccess: ververs, onError: bijFout
  })
  const naarLsb = useMutation({
    mutationFn: () => api.post<{ nieuw: number; zonderBon: number }>(`/samenstelling/projecten/${projectId}/naar-lsb`, {}),
    onSuccess: a => {
      ververs()
      qc.invalidateQueries({ queryKey: ['dossier-werkbonnen', projectId] })
      zetMelding(`${a.nieuw} ${a.nieuw === 1 ? 'regel' : 'regels'} op de LSB gezet.`
        + (a.zonderBon ? ` ${a.zonderBon} ${a.zonderBon === 1 ? 'regel wacht' : 'regels wachten'} op een LSB die nog niet bestaat; ze komen er vanzelf op zodra die LSB aangemaakt wordt.` : ''))
    },
    onError: bijFout
  })
  const [nieuw, zetNieuw] = useState<null | { rubriek: Rubriek; artikel: ArtikelKeuze | null; omschrijving: string; aantal: string; opdrachtSoort: string; geplandeDatum: string; hoortBij: string }>(null)
  const maakRegel = useMutation({
    mutationFn: async (opdrachtLijnen?: { tekst: string; nummer: number | null }[]) => {
      const v = nieuw!
      // Opdracht is vrije tekst (Tom 6 dec): elke ingevulde lijn wordt een eigen regel.
      if (v.rubriek === 'opdracht') {
        const lijnen = (opdrachtLijnen ?? v.omschrijving.split('\n').map(t => ({ tekst: t, nummer: null })))
          .map(l => ({ ...l, tekst: l.tekst.trim() })).filter(l => l.tekst)
        for (const { tekst: lijn, nummer } of lijnen)
          await api.post(`/samenstelling/projecten/${projectId}/regels`, {
            rubriek: 'opdracht', ...hoortBijUit(v.hoortBij), artikelId: null, werksoort: werkTab,
            omschrijving: lijn, aantal: 1, opdrachtSoort: v.opdrachtSoort || null, geplandeDatum: v.geplandeDatum || null,
            // Herstelling en onderhoud: de lijn komt meteen op de bon van dat tabblad.
            // Bij plaatsing de aangevinkte plaatsing van die lijn (Tom 8 dec).
            lsbType: werkTab === 'plaatsing' ? (nummer ? 'plaatsing' : null) : werkTab,
            lsbPlaatsingNummer: werkTab === 'plaatsing' ? nummer : null,
            geenLsb: werkTab === 'plaatsing' && !nummer
          })
        return
      }
      return api.post<{ id: string }>(`/samenstelling/projecten/${projectId}/regels`, {
        rubriek: v.rubriek, ...hoortBijUit(v.hoortBij), artikelId: v.artikel?.id ?? null,
        werksoort: werkTab,
        omschrijving: v.omschrijving || null, aantal: Number(v.aantal.replace(',', '.')) || 1,
        opdrachtSoort: null, geplandeDatum: null,
        lsbType: null, lsbPlaatsingNummer: null
      })
    },
    // After saving an article line the form stays open with an empty next line, so Enter or Tab
    // keeps you typing; Annuleren or Esc closes it (Tom 10 dec, TS-06 L88).
    onSuccess: (data) => {
      // ⋯ on a new line: save it and open its product sheet straight away (Tom 10 dec, TS-06 L90).
      if (naFiche.current && data && typeof data === 'object' && 'id' in data) zetFicheVoor((data as { id: string }).id)
      naFiche.current = false
      if (nieuw && nieuw.rubriek !== 'opdracht') { zetNieuw({ ...nieuw, artikel: null, omschrijving: '', aantal: '1' }); zetVolgende(n => n + 1) }
      else zetNieuw(null)
      ververs()
    }, onError: bijFout
  })
  const [volgende, zetVolgende] = useState(0)
  const naFiche = useRef(false)
  const [ficheVoor, zetFicheVoor] = useState<string | null>(null)
  const [bewerk, zetBewerk] = useState<Projectregel | null>(null)
  useEscAnnuleer(!!bewerk, () => zetBewerk(null)) // Esc = Annuleren (Tom 7 dec)

  // Plaatsingsbonnen: elke aangevinkte plaatsing per (sub)project wordt een LSB Plaatsing (Tom 7 dec).
  const plaatsingsbonnen = useMutation({
    mutationFn: () => api.post<{ nieuweBonnen: number; nieuweLijnen: number; bijgewerkt: number; verwijderdeLijnen: number }>(`/projecten/${projectId}/plaatsingsbonnen`, {}),
    onSuccess: a => {
      zetPlaatsingOpen(false)
      const delen = [
        a.nieuweBonnen ? `${a.nieuweBonnen} ${a.nieuweBonnen === 1 ? 'bon' : 'bonnen'} aangemaakt` : '',
        a.nieuweLijnen ? `${a.nieuweLijnen} ${a.nieuweLijnen === 1 ? 'lijn' : 'lijnen'} toegevoegd` : '',
        a.bijgewerkt ? `${a.bijgewerkt} bijgewerkt` : '',
        a.verwijderdeLijnen ? `${a.verwijderdeLijnen} van de bon gehaald` : ''
      ].filter(Boolean)
      zetMelding(delen.length ? `Plaatsingsbonnen: ${delen.join(', ')}.` : 'De plaatsingsbonnen waren al up-to-date.')
      ververs(); qc.invalidateQueries({ queryKey: ['dossier-werkbonnen', projectId] }); qc.invalidateQueries({ queryKey: ['dossier', projectId] })
    },
    onError: bijFout
  })
  // Nieuw bezoek (herstelling of onderhoud) of lijnen bij een open bezoek (TS-06 L35).
  const [bezoekInvoer, zetBezoekInvoer] = useState<string | null>(null) // 'nieuw' of het id van een open bon
  // Bevestiging voor Aanmaken (Tom 7 dec): de bon komt meteen bij Te plannen in de planning.
  const [bevestigBezoek, zetBevestigBezoek] = useState<string[] | null>(null)
  const bezoek = useMutation({
    mutationFn: (v: { lijnen: string[]; werkbonId: string | null }) =>
      api.post(`/projecten/${projectId}/bezoeken`, { type: werkTab, subprojectId: filter ? filter.slice(2) : null, lijnen: v.lijnen, werkbonId: v.werkbonId }),
    onSuccess: () => { zetBezoekInvoer(null); zetBevestigBezoek(null); ververs(); qc.invalidateQueries({ queryKey: ['dossier-werkbonnen', projectId] }); qc.invalidateQueries({ queryKey: ['journaal'] }); qc.invalidateQueries({ queryKey: ['te-plannen'] }) },
    onError: bijFout
  })
  // Hooks voor de vroege return (React #310, Tom 8 dec). Status van de laatst aangemaakte herstelling of onderhoud naast de titel (Tom 8 dec); zelfde query als het journaal.
  const { data: bezoekBonnen } = useQuery({
    queryKey: ['journaal', projectId, werkTab, filter ? filter.slice(2) : null],
    queryFn: () => api.get<JournaalBon[]>(`/projecten/${projectId}/journaal?${new URLSearchParams({ type: werkTab, ...(filter ? { subprojectId: filter.slice(2) } : {}) })}`),
    enabled: werkTab !== 'plaatsing'
  })
  const laatsteBezoek = werkTab === 'plaatsing' ? undefined
    : [...(bezoekBonnen ?? [])].sort((a, b) => b.aangemaaktOp.localeCompare(a.aangemaaktOp))[0]
  if (!data) return null
  const plaatsingAangemaakt = data.werkbonnen.some(b => b.type === 'plaatsing')
  // Lijnen wijzigen kan op herstelling en onderhoud altijd, op de plaatsing enkel voor Aanmaken of na het potlood.
  const regelsBewerkbaar = bewerkModus && (werkTab !== 'plaatsing' || !plaatsingAangemaakt || plaatsingOpen)
  const kolommen = lsbKolommen(data.lsbPlaatsingen)
  const bonBestaat = (k: Kolom) => data.werkbonnen.some(b => b.type === k.type && (k.type !== 'plaatsing' || b.plaatsingNummer === k.nummer))
  const subNaam = (id?: string | null) => data.subprojecten.find(s => s.id === id)?.naam
  const onderdeelNaam = (r: Projectregel) =>
    data.subprojecten.flatMap(s => s.onderdelen).find(o => o.id === r.onderdeelId)?.naam
  // Elke werktegel (plaatsing, herstelling, onderhoud) heeft zijn eigen lijnen (migratie 0062).
  const zichtbaar = data.regels.filter(r => (r.werksoort ?? 'plaatsing') === werkTab && (!filter || r.subprojectId === filter.slice(2)))
  // Herstelling en onderhoud (TS-06 L35): elk bezoek is een eigen bon. Per open bon een blok met
  // zijn lijnen; uitgevoerde bezoeken staan in het journaal. Losse lijnen (nog voor valideren)
  // blijven in een eigen blok. Nieuwe bezoeken kan je ook op een vergrendeld project maken.
  const subIdFilter = filter ? filter.slice(2) : null
  const bezoekTab = werkTab !== 'plaatsing'
  const groepenVoor = (sleutelRb: string) => {
    const regelsRb = zichtbaar.filter(r => r.rubriek === sleutelRb)
    if (!bezoekTab || sleutelRb !== 'opdracht') return [{ sleutel: 'alles', bon: null as Bon | null, regels: regelsRb }]
    // Elke aangemaakte herstelling of onderhoud staat in het journaal (Tom 7 dec). Hier blijven
    // enkel oude losse lijnen zonder bon staan, zodat er niets verloren gaat.
    const los = regelsRb.filter(r => !r.werkbonId)
    return los.length ? [{ sleutel: 'los', bon: null as Bon | null, regels: los }] : []
  }
  const telPerSub = (id: string) => data.regels.filter(r => r.subprojectId === id).length

  return (
    <div className="space-y-5">
      {fout && <Melding soort="fout" onSluit={() => zetFout(undefined)}>{fout}</Melding>}

      {/* Subprojecten als kaarten boven de rubrieken; klikken filtert (voorstel 2, Tom 28 nov).
          In de boomweergave staan ze links in de boom. */}
      <div className={clsx('flex flex-wrap gap-3', boomWeergave && 'hidden')}>
        {/* De kaart van het hele project draagt de projectnaam, met een potlood om die te wijzigen (Tom 6 dec). */}
        <div className={clsx('flex w-44 items-start gap-1 self-start rounded-card border p-3 transition',
          filter === '' ? 'border-bronze-500 bg-bronze-500/10' : 'border-inkt/15 bg-vlak-surface hover:border-bronze-500/50')}>
          <button type="button" onClick={() => zetFilter('')} className="focusring min-w-0 flex-1 text-left">
            <div className="truncate text-sm font-semibold text-inkt">{projectNaam || 'Project'}</div>
            <div className="mt-1 text-xs text-inkt-muted">Alle regels · {data.regels.length}</div>
          </button>
          {onHernoem && bewerkModus && <PotloodKnop label="Naam wijzigen" onClick={onHernoem} />}
        </div>
        {data.subprojecten.map(s => {
          const actiefKaart = filter === `s:${s.id}`
          return (
            <div key={s.id} className={clsx('w-56 self-start rounded-card border p-3 transition',
              actiefKaart ? 'border-bronze-500 bg-bronze-500/10' : 'border-inkt/15 bg-vlak-surface')}>
              <div className="flex items-start justify-between gap-1">
                <button type="button" onClick={() => zetFilter(`s:${s.id}`)} className="focusring min-w-0 flex-1 text-left">
                  <div className="truncate text-sm font-semibold text-inkt">{s.naam}</div>
                  <div className="truncate text-xs text-inkt-muted">{[SOORTEN.find(x => x.waarde === s.soort)?.tekst, s.type, s.locatie].filter(Boolean).join(' · ')}</div>
                  {s.werfadres && <div className="mt-0.5 truncate text-xs text-bronze-600" title={s.werfadres}>Werf: {s.werfadres}</div>}
                </button>
                {bewerkModus && (
                  <span className="flex flex-none">
                    <PotloodKnop label="Subproject bewerken" onClick={() => zetSubOpen({ id: s.id, naam: s.naam, locatie: s.locatie ?? '', soort: s.soort, type: s.type ?? '', vleugels: '0', werfadres: s.werfadres ?? '', model: s.model, kleur: s.kleur, algemeneInfo: s.algemeneInfo, algemeneInfoVrij: s.algemeneInfoVrij, product: s.product, productType: s.productType, ralCode: s.ralCode, lakklasse: s.lakklasse, materiaal: s.materiaal, breedteMm: s.breedteMm, hoogteMm: s.hoogteMm, diepteMm: s.diepteMm, doorzichtigheid: s.doorzichtigheid, aanvulling: s.aanvulling, glansgraad: s.glansgraad })} />
                    <VuilbakKnop onClick={() => { if (confirm(`${s.naam} verwijderen? De regels blijven op het project staan.`)) verwijderSub.mutate(s.id) }} />
                  </span>
                )}
              </div>
              {/* Geen onderdelen (vleugels) meer op de subprojectkaart (Tom 6 dec). */}
            </div>
          )
        })}
        {/* Een subproject toevoegen kan altijd, zonder eerst Bewerken aan te zetten (Tom 6 dec), behalve na valideren. */}
        {bewerkModus && <button type="button" onClick={() => zetSubOpen({ naam: '', locatie: '', soort: 'poort', type: '', vleugels: '0', werfadres: '' })}
          className="focusring flex w-44 flex-col items-center justify-center gap-1 self-start rounded-card border border-dashed border-inkt/25 p-3 text-sm font-semibold text-inkt-muted hover:border-bronze-500 hover:text-bronze-600">
          <Plus size={16} /> Subproject</button>}
      </div>

      {/* Werkkaarten Plaatsing, Herstelling en Onderhoud voor het gekozen subproject
          (of het hele project), voorstel A van Tom 6 dec, migratie 0061. */}
      {/* Tabbladkaarten (Tom 6 dec): de gekozen werksoort hangt vast aan het vlak eronder. */}
      <div className={clsx(boomWeergave && 'flex items-start gap-4')}>
      {boomWeergave && (
        <ProjectBoom subprojecten={data.subprojecten} regels={data.regels} filter={filter} werkTab={werkTab}
          bewerkbaar={bewerkModus}
          onKies={(f, t) => { zetFilter(f); zetWerkTab(t) }}
          onNieuw={() => zetSubOpen({ naam: '', locatie: '', soort: 'poort', type: '', vleugels: '0', werfadres: '' })}
          onBewerk={s => zetSubOpen({ id: s.id, naam: s.naam, locatie: s.locatie ?? '', soort: s.soort, type: s.type ?? '', vleugels: '0', werfadres: s.werfadres ?? '', model: s.model, kleur: s.kleur, algemeneInfo: s.algemeneInfo, algemeneInfoVrij: s.algemeneInfoVrij, product: s.product, productType: s.productType, ralCode: s.ralCode, lakklasse: s.lakklasse, materiaal: s.materiaal, breedteMm: s.breedteMm, hoogteMm: s.hoogteMm, diepteMm: s.diepteMm, doorzichtigheid: s.doorzichtigheid, aanvulling: s.aanvulling, glansgraad: s.glansgraad })}
          onVerwijder={s => { if (confirm(`${s.naam} verwijderen? De regels blijven op het project staan.`)) verwijderSub.mutate(s.id) }}
          typering={data.typering ?? {}} onBewerkProject={() => zetProjTyp({ ...(data.typering ?? {}) })} />
      )}
      <div className={clsx(boomWeergave && 'min-w-0 flex-1 space-y-3')}>
      {/* Geen kruimelpad: de boom links toont waar je staat (Tom 7 dec). */}
      {!werkTabExtern && <WerkKaarten projectId={projectId} subprojectId={filter ? filter.slice(2) : null}
        bonnen={data.werkbonnen} onFout={bijFout} actief={werkTab} onKies={zetWerkTab} />}
      <div className={werkTabExtern ? 'space-y-5' : 'space-y-5 rounded-b-card border border-t-0 border-inkt/10 bg-[#F3EEE4] p-4'}>

      {/* Geen knoppen Plaatsing en Naar de LSB's zetten meer op de samenstelling (Tom 6 dec). */}
        {melding && <Melding soort="ok" onSluit={() => zetMelding(undefined)}>{melding}</Melding>}

        {/* Titel Plaatsing met de status van het project; het potlood (of Aanmaken/Opslaan) staat
            een rij boven de opdracht, voor de hele plaatsing (Tom 8 dec). */}
        {/* Ook bij Herstelling en Onderhoud de titel met de status van het project (Tom 8 dec). */}
        {(
          <div className="flex items-center justify-between gap-3 px-1">
            <div className="flex items-center gap-3">
              <h2 className="text-lg font-semibold text-inkt">{werkTab === 'plaatsing' ? 'Plaatsing' : werkTab === 'herstelling' ? 'Herstelling' : 'Onderhoud'}</h2>
              {werkTab === 'plaatsing' ? projectStatus && <Badge status={projectStatus} /> : laatsteBezoek && <Badge status={laatsteBezoek.status} />}
            </div>
            {/* Plaatsingsbonnen aanmaken of bijwerken (Tom 7 dec, TS-06 L51); vervangt Valideren. */}
            {werkTab !== 'plaatsing' ? null : plaatsingAangemaakt && !plaatsingOpen ? (
              bewerkModus ? <PotloodKnop label="Plaatsing wijzigen" onClick={() => zetPlaatsingOpen(true)} /> : null
            ) : (
              <Knop type="button" variant="primair" disabled={!bewerkModus || plaatsingsbonnen.isPending || data.regels.every(r => (r.werksoort ?? 'plaatsing') !== 'plaatsing')}
                onClick={() => plaatsingsbonnen.mutate()}>
                {plaatsingsbonnen.isPending ? 'Bezig…' : plaatsingAangemaakt ? 'Opslaan' : 'Aanmaken'}
              </Knop>
            )}
          </div>
        )}

        {/* Nieuwe herstelling of nieuw onderhoudsbezoek: een eigen bon, ook op een vergrendeld project (Tom 7 dec). */}
        {bezoekTab && (bezoekInvoer === 'nieuw' ? (
          <BezoekLijnen werksoort={werkTab} kop={werkTab === 'herstelling' ? 'Herstelling' : 'Onderhoud'} knop="Aanmaken"
            bezig={bezoek.isPending} onBewaar={l => zetBevestigBezoek(l.map(x => x.tekst))}
            onAnnuleer={() => zetBezoekInvoer(null)} />
        ) : (
          <button type="button" onClick={() => zetBezoekInvoer('nieuw')}
            className="focusring flex w-full items-center justify-center gap-1.5 rounded-card border border-dashed border-bronze-500/50 bg-white/60 py-3 text-sm font-semibold text-bronze-600 hover:border-bronze-500 hover:bg-white">
            <Plus size={15} /> {werkTab === 'herstelling' ? 'Herstelling' : 'Onderhoud'}
          </button>
        ))}
        {RUBRIEKEN.filter(rb => (RUBRIEKEN_PER_WERKSOORT[werkTab] ?? []).includes(rb.sleutel)).flatMap(rb => groepenVoor(rb.sleutel).map(groep => {
          const regels = groep.regels
          const opdracht = rb.sleutel === 'opdracht'
          // LSB-vinkjes enkel nog bij Opdracht; de artikelrubrieken krijgen geen vinkjes meer (Tom 6 dec).
          // Bij Herstelling en Onderhoud ligt het werk vast door het tabblad: geen Soort en geen
          // LSB-vinkjes, en de opdracht heet zoals het tabblad, zonder telling (Tom 6 dec).
          // Geen kolom Soort meer. Bij Plaatsing enkel de plaatsingsbonnen als vinkjes, standaard
          // Plaatsing 1, 2 en 3; bij Herstelling en Onderhoud bepaalt het tabblad de bon (Tom 7 dec).
          const vastWerk = opdracht
          const kolommenRb: Kolom[] = opdracht && werkTab === 'plaatsing'
            ? Array.from({ length: Math.max(3, data.lsbPlaatsingen) }, (_, i) => ({ type: 'plaatsing' as const, nummer: i + 1, titel: `Plaatsing ${i + 1}` }))
            : []
          // Exact aantal kolommen: colSpan 99 in een tabel met vaste opmaak maakt 99 kolommen en
          // drukt de echte kolommen samen (Tom 8 dec, Automatisering werd smal).
          const aantalKol = opdracht ? 2 + kolommenRb.length + 1 : 5
          return (
            <Paneel key={`${rb.sleutel}-${groep.sleutel}`} titel={!opdracht ? (rb.sleutel === 'automatisering' && werkTab === 'plaatsing' ? (
              /* Automatisering krijgt dezelfde inschatting als de opdracht, met techniekers (Tom 8 dec, 0099). */
              <span className="flex items-baseline gap-3 whitespace-nowrap">
                {`${rb.titel} (${regels.length})`}
                {(() => {
                  const subId = filter ? filter.slice(2) : null
                  const k: Kenmerk = data.kenmerken?.find(x => x.rubriek === 'automatisering' && (x.subprojectId ?? null) === subId)
                    ?? { rubriek: 'automatisering', subprojectId: subId }
                  return <InschattingBand kenmerk={{ ...k, subprojectId: subId }} vast={!regelsBewerkbaar} mensen="Techniekers" onWijzig={v => bewaarKenmerk.mutate(v)} />
                })()}
              </span>
            ) : `${rb.titel} (${regels.length})`) : (
              <span className="flex items-baseline gap-3 whitespace-nowrap">
                {vastWerk && werkTab !== 'plaatsing' ? (werkTab === 'herstelling' ? 'Herstelling' : 'Onderhoud') : `${rb.titel} (${regels.length})`}
                {/* Datum van de bon zodra die ingepland is (Tom 6 dec); bij herstelling en onderhoud die van dit bezoek. */}
                {/* Bij de plaatsing geen "Nog niet ingepland" meer naast Opdracht (Tom 7 dec). */}
                {werkTab === 'plaatsing' ? null : bezoekTab && !groep.bon ? <span className="text-sm font-normal text-inkt-faint">Nog niet op een bon</span> : (() => {
                  const subId = filter ? filter.slice(2) : null
                  const dagen = (groep.bon ? [groep.bon] : data.werkbonnen
                    .filter(b => b.type === werkTab && (b.subprojectId ?? null) === subId))
                    .filter(b => b.uitvoeringsdatum)
                    .map(b => b.uitvoeringsdatum!).sort()
                  return dagen.length
                    ? <span className="text-sm font-normal text-bronze-600">Gepland op {dagen.map(d => datum(d)).join(', ')}</span>
                    : <span className="text-sm font-normal text-inkt-faint">Nog niet ingepland</span>
                })()}
                {/* Inschatting van Jef bij het opmaken: plaatsers, uren en transport (Tom 7 dec, 0080). */}
                {/* Bij herstelling en onderhoud dezelfde inschatting, met techniekers (Tom 8 dec, 0099). */}
                {(() => {
                  const subId = filter ? filter.slice(2) : null
                  const rubriek = werkTab === 'plaatsing' ? 'opdracht' as const : werkTab as 'herstelling' | 'onderhoud'
                  const k: Kenmerk = data.kenmerken?.find(x => x.rubriek === rubriek && (x.subprojectId ?? null) === subId)
                    ?? { rubriek, subprojectId: subId }
                  return <InschattingBand kenmerk={{ ...k, subprojectId: subId }} vast={!regelsBewerkbaar} mensen={werkTab === 'plaatsing' ? 'Plaatsers' : 'Techniekers'}
                    onWijzig={v => bewaarKenmerk.mutate(v)} />
                })()}
              </span>
            )}
              actie={groep.bon ? (
                <button type="button" onClick={() => naarBon({ to: '/veld', search: { bon: groep.bon!.id } })}
                  className="text-sm font-semibold text-bronze-600 hover:underline">Open bon ↗</button>
              ) : undefined}>
              <div className="overflow-x-auto">
                {/* Hekwerk, Automatisering, Accessoires en Afsluitingen hebben dezelfde tabelopbouw met vaste
                    kolombreedtes, zonder Hoort bij en Details (Tom 7 dec). */}
                <table className={clsx('w-full border-separate border-spacing-0', !opdracht && 'table-fixed')}>
                  {!opdracht && <colgroup><col className="w-28" /><col className="w-36" /><col className="w-24" /><col /><col className="w-24" /></colgroup>}
                  <thead><tr>
                    {/* Status vooraan (Tom 6 dec). */}
                    <Th>Status</Th>{!opdracht && <><Th>Code</Th><Th midden>Aantal</Th></>}<Th>Omschrijving</Th>{/* Geen Hoort bij: de lijn hoort bij het gekozen (sub)project (Tom 8 dec). */}
                    {/* Geen kolom Gepland meer: de datum uit de planning staat naast de titel (Tom 6 dec). */}
                    {opdracht && !vastWerk && <Th>Soort</Th>}
                    {kolommenRb.map(k => (
                      // Kop gecentreerd boven de vinkjes (Tom 10 dec, TS-06 L80).
                      <Th key={`${k.type}${k.nummer ?? ''}`} midden>
                        <span title={bonBestaat(k) ? 'Deze LSB bestaat al' : 'Deze LSB is nog niet aangemaakt'}
                          className={clsx('whitespace-nowrap', bonBestaat(k) && 'text-bronze-600')}>{k.titel}</span>
                      </Th>
                    ))}
                    <Th />
                  </tr></thead>
                  <tbody>
                    {regels.map(r => {
                      const b = bewerk?.id === r.id ? bewerk : null
                      return (
                        <tr key={r.id}>{/* Geen kleur op de hele lijn: enkel het statuslabel kleurt (Tom 7 dec). */}
                          <Td className="w-16">
                            <StatusKiezer regel={r} opties={opdracht ? OPDRACHT_STATUSSEN : ARTIKEL_STATUSSEN} bezig={false}
                              onKies={code => zetStatus.mutate({ id: r.id, status: code })} />
                          </Td>
                          {!opdracht && <>
                          <Td className="whitespace-nowrap font-mono text-xs text-inkt-muted">{r.artikelCode ?? (r.artikelId ? '' : <span className="rounded-chip bg-inkt/[.07] px-1.5 py-0.5 font-sans font-semibold">Vrij</span>)}</Td>
                          <Td className="cijfers text-center">{b
                            ? <input value={String(b.aantal)} onChange={e => zetBewerk({ ...b, aantal: Number(e.target.value.replace(',', '.')) || 0 })}
                                className="focusring h-8 w-16 rounded-control border border-inkt/15 bg-vlak-surface px-2 text-center text-sm" />
                            : r.aantal}</Td>
                          </>}
                          <Td className="min-w-56">{b && !r.artikelId
                            ? <input value={b.omschrijving} onChange={e => zetBewerk({ ...b, omschrijving: e.target.value })}
                                className="focusring h-8 w-full rounded-control border border-inkt/15 bg-vlak-surface px-2 text-sm" />
                            : r.omschrijving}</Td>
                          
                          {/* De gekozen behandeling in een eigen kolom (Tom 6 dec). */}
                          {opdracht && <>
                            {!vastWerk && <Td className="min-w-36">{b
                              ? <Selecteer klein value={b.opdrachtSoort ?? ''} onChange={e => zetBewerk({ ...b, opdrachtSoort: e.target.value || null })}>
                                  <option value="">Geen</option>
                                  {OPDRACHTSOORTEN.map(o => <option key={o.waarde} value={o.waarde}>{o.tekst}</option>)}</Selecteer>
                              : OPDRACHTSOORTEN.find(o => o.waarde === r.opdrachtSoort)?.tekst ?? ''}</Td>}
                          </>}
                          {kolommenRb.map(k => {
                            const aan = opKolom(r, k)
                            return (
                              <Td key={`${k.type}${k.nummer ?? ''}`} className="text-center">
                                <button type="button" aria-pressed={aan} aria-label={`${r.omschrijving} op LSB ${k.titel}`}
                                  disabled={!regelsBewerkbaar}
                                  onClick={() => wijzigRegel.mutate({ ...r, ...kiesKolom(r, k) })}
                                  className={clsx('focusring inline-flex h-[18px] w-[18px] items-center justify-center rounded-[4px] border text-[11px] font-bold transition',
                                    aan ? 'border-bronze-500 bg-bronze-500 text-stone2-50' : 'border-inkt/25 text-transparent hover:border-bronze-500')}>
                                  ✓</button>
                              </Td>
                            )
                          })}
                          {/* Icoontjes helemaal rechts op de rij (Tom 6 dec). */}
                          <Td className="w-px whitespace-nowrap text-right">
                            {b ? (
                              <span className="flex gap-1">
                                <Knop variant="primair" className="h-8 px-3 text-xs" disabled={wijzigRegel.isPending}
                                  onClick={() => wijzigRegel.mutate(b)}>Opslaan</Knop>
                                <Knop variant="ghost" className="h-8 px-2 text-xs" onClick={() => zetBewerk(null)}>Annuleren</Knop>
                              </span>
                            ) : (
                              <span className="flex justify-end">
                                {/* Geen potlood: een lijn wijzig je door ze te verwijderen en opnieuw toe te voegen (Tom 6 dec).
                                    Na valideren blijft de productfiche te bekijken, niet te wijzigen. */}
                                {!opdracht && <BehandelingKnop regel={r} autoOpen={ficheVoor === r.id} onGeopend={() => zetFicheVoor(null)} alleenLezen={!regelsBewerkbaar} onBewaar={v => bewaarBehandeling.mutate({ id: r.id, ...v })}
                                  onKoppel={a => wijzigRegel.mutate({ ...r, artikelId: a.id, artikelCode: a.code })} />}
                                {(regelsBewerkbaar || !!groep.bon) && <VuilbakKnop onClick={() => verwijderRegel.mutate(r.id)} />}
                              </span>
                            )}
                          </Td>
                        </tr>
                      )
                    })}
                    {nieuw?.rubriek === rb.sleutel && !opdracht && (
                      <tr>
                        <td colSpan={aantalKol} className="border-b border-inkt/[.06] bg-bronze-500/[.04] px-3 py-2.5 text-sm">
                          <NieuweRegel key={volgende} waarde={nieuw} zet={zetNieuw} opdracht={opdracht} werksoort={werkTab}
                            bezig={maakRegel.isPending} onBewaar={() => maakRegel.mutate(undefined)} onAnnuleer={() => zetNieuw(null)}
                            onFiche={() => { naFiche.current = true; maakRegel.mutate(undefined) }} />
                        </td>
                      </tr>
                    )}
                  </tbody>
                  {/* Nieuwe opdrachtlijnen staan meteen in de tabel, met de vinkjes Plaatsing n ernaast (Tom 8 dec). */}
                  {nieuw?.rubriek === rb.sleutel && opdracht && (
                    <OpdrachtRijen werksoort={werkTab} kolommen={kolommenRb} eerste={regels.length === 0}
                      onBewaar={l => l.length ? maakRegel.mutate(l) : zetNieuw(null)} onAnnuleer={() => zetNieuw(null)} />
                  )}
                </table>
              </div>
              {/* Lijn bij een open bezoek, ook op een vergrendeld project. */}
              {groep.bon && (bezoekInvoer === groep.bon.id
                ? <div className="mt-3"><OpdrachtInvoer werksoort={werkTab} onBewaar={l => l.length ? bezoek.mutate({ lijnen: l, werkbonId: groep.bon!.id }) : zetBezoekInvoer(null)} onAnnuleer={() => zetBezoekInvoer(null)} /></div>
                : <button type="button" onClick={() => zetBezoekInvoer(groep.bon!.id)}
                    className="focusring mt-3 flex w-full items-center justify-center gap-1.5 rounded-control border border-dashed border-inkt/25 py-2 text-sm font-semibold text-inkt-muted hover:border-bronze-500 hover:text-bronze-600">
                    <Plus size={15} /> Lijn toevoegen</button>)}
              {!groep.bon && regelsBewerkbaar && nieuw?.rubriek !== rb.sleutel && (
                <button type="button"
                  onClick={() => zetNieuw({ rubriek: rb.sleutel, artikel: null, omschrijving: '', aantal: '1', opdrachtSoort: rb.sleutel === 'opdracht' && werkTab !== 'onderhoud' ? werkTab : '', geplandeDatum: '', hoortBij: filter })}
                  className="focusring mt-3 flex w-full items-center justify-center gap-1.5 rounded-control border border-dashed border-inkt/25 py-2 text-sm font-semibold text-inkt-muted hover:border-bronze-500 hover:text-bronze-600">
                  <Plus size={15} /> Toevoegen</button>
              )}
            </Paneel>
          )
        }))}
        {/* Journaal van alle vorige herstellingen of onderhouden (Tom 6 dec). */}
        {werkTab !== 'plaatsing' && <Journaal projectId={projectId} type={werkTab} subprojectId={filter ? filter.slice(2) : null} onFout={bijFout} onGewijzigd={ververs} />}
      </div>
      </div>
      </div>

      <Modaal open={!!subOpen} titel={subOpen?.id ? 'Subproject bewerken' : 'Subproject toevoegen'} onSluit={() => zetSubOpen(null)}>
        {subOpen && (
          <form className="space-y-4" onSubmit={e => { e.preventDefault(); bewaarSub.mutate() }}>
            <Invoer label="Naam" required value={subOpen.naam} placeholder="Poort oprit"
              onChange={e => zetSubOpen({ ...subOpen, naam: e.target.value })} />
            <Invoer label="Locatie" optioneel value={subOpen.locatie} placeholder="Oprit vooraan"
              onChange={e => zetSubOpen({ ...subOpen, locatie: e.target.value })} />
            <Invoer label="Werfadres" optioneel value={subOpen.werfadres} placeholder="Leeg = zelfde als het project"
              onChange={e => zetSubOpen({ ...subOpen, werfadres: e.target.value })} />
            <div className="grid grid-cols-2 gap-4">
              <Selecteer label="Soort" value={subOpen.soort} onChange={e => zetSubOpen({ ...subOpen, soort: e.target.value })}>
                {SOORTEN.map(s => <option key={s.waarde} value={s.waarde}>{s.tekst}</option>)}
              </Selecteer>
              <Invoer label="Type" optioneel value={subOpen.type} placeholder="Dubbele draaipoort"
                onChange={e => zetSubOpen({ ...subOpen, type: e.target.value })} />
            </div>
            <TyperingVelden waarde={subOpen} zet={t => zetSubOpen({ ...subOpen, ...t })}
              afgeleid={subOpen.id ? afgeleideKleur(data.regels.filter(r => r.subprojectId === subOpen.id)) : null} />
            <div className="flex justify-end gap-2 pt-2">
              <Knop type="button" variant="ghost" onClick={() => zetSubOpen(null)}>Annuleren</Knop>
              <Knop type="submit" variant="primair" disabled={bewaarSub.isPending}>Opslaan</Knop>
            </div>
          </form>
        )}
      </Modaal>

      <Modaal open={!!bevestigBezoek} titel={werkTab === 'herstelling' ? 'Herstelling aanmaken' : 'Onderhoud aanmaken'} onSluit={() => zetBevestigBezoek(null)}>
        <p className="text-sm leading-relaxed text-inkt-body">
          Hiermee maak je de {werkTab === 'herstelling' ? 'herstellingsbon' : 'onderhoudsbon'} aan. De bon verschijnt in de planning
          onder Te plannen, zodat hij aan een ploeg en een tijdstip kan worden toegewezen. Wil je doorgaan?
        </p>
        <div className="mt-5 flex justify-end gap-2">
          <Knop type="button" variant="ghost" onClick={() => zetBevestigBezoek(null)}>Annuleren</Knop>
          <Knop type="button" variant="primair" disabled={bezoek.isPending}
            onClick={() => bevestigBezoek && bezoek.mutate({ lijnen: bevestigBezoek, werkbonId: null })}>
            {bezoek.isPending ? 'Bezig…' : 'Aanmaken'}</Knop>
        </div>
      </Modaal>

      <Modaal open={!!projTyp} titel="Hoofdproject bewerken" onSluit={() => zetProjTyp(null)}>
        {projTyp && (
          <form className="space-y-4" onSubmit={e => { e.preventDefault(); bewaarProjTyp.mutate() }}>
            <Invoer label="Naam" optioneel value={projTyp.naam ?? ''} onChange={e => zetProjTyp({ ...projTyp, naam: e.target.value })} />
            <Invoer label="Locatie" optioneel value={projTyp.locatie ?? ''} onChange={e => zetProjTyp({ ...projTyp, locatie: e.target.value })} />
            <Invoer label="Werfadres" optioneel value={projTyp.werfadres ?? ''} onChange={e => zetProjTyp({ ...projTyp, werfadres: e.target.value })} />
            <div className="grid grid-cols-2 gap-4">
              <Selecteer label="Soort" optioneel value={projTyp.soort ?? ''} onChange={e => zetProjTyp({ ...projTyp, soort: e.target.value || null })}>
                <option value="">Kies</option>
                {SOORTEN.map(s => <option key={s.waarde} value={s.waarde}>{s.tekst}</option>)}
              </Selecteer>
              <Invoer label="Type" optioneel value={projTyp.type ?? ''} onChange={e => zetProjTyp({ ...projTyp, type: e.target.value })} />
            </div>
            <TyperingVelden waarde={projTyp} zet={zetProjTyp}
              afgeleid={afgeleideKleur(data.regels.filter(r => !r.subprojectId))} />
            <div className="flex justify-end gap-2 pt-2">
              <Knop type="button" variant="ghost" onClick={() => zetProjTyp(null)}>Annuleren</Knop>
              <Knop type="submit" variant="primair" disabled={bewaarProjTyp.isPending}>Opslaan</Knop>
            </div>
          </form>
        )}
      </Modaal>

      <Modaal open={!!onderdeelOpen} titel={onderdeelOpen?.id ? 'Onderdeel bewerken' : 'Onderdeel toevoegen'} onSluit={() => zetOnderdeelOpen(null)}>
        {onderdeelOpen && (
          <form className="space-y-4" onSubmit={e => { e.preventDefault(); bewaarOnderdeel.mutate() }}>
            <Invoer label="Naam" required list="standaard-onderdelen" value={onderdeelOpen.naam} placeholder="Vleugel links"
              onChange={e => zetOnderdeelOpen({ ...onderdeelOpen, naam: e.target.value })} />
            <datalist id="standaard-onderdelen">
              {STANDAARD_ONDERDELEN.map(n => <option key={n} value={n} />)}
            </datalist>
            <div className="grid grid-cols-2 gap-4">
              <Invoer label="Breedte (mm)" optioneel inputMode="numeric" value={onderdeelOpen.breedte} placeholder="1800"
                onChange={e => zetOnderdeelOpen({ ...onderdeelOpen, breedte: e.target.value.replace(/\D/g, '') })} />
              <Invoer label="Hoogte (mm)" optioneel inputMode="numeric" value={onderdeelOpen.hoogte} placeholder="1906"
                onChange={e => zetOnderdeelOpen({ ...onderdeelOpen, hoogte: e.target.value.replace(/\D/g, '') })} />
            </div>
            <div className="flex justify-end gap-2 pt-2">
              <Knop type="button" variant="ghost" onClick={() => zetOnderdeelOpen(null)}>Annuleren</Knop>
              <Knop type="submit" variant="primair" disabled={bewaarOnderdeel.isPending}>Opslaan</Knop>
            </div>
          </form>
        )}
      </Modaal>
    </div>
  )
}

type NieuwVorm = { rubriek: Rubriek; artikel: ArtikelKeuze | null; omschrijving: string; aantal: string; opdrachtSoort: string; geplandeDatum: string; hoortBij: string }
// Voorbeeldtekst volgens het gekozen tabblad (Tom 6 dec).
const OPDRACHT_VOORBEELD: Record<string, string> = {
  plaatsing: 'Plaatsen hekwerk\nAfvoer oude poort',
  // Bij herstelling en onderhoud gewoon Type hier ... op elke lijn (Tom 8 dec).
  herstelling: 'Type hier ...',
  onderhoud: 'Type hier ...'
}
/* Opdracht invoeren (Tom 6 dec): enkel invulvakken, één lijn per vak, met daaronder een
   gestippelde knop voor nog een lijn. Enter voegt ook een lijn toe, Esc annuleert. Zodra
   je buiten het blok klikt, worden de ingevulde lijnen bewaard (elk een eigen regel). */
function OpdrachtInvoer({ werksoort, onBewaar, onAnnuleer }: {
  werksoort: string; onBewaar: (lijnen: string[]) => void; onAnnuleer: () => void
}) {
  const [lijnen, zetLijnen] = useState<string[]>([''])
  const [focus, zetFocus] = useState(0)
  const blok = useRef<HTMLDivElement>(null)
  const vakken = useRef<(HTMLInputElement | null)[]>([])
  const klaar = useRef(false)
  useEffect(() => { vakken.current[focus]?.focus() }, [focus, lijnen.length])
  const voorbeeld = (OPDRACHT_VOORBEELD[werksoort] ?? '').split('\n')
  const bewaar = () => { if (klaar.current) return; klaar.current = true; onBewaar(lijnen.map(l => l.trim()).filter(Boolean)) }
  const nogEen = () => { zetLijnen(l => [...l, '']); zetFocus(lijnen.length) }
  return (
    <div ref={blok} className="space-y-2 py-1"
      onBlur={e => { if (!blok.current?.contains(e.relatedTarget as Node)) bewaar() }}
      onKeyDown={e => { if (e.key === 'Escape') { klaar.current = true; onAnnuleer() } }}>
      {lijnen.map((l, i) => (
        <input key={i} ref={el => { vakken.current[i] = el }} value={l} placeholder={voorbeeld[i] ?? (werksoort === 'plaatsing' ? '' : voorbeeld[0])}
          onChange={e => zetLijnen(lijnen.map((x, j) => j === i ? e.target.value : x))}
          onKeyDown={e => { if (e.key === 'Enter') { e.preventDefault(); if (l.trim()) nogEen() } }}
          className="focusring h-10 w-full rounded-control border border-inkt/15 bg-vlak-surface px-3 text-sm" />
      ))}
      <button type="button" onClick={nogEen}
        className="focusring flex h-10 w-full items-center justify-center gap-1 rounded-control border border-dashed border-inkt/25 text-sm font-semibold text-inkt-muted transition hover:border-bronze-500 hover:text-bronze-600">
        + Lijn</button>
    </div>
  )
}

/* Opdrachtlijnen invoeren als rijen van de tabel (Tom 8 dec): per lijn het invulvak en meteen de
   vinkjes Plaatsing 1, 2, 3 ... (de eerste lijn van de opdracht standaard op Plaatsing 1, daarna leeg).
   Enter voegt een lijn toe, Esc annuleert, buiten het blok klikken bewaart. */
function OpdrachtRijen({ werksoort, kolommen, eerste, onBewaar, onAnnuleer }: {
  werksoort: string; kolommen: Kolom[]; eerste: boolean; onBewaar: (lijnen: { tekst: string; nummer: number | null }[]) => void; onAnnuleer: () => void
}) {
  // Enkel de allereerste lijn van de opdracht staat standaard op Plaatsing 1; elke volgende lijn
  // start zonder vinkje (Tom 8 dec).
  const standaard = eerste ? kolommen.find(k => k.type === 'plaatsing')?.nummer ?? null : null
  const [lijnen, zetLijnen] = useState<{ tekst: string; nummer: number | null }[]>([{ tekst: '', nummer: standaard }])
  const [focus, zetFocus] = useState(0)
  const blok = useRef<HTMLTableSectionElement>(null)
  const vakken = useRef<(HTMLInputElement | null)[]>([])
  const klaar = useRef(false)
  useEffect(() => { vakken.current[focus]?.focus() }, [focus, lijnen.length])
  const voorbeeld = (OPDRACHT_VOORBEELD[werksoort] ?? '').split('\n')
  const bewaar = () => { if (klaar.current) return; klaar.current = true; onBewaar(lijnen.map(l => ({ ...l, tekst: l.tekst.trim() })).filter(l => l.tekst)) }
  const nogEen = () => { zetLijnen(l => [...l, { tekst: '', nummer: null }]); zetFocus(lijnen.length) }
  const cel = 'border-b border-inkt/[.06] bg-bronze-500/[.04] px-3 py-2'
  return (
    <tbody ref={blok}
      onBlur={e => { if (!blok.current?.contains(e.relatedTarget as Node)) bewaar() }}
      onKeyDown={e => { if (e.key === 'Escape') { klaar.current = true; onAnnuleer() } }}>
      {lijnen.map((l, i) => (
        <tr key={i}>
          {/* The status a new line gets (Te plannen) shows at once, not only after saving (Tom 11 dec, TS-06 L92). */}
          <td className={cel}>
            <span title={OPDRACHT_STATUSSEN[0].label}
              className={clsx('inline-flex h-7 min-w-[48px] items-center justify-center rounded-control border px-2 text-xs font-bold transition-opacity', !l.tekst.trim() && 'opacity-40')}
              style={{ background: OPDRACHT_STATUSSEN[0].bg, color: OPDRACHT_STATUSSEN[0].text, borderColor: OPDRACHT_STATUSSEN[0].text + '33' }}>
              {OPDRACHT_STATUSSEN[0].code}</span>
          </td>
          <td className={cel}>
            <input ref={el => { vakken.current[i] = el }} value={l.tekst} placeholder={voorbeeld[i] ?? (werksoort === 'plaatsing' ? '' : voorbeeld[0])}
              onChange={e => zetLijnen(lijnen.map((x, j) => j === i ? { ...x, tekst: e.target.value } : x))}
              onKeyDown={e => { if (e.key === 'Enter') { e.preventDefault(); if (l.tekst.trim()) nogEen() } }}
              className="focusring h-10 w-full rounded-control border border-inkt/15 bg-white px-3 text-sm" />
          </td>
          {kolommen.map(k => {
            const aan = l.nummer === k.nummer
            return (
              <td key={`${k.type}${k.nummer ?? ''}`} className={clsx(cel, 'text-center')}>
                <button type="button" aria-pressed={aan} aria-label={`Nieuwe lijn op ${k.titel}`}
                  onClick={() => zetLijnen(lijnen.map((x, j) => j === i ? { ...x, nummer: aan ? null : k.nummer ?? null } : x))}
                  className={clsx('focusring inline-flex h-[18px] w-[18px] items-center justify-center rounded-[4px] border text-[11px] font-bold transition',
                    aan ? 'border-bronze-500 bg-bronze-500 text-stone2-50' : 'border-inkt/25 text-transparent hover:border-bronze-500')}>
                  ✓</button>
              </td>
            )
          })}
          <td className={clsx(cel, 'w-px text-right')}>
            {lijnen.length > 1 && <VuilbakKnop onClick={() => zetLijnen(lijnen.filter((_, j) => j !== i))} />}
          </td>
        </tr>
      ))}
      <tr>
        <td colSpan={3 + kolommen.length} className="px-3 py-2">
          <button type="button" onClick={nogEen}
            className="focusring flex h-10 w-full items-center justify-center gap-1 rounded-control border border-dashed border-inkt/25 text-sm font-semibold text-inkt-muted transition hover:border-bronze-500 hover:text-bronze-600">
            + Lijn</button>
        </td>
      </tr>
    </tbody>
  )
}

const tijdstip = (iso: string) => new Date(iso).toLocaleString('nl-BE',
  { day: '2-digit', month: 'short', year: 'numeric', hour: '2-digit', minute: '2-digit' })

/* Lijnen van een herstelling of onderhoud (Tom 7 dec): enkel de omschrijving, één lijn per vak,
   met + Lijn eronder. Nieuw: een kaart met Aanmaken rechtsboven; dat maakt de bon op de
   achtergrond en zet het bezoek in het journaal. In het journaal: dezelfde vakken met Opslaan.
   Esc annuleert. Er wordt niets bewaard voor je op de knop klikt. */
function BezoekLijnen({ werksoort, kop, knop, begin, bezig, onBewaar, onAnnuleer }: {
  werksoort: string; kop?: string; knop: string; begin?: { id?: string; tekst: string }[]; bezig: boolean
  onBewaar: (lijnen: { id?: string; tekst: string }[]) => void; onAnnuleer: () => void
}) {
  const [lijnen, zetLijnen] = useState<{ id?: string; tekst: string }[]>(begin?.length ? begin : [{ tekst: '' }])
  const [focus, zetFocus] = useState(begin?.length ? begin.length - 1 : 0)
  const vakken = useRef<(HTMLInputElement | null)[]>([])
  useEffect(() => { vakken.current[focus]?.focus() }, [focus, lijnen.length])
  useEscAnnuleer(true, onAnnuleer)
  const voorbeeld = (OPDRACHT_VOORBEELD[werksoort] ?? '').split('\n')
  const ingevuld = lijnen.map(l => ({ ...l, tekst: l.tekst.trim() })).filter(l => l.tekst)
  const nogEen = () => { zetLijnen(l => [...l, { tekst: '' }]); zetFocus(lijnen.length) }
  const bewaar = () => { if (ingevuld.length && !bezig) onBewaar(ingevuld) }
  const knopBewaar = (
    <span className="flex items-center gap-2">
      <Knop type="button" variant="ghost" onClick={onAnnuleer}>Annuleren</Knop>
      <Knop type="button" variant="primair" disabled={!ingevuld.length || bezig} onClick={bewaar}>{knop}</Knop>
    </span>
  )
  const vakkenBlok = (
    <div className="space-y-2">
      {lijnen.map((l, i) => (
        <div key={i} className="flex items-center gap-2">
          <input ref={el => { vakken.current[i] = el }} value={l.tekst} placeholder={voorbeeld[i] ?? (werksoort === 'plaatsing' ? '' : voorbeeld[0])}
            onChange={e => zetLijnen(lijnen.map((x, j) => j === i ? { ...x, tekst: e.target.value } : x))}
            onKeyDown={e => { if (e.key === 'Enter') { e.preventDefault(); if (l.tekst.trim()) nogEen() } }}
            className="focusring h-10 w-full rounded-control border border-inkt/15 bg-vlak-surface px-3 text-sm" />
          {lijnen.length > 1 && <VuilbakKnop onClick={() => zetLijnen(lijnen.filter((_, j) => j !== i))} />}
        </div>
      ))}
      <button type="button" onClick={nogEen}
        className="focusring flex h-10 w-full items-center justify-center gap-1 rounded-control border border-dashed border-inkt/25 text-sm font-semibold text-inkt-muted transition hover:border-bronze-500 hover:text-bronze-600">
        + Lijn</button>
    </div>
  )
  if (!kop) return <div className="space-y-3">{vakkenBlok}<div className="flex justify-end">{knopBewaar}</div></div>
  return (
    <Paneel titel={kop} actie={knopBewaar}>
      <div className="mb-2 rounded-control bg-[#EDE3D0] px-3 py-2 text-2xs font-semibold uppercase tracking-wider text-inkt-body">Omschrijving</div>
      {vakkenBlok}
    </Paneel>
  )
}

function NieuweRegel({ waarde, zet, opdracht, werksoort, bezig, onBewaar, onAnnuleer, onFiche }: {
  waarde: NieuwVorm; zet: (v: NieuwVorm) => void; opdracht: boolean; werksoort: string
  bezig: boolean; onBewaar: () => void; onAnnuleer: () => void; onFiche?: () => void
}) {
  // Een artikel of een vrije omschrijving (Tom 9 dec): een vrije lijn komt niet in de artikellijst.
  const kanBewaren = !!waarde.artikel || !!waarde.omschrijving.trim()
  const [nieuwArtikel, zetNieuwArtikel] = useState<string | null>(null)
  const magNieuw = useMagArtikelMaken()
  // Focus the article picker of every new line so you can type straight on (Tom 10 dec, TS-06 L88).
  const vorm = useRef<HTMLFormElement>(null)
  useEffect(() => { if (!opdracht) vorm.current?.querySelector('input')?.focus() }, [opdracht])
  // Enter flow (Tom 11 dec, TS-06 L94): choosing an article jumps to Aantal, Enter there adds the line, and the
  // emptied line gets the focus back in the article picker, so the next line is ready right away.
  const naarAantal = () => window.setTimeout(() => {
    const v = vorm.current?.querySelector<HTMLInputElement>('input[data-veld="aantal"]'); v?.focus(); v?.select()
  }, 0)
  const leegNu = !waarde.artikel && !waarde.omschrijving
  useEffect(() => { if (!opdracht && leegNu) window.setTimeout(() => vorm.current?.querySelector('input')?.focus(), 0) }, [leegNu]) // eslint-disable-line react-hooks/exhaustive-deps
  useEscAnnuleer(!opdracht && nieuwArtikel === null, onAnnuleer)
  // Opdracht: enkel vrije tekst, elke lijn een eigen regel (Tom 6 dec).
  if (opdracht) {
    const aantal = waarde.omschrijving.split('\n').filter(l => l.trim()).length
    return (
      <form className="grid grid-cols-1 gap-3 py-1 md:grid-cols-6" onSubmit={e => { e.preventDefault(); if (kanBewaren) onBewaar() }}>
        <label className="md:col-span-4">
          <span className="mb-1.5 block text-sm font-semibold text-inkt-body">Opdracht</span>
          <textarea autoFocus rows={3} value={waarde.omschrijving} placeholder={OPDRACHT_VOORBEELD[werksoort] ?? ''}
            onChange={e => zet({ ...waarde, omschrijving: e.target.value })}
            className="focusring w-full rounded-control border border-inkt/15 bg-white px-3 py-2 text-sm" />
        </label>
        <div className="space-y-3 md:col-span-2">
          <Selecteer label="Soort" value={waarde.opdrachtSoort} onChange={e => zet({ ...waarde, opdrachtSoort: e.target.value })}>
            <option value="">Geen</option>
            {OPDRACHTSOORTEN.map(o => <option key={o.waarde} value={o.waarde}>{o.tekst}</option>)}
          </Selecteer>
          <Invoer label="Gepland" optioneel type="date" value={waarde.geplandeDatum} onChange={e => zet({ ...waarde, geplandeDatum: e.target.value })} />
        </div>
        <div className="flex justify-end gap-2 md:col-span-6">
          <Knop type="button" variant="ghost" onClick={onAnnuleer}>Annuleren</Knop>
          <Knop type="submit" variant="primair" disabled={bezig || !kanBewaren}>
            {aantal > 1 ? `${aantal} regels toevoegen` : 'Toevoegen'}</Knop>
        </div>
      </form>
    )
  }
  return (
    <>
    <form ref={vorm} className="grid grid-cols-1 gap-3 py-1 md:grid-cols-12" onSubmit={e => { e.preventDefault(); if (kanBewaren) onBewaar() }}>
      {/* Article narrower so ⋯ fits at the end of the row (Tom 10 dec, TS-06 L90). */}
      <div className="md:col-span-4">
        {/* Gekozen artikel: de omschrijving is de naam uit de artikellijst en ligt vast (Tom 10 dec, TS-06 L84). */}
        <ArtikelKiezer label="Artikel" waarde={waarde.artikel}
          onKies={a => { zet({ ...waarde, artikel: a, omschrijving: a ? a.naam : '' }); if (a) naarAantal() }}
          onVrij={t => zet({ ...waarde, artikel: null, omschrijving: t })}
          onNieuw={magNieuw ? t => zetNieuwArtikel(t) : undefined} />
        {!waarde.artikel && waarde.omschrijving.trim() && <p className="mt-1 text-xs text-inkt-muted">Vrije lijn: komt niet in de artikellijst.</p>}
      </div>
      <Invoer label="Omschrijving" className="md:col-span-5" value={waarde.omschrijving} readOnly={!!waarde.artikel}
        title={waarde.artikel ? 'Komt uit de artikellijst; kies een ander artikel om ze te wijzigen.' : undefined}
        onChange={e => { if (!waarde.artikel) zet({ ...waarde, omschrijving: e.target.value }) }} />
      <Invoer label="Aantal" className="md:col-span-2" inputMode="decimal" value={waarde.aantal} onChange={e => zet({ ...waarde, aantal: e.target.value })}
        data-veld="aantal"
        onKeyDown={e => { if ((e.key === 'Enter' || (e.key === 'Tab' && !e.shiftKey)) && kanBewaren && !bezig) { e.preventDefault(); onBewaar() } }} />
      <div className="flex items-end md:col-span-1">
        <button type="button" disabled={!kanBewaren || bezig} onClick={() => onFiche?.()}
          title="Lijn toevoegen en de productfiche openen" aria-label="Lijn toevoegen en de productfiche openen"
          className="focusring mb-1 inline-flex h-10 w-10 items-center justify-center rounded-control text-inkt-muted transition hover:bg-bronze-500/10 hover:text-bronze-600 disabled:opacity-40">
          <MoreHorizontal size={16} />
        </button>
      </div>
      {/* Geen Hoort bij: een nieuwe regel komt bij het subproject dat bovenaan gekozen is (Tom 6 dec). */}
      {opdracht && <Fragment>
        <Selecteer label="Soort" value={waarde.opdrachtSoort} onChange={e => zet({ ...waarde, opdrachtSoort: e.target.value })}>
          <option value="">Geen</option>
          {OPDRACHTSOORTEN.map(o => <option key={o.waarde} value={o.waarde}>{o.tekst}</option>)}
        </Selecteer>
        <Invoer label="Gepland" optioneel type="date" value={waarde.geplandeDatum} onChange={e => zet({ ...waarde, geplandeDatum: e.target.value })} />
      </Fragment>}
      <div className="flex justify-end gap-2 md:col-span-12">
        <Knop type="button" variant="ghost" onClick={onAnnuleer}>Annuleren</Knop>
        <Knop type="submit" variant="primair" disabled={bezig || !kanBewaren}>Toevoegen</Knop>
      </div>
    </form>
    <NieuwArtikel open={nieuwArtikel !== null} naam={nieuwArtikel ?? ''} rubriek={waarde.rubriek} onSluit={() => zetNieuwArtikel(null)}
      onKlaar={a => { zet({ ...waarde, artikel: a, omschrijving: a.naam }); zetNieuwArtikel(null) }} />
    </>
  )
}

// Compacte statuskiezer: toont de code als een gekleurde pil en opent bij een
// klik de lijst met de volledige namen. Geen zwarte achtergrond.
export function StatusKiezer({ regel, opties, bezig, onKies }: {
  regel: Projectregel; opties: StatusDef[]; bezig: boolean; onKies: (code: string | null) => void
}) {
  const [open, zetOpen] = useState(false)
  const wortel = useRef<HTMLDivElement>(null)
  const paneel = useRef<HTMLDivElement>(null)
  useEffect(() => {
    if (!open) return
    const buiten = (e: MouseEvent) => {
      const doel = e.target as Node
      if (wortel.current?.contains(doel) || paneel.current?.contains(doel)) return
      zetOpen(false)
    }
    document.addEventListener('mousedown', buiten)
    return () => document.removeEventListener('mousedown', buiten)
  }, [open])
  const huidig = regel.status ? opties.find(x => x.code === regel.status) : undefined
  return (
    <div ref={wortel} className="relative inline-block">
      <button type="button" disabled={bezig} onClick={() => zetOpen(!open)}
        title={huidig?.label ?? 'Status kiezen'}
        className={clsx('focusring inline-flex h-7 min-w-[48px] items-center justify-center rounded-control border px-2 text-xs font-bold transition',
          !huidig && 'border-dashed border-corten-600/60 bg-corten-600/[.06] text-corten-600 hover:bg-corten-600/[.12]')}
        style={huidig ? { background: huidig.bg, color: huidig.text, borderColor: huidig.text + '33' } : undefined}>
        {/* Zonder status valt de knop op met een gestippelde roestkleur: hier moet nog iets gekozen worden (Tom 6 dec). */}
        {huidig ? huidig.code : 'Kies'}
      </button>
      <Zwevend anker={wortel} open={open} paneel={paneel} uitlijning="links" breedte={288} maxHoogte={460}>
        {/* Breed genoeg zodat elke status op één lijn past (Tom 7 dec). */}
        <ul className="text-left">
          <li>
            <button type="button" onClick={() => { onKies(null); zetOpen(false) }}
              className="flex w-full items-center gap-2 px-3 py-1.5 text-left text-sm text-inkt-muted hover:bg-inkt/[.05]">Geen</button>
          </li>
          {opties.map(st => (
            <li key={st.code}>
              <button type="button" onClick={() => { onKies(st.code); zetOpen(false) }}
                className="flex w-full items-center gap-2 px-3 py-1.5 text-left text-sm hover:bg-inkt/[.05]">
                <span className="inline-flex h-5 min-w-[42px] shrink-0 items-center justify-center rounded-[4px] text-[11px] font-bold"
                  style={{ background: st.bg, color: st.text }}>{st.code}</span>
                <span className="whitespace-nowrap text-inkt-body">{st.label}</span>
              </button>
            </li>
          ))}
        </ul>
      </Zwevend>
    </div>
  )
}

/* Band op de kop van Afsluitingen en Hekwerk (Tom 6 dec): model, materiaal,
   doorzichtigheid en gewicht. Geldt voor het subproject dat bovenaan gekozen is
   (of Algemeen). De behandeling staat per lijn (BehandelingKnop). */
/* Inschatting bij de opdracht van de plaatsing (Tom 7 dec): aantal plaatsers, geschatte uren
   werk en transport. Bewaart bij het verlaten van een vak. Transport is voorlopig vrije tekst;
   dat kan later een keuzelijst worden. */
function InschattingBand({ kenmerk, onWijzig, vast, mensen = 'Plaatsers' }: { kenmerk: Kenmerk; onWijzig: (k: Kenmerk) => void; vast?: boolean; mensen?: string }) {
  const [plaatsers, zetPlaatsers] = useState(kenmerk.aantalPlaatsers?.toString() ?? '')
  const [dagen, zetDagen] = useState(kenmerk.dagenWerk?.toString() ?? '')
  const [uren, zetUren] = useState(kenmerk.urenWerk?.toString().replace('.', ',') ?? '')
  const [transport, zetTransport] = useState(kenmerk.transport ?? '')
  useEffect(() => {
    zetPlaatsers(kenmerk.aantalPlaatsers?.toString() ?? '')
    zetDagen(kenmerk.dagenWerk?.toString() ?? '')
    zetUren(kenmerk.urenWerk?.toString().replace('.', ',') ?? '')
    zetTransport(kenmerk.transport ?? '')
  }, [kenmerk.subprojectId, kenmerk.aantalPlaatsers, kenmerk.dagenWerk, kenmerk.urenWerk, kenmerk.transport])
  const getal = (t: string) => { const n = Number(t.replace(',', '.')); return t.trim() && Number.isFinite(n) ? n : null }
  const bewaar = () => {
    const nieuw = { aantalPlaatsers: getal(plaatsers) != null ? Math.round(getal(plaatsers)!) : null, dagenWerk: getal(dagen), urenWerk: getal(uren), transport: transport.trim() || null }
    if (nieuw.aantalPlaatsers === (kenmerk.aantalPlaatsers ?? null) && nieuw.dagenWerk === (kenmerk.dagenWerk ?? null) && nieuw.urenWerk === (kenmerk.urenWerk ?? null)
      && nieuw.transport === (kenmerk.transport ?? null)) return
    onWijzig({ ...kenmerk, ...nieuw })
  }
  const vak = (label: string, waarde: string, zet: (v: string) => void, breedte: string, props: Record<string, string> = {}) => (
    <label className="flex flex-none items-center gap-1.5">
      <span className="text-[11px] font-semibold uppercase tracking-wider text-inkt-faint">{label}</span>
      <input value={waarde} disabled={vast} onChange={e => zet(e.target.value)} onBlur={bewaar}
        onKeyDown={e => { if (e.key === 'Enter') (e.target as HTMLInputElement).blur() }} {...props}
        className={clsx('focusring h-8 rounded-control border border-inkt/15 bg-vlak-surface px-2 text-sm font-normal text-inkt disabled:opacity-60', breedte)} />
    </label>
  )
  const eenheid = (naam: string, waarde: string, zet: (v: string) => void, label: string, modus: 'numeric' | 'decimal') => (
    <span className="flex items-center gap-1">
      <input value={waarde} disabled={vast} aria-label={label} inputMode={modus}
        onChange={e => zet(e.target.value)} onBlur={bewaar}
        onKeyDown={e => { if (e.key === 'Enter') (e.target as HTMLInputElement).blur() }}
        className="focusring h-8 w-12 rounded-control border border-inkt/15 bg-vlak-surface px-2 text-sm font-normal text-inkt disabled:opacity-60" />
      <span className="text-xs font-normal text-inkt-muted">{naam}</span>
    </span>
  )
  return (
    <span className="ml-4 flex flex-wrap items-center gap-x-4 gap-y-2">
      {vak(mensen, plaatsers, v => zetPlaatsers(v.replace(/\D/g, '').slice(0, 2)), 'w-14', { inputMode: 'numeric' })}
      {/* Werktijd in dagen en uren (Tom 7 dec). */}
      <span className="flex flex-none items-center gap-1.5">
        <span className="text-[11px] font-semibold uppercase tracking-wider text-inkt-faint">Werktijd</span>
        {eenheid('dagen', dagen, v => zetDagen(v.replace(/\D/g, '').slice(0, 3)), 'Dagen', 'numeric')}
        {eenheid('uren', uren, v => zetUren(v.replace(/[^\d,.]/g, '').slice(0, 5)), 'Uren', 'decimal')}
      </span>
      {vak('Transport', transport, v => zetTransport(v.slice(0, 200)), 'w-44')}
    </span>
  )
}

function KenmerkBand({ kenmerk, onWijzig, vast }: { kenmerk: Kenmerk; onWijzig: (k: Kenmerk) => void; vast?: boolean }) {
  const zet = (veld: keyof Kenmerk, waarde: string) => onWijzig({ ...kenmerk, [veld]: waarde || null })
  const veld = (label: string, sleutelVeld: keyof Kenmerk, opties: { waarde: string; tekst: string }[], breedte: string) => (
    <label className="flex flex-none items-center gap-1.5">
      <span className="text-[11px] font-semibold uppercase tracking-wider text-inkt-faint">{label}</span>
      <Selecteer klein disabled={vast} className={breedte} value={(kenmerk[sleutelVeld] as string | null | undefined) ?? ''}
        onChange={e => zet(sleutelVeld, e.target.value)}>
        <option value="">Kies</option>
        {opties.map(o => <option key={o.waarde} value={o.waarde}>{o.tekst}</option>)}
      </Selecteer>
    </label>
  )
  return (
    <div className="ml-6 flex flex-1 flex-wrap items-center gap-x-3 gap-y-2 xl:flex-nowrap">
      {/* Enkel nog Type (EV, DV, ...) bij Hekwerk; model, materiaal, doorzichtigheid en gewicht
          staan per lijn in de productfiche (Tom 6 dec, migratie 0065). */}
      {kenmerk.rubriek === 'hekwerk' && veld('Type', 'poorttype', POORTTYPES, 'w-24')}
    </div>
  )
}

// Samenvatting van de productfiche van een lijn voor de kolom Details.
// Alles wat in de productfiche van een lijn is ingevuld, als korte tekst (Tom 8 dec):
// getoond onder de lijn in het artikelpaneel van de planning. Lege velden vallen weg.
export function ficheTekst(r: Projectregel) {
  const kies = (lijst: { waarde: string; tekst: string }[], w?: string | null) => w ? lijst.find(o => o.waarde === w)?.tekst ?? w : null
  const maat = r.maatStandaard ? 'Standaardmaat'
    : maatTekst(r)
  const met = (t: string | null, toe?: string | null) => t && toe ? `${t} (${toe})` : t
  return [
    r.model, kies(MATERIALEN, r.materiaal), maat, kies(DOORZICHTIGHEDEN, r.doorzichtigheid), kies(GEWICHTEN, r.gewicht),
    r.leverancier ? `Leverancier ${r.leverancier}` : null,
    kies(VOORBEHANDELINGEN, r.voorbehandeling),
    r.ralCode ? `RAL ${r.ralCode}` : null,
    r.lakklasse ? `Lakklasse ${kies(LAKKLASSEN, r.lakklasse)}` : null
  ].filter(Boolean).join(' · ')
}
// Verzinkerij en lakkerij van een lijn, apart en goed zichtbaar (Tom 8 dec, 0103).
export function toeleverancierTekst(r: Projectregel) {
  return [
    r.toeleverancierVoorbehandeling ? `Verzinkerij ${r.toeleverancierVoorbehandeling}` : null,
    r.toeleverancierLakwerk ? `Lakkerij ${r.toeleverancierLakwerk}` : null
  ].filter(Boolean).join(' · ')
}

export function behandelingTekst(r: Projectregel) {
  const maat = r.maatStandaard ? 'Standaardmaat'
    : maatTekst(r)
  return [
    r.model, MATERIALEN.find(o => o.waarde === r.materiaal)?.tekst, maat,
    VOORBEHANDELINGEN.find(o => o.waarde === r.voorbehandeling)?.tekst,
    r.ralCode ? `RAL ${r.ralCode}` : null,
    r.lakklasse ? `Lakklasse ${r.lakklasse}` : null
  ].filter(Boolean).join(' · ')
}

/* Behandeling van één lijn (Tom 6 dec): icoontje in de rij, opent een popup met
   voorbehandeling en lakken (RAL-code, lakklasse). Brons als er iets gekozen is. */
function BehandelingKnop({ regel, onBewaar, alleenLezen, onKoppel, autoOpen, onGeopend }: { regel: Projectregel; onBewaar: (v: Productfiche) => void; alleenLezen?: boolean
  autoOpen?: boolean; onGeopend?: () => void
  // Vrije lijn later als blijvend artikel opslaan (Tom 9 dec).
  onKoppel?: (a: ArtikelKeuze) => void }) {
  const [alsArtikel, zetAlsArtikel] = useState(false)
  const magNieuw = useMagArtikelMaken()
  const [open, zetOpen] = useState(false)
  const notitie = useRef<NotitieHandle>(null)
  const leeg = (v?: string | number | null) => v == null ? '' : String(v)
  const uit = (r: Projectregel) => ({
    model: leeg(r.model), materiaal: leeg(r.materiaal), breedte: leeg(r.breedteMm), hoogte: leeg(r.hoogteMm), diepte: leeg(r.diepteMm),
    breedte2: leeg(r.tweedeBreedteMm), hoogte2: leeg(r.tweedeHoogteMm), diepte2: leeg(r.tweedeDiepteMm),
    standaard: !!r.maatStandaard, doorzichtigheid: leeg(r.doorzichtigheid), gewicht: leeg(r.gewicht),
    voorbehandeling: leeg(r.voorbehandeling), toeVoor: leeg(r.toeleverancierVoorbehandeling),
    ralCode: leeg(r.ralCode), lakklasse: leeg(r.lakklasse), toeLak: leeg(r.toeleverancierLakwerk),
    leverancier: leeg(r.leverancier), commentaar: leeg(r.commentaar)
  })
  const [vorm, zetVorm] = useState(uit(regel))
  // Opened right after ⋯ on a new line (TS-06 L90).
  useEffect(() => { if (autoOpen) { zetVorm(uit(regel)); zetOpen(true); onGeopend?.() } }, [autoOpen]) // eslint-disable-line react-hooks/exhaustive-deps
  // Toeleveranciers kiezen uit een lijst die Jef beheert (Tom 8 dec, 0103).
  const [beheer, zetBeheer] = useState<'verzinkerij' | 'lakkerij' | null>(null)
  const samenvatting = behandelingTekst(regel)
  const dv = isDubbeleVleugel(regel.omschrijving)
  const getal = (v: string) => v.trim() ? Number(v.replace(/\D/g, '')) || null : null
  // Label boven het veld en blokken in een crème vlak (layout A, Tom 7 dec).
  const veld = (label: string, inhoud: ReactNode) => (
    <div className="min-w-0"><span className="mb-1 block text-xs font-semibold text-inkt-muted">{label}</span>{inhoud}</div>
  )
  const blok = (titel: string, Icoon: typeof Box, inhoud: ReactNode) => (
    <section className="rounded-card bg-[#F3EEE4] p-4">
      <h3 className="mb-3 flex items-center gap-1.5 text-sm font-semibold text-bronze-600"><Icoon size={15} />{titel}</h3>
      {inhoud}
    </section>
  )
  const keuze = (sleutel: 'materiaal' | 'doorzichtigheid' | 'gewicht' | 'voorbehandeling' | 'lakklasse', opties: { waarde: string; tekst: string }[]) => (
    <Selecteer value={vorm[sleutel]} onChange={e => zetVorm({ ...vorm, [sleutel]: e.target.value })}>
      <option value="">Kies</option>
      {opties.map(o => <option key={o.waarde} value={o.waarde}>{o.tekst}</option>)}
    </Selecteer>
  )
  const tekst = (sleutel: 'model' | 'toeVoor' | 'toeLak' | 'leverancier' | 'commentaar') => (
    <Invoer value={vorm[sleutel]} onChange={e => zetVorm({ ...vorm, [sleutel]: e.target.value })} />
  )
  return (
    <>
      <button type="button" aria-label="Productfiche" title={samenvatting || 'Productfiche'}
        onClick={() => { zetVorm(uit(regel)); zetOpen(true) }}
        className={clsx('focusring inline-flex h-8 w-8 items-center justify-center rounded-control transition',
          samenvatting ? 'bg-bronze-500/15 text-bronze-600' : 'text-inkt-muted hover:text-bronze-600')}>
        {/* Drie puntjes in plaats van het verfpotje (Tom 7 dec); opent de productfiche. */}
        <MoreHorizontal size={16} />
      </button>
      {/* Layout A (Tom 7 dec): bosgroene kop met de productnaam, twee kolommen met
          Product links en Voorbehandeling en Lakken rechts, labels boven de velden,
          commentaar over de volle breedte en een voetbalk met de knoppen. */}
      <Modaal open={open} titel={regel.omschrijving || 'Product'} donkereKop extraBreed
        onderTitel={[regel.artikelCode, RUBRIEKEN.find(x => x.sleutel === regel.rubriek)?.titel].filter(Boolean).join(' · ')}
        onSluit={() => zetOpen(false)}>
        <form onSubmit={e => {
          e.preventDefault()
          // Getypt commentaar gaat mee met Opslaan (TS-06 L85).
          void notitie.current?.bewaarOpen().catch(() => undefined)
          const n = (v: string) => v.trim() || null
          onBewaar({
            // Geen vinkje Standaard meer (Tom 7 dec): enkel de maten.
            model: n(vorm.model), materiaal: n(vorm.materiaal), maatStandaard: false,
            breedteMm: getal(vorm.breedte), hoogteMm: getal(vorm.hoogte), diepteMm: getal(vorm.diepte),
            // Wing 2 takes the sizes of wing 1 unless changed (TS-06 L93).
            tweedeBreedteMm: dv ? getal(vorm.breedte2) ?? getal(vorm.breedte) : null,
            tweedeHoogteMm: dv ? getal(vorm.hoogte2) ?? getal(vorm.hoogte) : null,
            tweedeDiepteMm: dv ? getal(vorm.diepte2) ?? getal(vorm.diepte) : null,
            doorzichtigheid: n(vorm.doorzichtigheid), gewicht: n(vorm.gewicht),
            voorbehandeling: n(vorm.voorbehandeling), toeleverancierVoorbehandeling: n(vorm.toeVoor),
            ralCode: n(vorm.ralCode), lakklasse: n(vorm.lakklasse), toeleverancierLakwerk: n(vorm.toeLak),
            leverancier: n(vorm.leverancier), commentaar: n(vorm.commentaar)
          })
          zetOpen(false)
        }}>
          <fieldset disabled={alleenLezen} className="contents">
          <div className="space-y-4 px-6 py-5">
            <div className="grid gap-4 md:grid-cols-2">
              {blok('Product', Box, (
                <div className="grid grid-cols-2 gap-3">
                  {/* Geen model, doorzichtigheid of gewicht op artikelniveau (Tom 8 dec): die horen bij het (sub)project. */}
                  <div className="col-span-2">{veld('Materiaal', keuze('materiaal', MATERIALEN))}</div>
                  <div className="col-span-2">{veld('B x H x D (mm)', (
                    <div className="space-y-2">
                      {/* A double wing (DV) gets a row per wing (Tom 11 dec, TS-06 L93). */}
                      {(dv ? [['breedte', 'hoogte', 'diepte'], ['breedte2', 'hoogte2', 'diepte2']] as const : [['breedte', 'hoogte', 'diepte']] as const).map((rij, ri) => (
                        <div key={ri} className="flex items-center gap-2">
                          {dv && <span className="w-16 flex-none text-xs font-semibold text-inkt-muted">Vleugel {ri + 1}</span>}
                          {rij.map((k, ki) => {
                            const eerste = (['breedte', 'hoogte', 'diepte'] as const)[ki]
                            return (
                              <input key={k} inputMode="numeric" value={vorm[k]}
                                placeholder={ri === 1 && vorm[eerste] ? vorm[eerste] : eerste[0].toUpperCase()}
                                aria-label={dv ? `${eerste} vleugel ${ri + 1}` : eerste} onChange={e => zetVorm({ ...vorm, [k]: e.target.value.replace(/\D/g, '') })}
                                className="focusring h-10 w-24 min-w-0 rounded-control border border-inkt/15 bg-white px-2 text-center text-sm disabled:opacity-40" />
                            )
                          })}
                        </div>
                      ))}
                    </div>
                  ))}</div>
                  <div className="col-span-2">{veld('Leverancier', tekst('leverancier'))}</div>
                </div>
              ))}
              <div className="space-y-4">
                {blok('Voorbehandeling', ShieldCheck, (
                  <div className="grid grid-cols-2 gap-3">
                    {veld('Behandeling', keuze('voorbehandeling', VOORBEHANDELINGEN))}
                    {veld('Verzinkerij', <ToeleverancierKeuze soort="verzinkerij" waarde={vorm.toeVoor} onKies={v => zetVorm({ ...vorm, toeVoor: v })} onBeheer={() => zetBeheer('verzinkerij')} />)}
                  </div>
                ))}
                {blok('Lakken', PaintBucket, (
                  <div className="grid grid-cols-2 gap-3">
                    {/* Geen lakklasse per artikellijn (Tom 10 dec, TS-06 L87): die hoort bij de poort en volgt later uit het model. */}
                    {veld('RAL-code', <RalKiezer waarde={vorm.ralCode} onKies={c => zetVorm({ ...vorm, ralCode: c })} />)}
                    {veld('Lakkerij', <ToeleverancierKeuze soort="lakkerij" waarde={vorm.toeLak} onKies={v => zetVorm({ ...vorm, toeLak: v })} onBeheer={() => zetBeheer('lakkerij')} />)}
                  </div>
                ))}
              </div>
            </div>
          </div>
          </fieldset>
          {/* Commentaar is hetzelfde journaal als het ballonnetje in de planning (Tom 7 dec, 0085):
              met tijdstip en auteur, ook toe te voegen als de fiche alleen te lezen is. */}
          <div className="px-6 pb-5">
            <div className="mb-1.5 text-sm font-semibold text-inkt">Commentaar</div>
            <NotitieJournaal ref={notitie} regelId={regel.id} compact zonderKnop={!alleenLezen} />
          </div>
          <div className="sticky bottom-0 flex justify-end gap-2 border-t border-inkt/10 bg-[#F7F2E8] px-6 py-3">
            {!regel.artikelId && onKoppel && magNieuw && !alleenLezen && (
              <Knop type="button" variant="secundair" className="mr-auto" onClick={() => zetAlsArtikel(true)}>Opslaan als artikel</Knop>
            )}
            <Knop type="button" variant="ghost" onClick={() => zetOpen(false)}>{alleenLezen ? 'Sluiten' : 'Annuleren'}</Knop>
            {!alleenLezen && <Knop type="submit" variant="primair">Opslaan</Knop>}
          </div>
        </form>
      </Modaal>
      <ToeleveranciersBeheer open={!!beheer} soort={beheer ?? undefined} onSluit={() => zetBeheer(null)} />
      <NieuwArtikel open={alsArtikel} naam={regel.omschrijving} rubriek={regel.rubriek} onSluit={() => zetAlsArtikel(false)}
        onKlaar={a => { onKoppel?.(a); zetAlsArtikel(false); zetOpen(false) }} />
    </>
  )
}

/* Drie werkkaarten onder de subprojecten (Tom 6 dec, voorstel A): de stand van de
   plaatsing, herstelling en onderhoud van het gekozen subproject (leeg = het hele
   project). Klik opent de bon op Veld; zonder bon maakt Toevoegen er een aan. */
/* Boom links van de rubrieken (Tom 7 dec): Volledig project en elk subproject, elk met
   Plaatsing, Herstelling en Onderhoud en het aantal lijnen. Zonder subprojecten enkel de
   drie werksoorten. Kiezen zet het filter (subproject) en de werksoort tegelijk. */
function ProjectBoom({ subprojecten, regels, filter, werkTab, bewerkbaar, onKies, onNieuw, onBewerk, onVerwijder, typering, onBewerkProject }: {
  subprojecten: Sub[]; regels: Projectregel[]; filter: string; werkTab: LsbType; bewerkbaar: boolean
  onKies: (filter: string, t: LsbType) => void; onNieuw: () => void; onBewerk: (s: Sub) => void; onVerwijder: (s: Sub) => void
  typering: Hoofdproject; onBewerkProject: () => void
}) {
  const soorten = (f: string, ingesprongen: boolean) => WERK_SOORTEN.map(({ type, titel, icoon: Icoon }) => {
    const aan = filter === f && werkTab === type
    return (
      <li key={type}>
        <button type="button" onClick={() => onKies(f, type)} aria-current={aan}
          className={clsx('focusring flex w-full items-center gap-2 rounded-control py-1.5 pr-2 text-left text-sm transition',
            ingesprongen ? 'pl-7' : 'pl-2',
            aan ? 'bg-bronze-500/15 font-semibold text-bronze-600' : 'text-inkt-body hover:bg-bronze-500/[.06]')}>
          <Icoon size={15} className={aan ? 'text-bronze-600' : 'text-inkt-faint'} />{titel}
          {/* Geen aantallen meer achter de werksoorten in de boom (Tom 7 dec). */}
        </button>
      </li>
    )
  })
  // Model, algemene info en kleur staan niet meer onder de naam; een klik op de naam toont
  // ze in een klein kaartje (Tom 7 dec).
  const kop = (f: string, naam: string, t: Typering, s?: Sub) => (
    <BoomKop key={f || 'project'} naam={naam} actief={filter === f} onKies={() => onKies(f, werkTab)}
      typering={t} afgeleid={afgeleideKleur(regels.filter(r => (r.subprojectId ?? null) === (s?.id ?? null)))} gegevens={s ?? typering} hoofd={!s}
      knoppen={bewerkbaar ? (
        <span className="flex flex-none opacity-60 group-hover:opacity-100">
          {s ? <>
            <PotloodKnop label="Subproject bewerken" onClick={() => onBewerk(s)} />
            <VuilbakKnop onClick={() => onVerwijder(s)} />
          </> : <PotloodKnop label="Hoofdproject bewerken" onClick={onBewerkProject} />}
        </span>
      ) : null} />
  )
  return (
    <nav aria-label="Subprojecten en werksoorten" className="w-60 flex-none rounded-card border border-inkt/[.07] bg-vlak-surface p-2 shadow-sm">
      {/* Hoofdproject (vroeger Volledig project) staat er altijd, met dezelfde gegevens en
          hetzelfde kaartje als een subproject (Tom 7 dec). */}
      {kop('', 'Hoofdproject', typering)}
      <ul>{soorten('', true)}</ul>
      {subprojecten.length > 0 && (
        <>
          {subprojecten.map(s => (
            <div key={s.id}>
              {kop(`s:${s.id}`, s.naam, s, s)}
              <ul>{soorten(`s:${s.id}`, true)}</ul>
            </div>
          ))}
        </>
      )}
      {bewerkbaar && (
        <button type="button" onClick={onNieuw}
          className="focusring mt-3 flex w-full items-center justify-center gap-1 rounded-control border border-dashed border-inkt/25 py-2 text-sm font-semibold text-inkt-muted hover:border-bronze-500 hover:text-bronze-600">
          <Plus size={14} /> Subproject</button>
      )}
    </nav>
  )
}

/* Naam in de boom (Tom 7 dec): een klik kiest het (sub)project en toont een klein kaartje met
   model, algemene info, kleur, locatie, soort, type en werfadres; voor het hoofdproject ook de naam. */
function BoomKop({ naam, actief, onKies, typering, afgeleid, gegevens, hoofd, knoppen }: {
  naam: string; actief: boolean; onKies: () => void; typering: Typering; afgeleid: string | null
  gegevens: { naam?: string | null; locatie?: string | null; soort?: string | null; type?: string | null; werfadres?: string | null }
  hoofd: boolean; knoppen: ReactNode
}) {
  const [open, zetOpen] = useState(false)
  const anker = useRef<HTMLButtonElement>(null)
  useEscAnnuleer(open, () => zetOpen(false))
  // Kleur: elk onderdeel (voorbehandeling, RAL, lakklasse) op een eigen lijn (Tom 7 dec).
  const kleurTekst = typering.ralCode
    ? [`RAL ${typering.ralCode}`, typering.lakklasse ? `Lakklasse ${typering.lakklasse}` : null, glansTekst(typering.glansgraad)].filter(Boolean).join(' · ')
    : typering.kleur || afgeleid
  const kleur = kleurTekst ? (
    <span className="block space-y-0.5">
      {kleurTekst.split(' / ').map((combinatie, i) => (
        <span key={i} className={clsx('block', i > 0 && 'border-t border-inkt/[.07] pt-1')}>
          {/* RAL en lakklasse op één lijn, met een komma (Tom 8 dec). */}
          {combinatie.split(' · ').join(', ')}
        </span>
      ))}
      {!typering.kleur && !typering.ralCode && <span className="block text-2xs text-inkt-faint">uit de productfiches</span>}
    </span>
  ) : null
  const rijen: [string, ReactNode][] = [
    ...(hoofd ? [['Naam', gegevens.naam] as [string, ReactNode]] : []),
    ['Product', algemeneInfoTekst(typering)],
    ['Model', typering.model],
    ['Materiaal', materiaalTekst(typering.materiaal)],
    ['Maten', matenTekst(typering)],
    ['Aanvulling', typering.aanvulling],
    ['Doorzichtigheid', doorzichtTekst(typering.doorzichtigheid)],
    ['Kleur', kleur],
    ['Locatie', gegevens.locatie],
    ['Soort', SOORTEN.find(x => x.waarde === gegevens.soort)?.tekst],
    ['Type', gegevens.type],
    ['Werfadres', gegevens.werfadres]
  ]
  const gevuld = rijen.filter(([, w]) => w)
  return (
    <div className={clsx('group mt-2 flex items-center gap-1 rounded-control px-2 py-1 first:mt-0', actief && 'text-bronze-600')}>
      <button ref={anker} type="button" onClick={() => { onKies(); zetOpen(!open) }} aria-expanded={open}
        onBlur={e => { if (!(e.relatedTarget as Element | null)?.closest?.('[data-zwevend]')) zetOpen(false) }}
        className="focusring min-w-0 flex-1 truncate text-left text-sm font-semibold text-inkt">{naam}</button>
      {knoppen}
      <Zwevend anker={anker} open={open} breedte={440} maxHoogte={480}>
        <div className="p-4 text-sm">
          <div className="mb-3 flex items-center justify-between gap-3 border-b border-inkt/[.07] pb-2">
            <span className="font-semibold text-inkt">{naam}</span>
            <button type="button" aria-label="Sluiten" title="Sluiten" onClick={() => zetOpen(false)}
              className="focusring -mr-1 flex h-7 w-7 items-center justify-center rounded-control text-inkt-muted hover:bg-inkt/[.06] hover:text-inkt"><X size={16} /></button>
          </div>
          {gevuld.length === 0 ? <p className="text-xs text-inkt-muted">Nog niets ingevuld. Vul de gegevens in met het potlood.</p> : (
            <dl className="space-y-2.5">
              {gevuld.map(([l, w]) => (
                <div key={l} className="grid grid-cols-[130px_1fr] items-baseline gap-4">
                  <dt className="text-2xs font-semibold uppercase tracking-wider text-inkt-faint">{l}</dt>
                  <dd className="leading-snug text-inkt-body">{w}</dd>
                </div>
              ))}
            </dl>
          )}
        </div>
      </Zwevend>
    </div>
  )
}

export const WERK_SOORTEN = [
  // Hamer voor plaatsing, moersleutel voor herstelling (Tom 7 dec).
  { type: 'plaatsing' as LsbType, titel: 'Plaatsing', icoon: Hammer },
  { type: 'herstelling' as LsbType, titel: 'Herstelling', icoon: Wrench },
  { type: 'onderhoud' as LsbType, titel: 'Onderhoud', icoon: CalendarClock }
]
function WerkKaarten({ subprojectId, bonnen, actief, onKies }: {
  projectId: string; subprojectId: string | null
  bonnen: Samenstelling['werkbonnen']; onFout: (f: unknown) => void
  actief: LsbType; onKies: (t: LsbType) => void
}) {
  return (
    <div role="tablist" className="flex items-end gap-1 border-b border-inkt/10">
      {WERK_SOORTEN.map(({ type, titel, icoon: Icoon }) => {
        // Enkel icoon en naam (Tom 6 dec): geen bonstatus of datum op het tabblad.
        const aan = actief === type
        return (
          <button key={type} type="button" role="tab" aria-selected={aan} onClick={() => onKies(type)}
            className={clsx('focusring relative flex h-[52px] flex-1 items-center rounded-t-card border border-t-[3px] px-4 text-left transition',
              aan
                ? '-mb-px border-inkt/10 border-b-[#F3EEE4] border-t-bronze-500 bg-[#F3EEE4]'
                : 'border-transparent bg-transparent hover:bg-inkt/[.03]')}>
            <span className={clsx('flex items-center gap-2 text-sm font-semibold', aan ? 'text-inkt' : 'text-inkt-muted')}>
              <Icoon size={16} className={aan ? 'text-bronze-600' : 'text-inkt-faint'} />{titel}</span>
          </button>
        )
      })}
    </div>
  )
}


/* Journaal (Tom 6 dec): elke bon van dit type voor het gekozen subproject, de jongste
   bovenaan, met datum, status, uitvoerder, uitgevoerde lijnen, de opmerking van wie het
   werk deed en de foto's. Klik op Open bon voor de volledige bon op Veld. */
type JournaalBon = {
  id: string; status: string; uitvoeringsdatum?: string | null; urenBegin?: string | null; urenEinde?: string | null
  opmerkingen?: string | null; plaatser: string; aangemaaktOp: string; auteur: string
  regels: { id: string; soort: string; omschrijving: string; aantal?: number | null; eenheid?: string | null; artikelCode?: string | null; projectregelId?: string | null }[]
  fotos: { id: string; moment: string; bestandsnaam: string; url?: string | null }[]
}
function Journaal({ projectId, type, subprojectId, onFout, onGewijzigd }: {
  projectId: string; type: LsbType; subprojectId: string | null; onFout: (e: unknown) => void; onGewijzigd: () => void
}) {
  const qc = useQueryClient()
  const [groot, zetGroot] = useState<string | null>(null)
  // Een aangemaakte herstelling of onderhoud wijzigen zolang de bon open staat; de bon volgt (Tom 7 dec).
  const [bewerkt, zetBewerkt] = useState<string | null>(null)
  const wijzig = useMutation({
    mutationFn: (v: { werkbonId: string; lijnen: { id?: string; tekst: string }[] }) =>
      api.put(`/projecten/${projectId}/bezoeken/${v.werkbonId}`, { lijnen: v.lijnen.map(l => ({ id: l.id ?? null, omschrijving: l.tekst })) }),
    onSuccess: () => { zetBewerkt(null); onGewijzigd(); qc.invalidateQueries({ queryKey: ['journaal'] }); qc.invalidateQueries({ queryKey: ['dossier-werkbonnen', projectId] }) },
    onError: onFout
  })
  const { data: alleBonnen } = useQuery({
    queryKey: ['journaal', projectId, type, subprojectId],
    queryFn: () => api.get<JournaalBon[]>(`/projecten/${projectId}/journaal?${new URLSearchParams({ type, ...(subprojectId ? { subprojectId } : {}) })}`)
  })
  const naam = type === 'herstelling' ? 'herstellingen' : 'onderhouden'
  const uur = (t?: string | null) => t ? t.slice(0, 5) : ''
  // Elke herstelling of onderhoud staat in het journaal zodra je op Aanmaken klikt, ook als
  // de bon nog open staat: met tijdstip en auteur, de jongste bovenaan (Tom 7 dec).
  const bonnen = alleBonnen ? [...alleBonnen].sort((a, b) => b.aangemaaktOp.localeCompare(a.aangemaaktOp)) : undefined
  const enkel = type === 'herstelling' ? 'herstelling' : 'onderhoud'
  // Inhoud van een bezoek: tijdstip, auteur, potlood, lijnen, opmerking en foto's.
  const inhoud = (b: JournaalBon, metTijd = true) => (
              <>
                <div className="flex flex-wrap items-center justify-between gap-3">
                  <div className="flex flex-wrap items-center gap-3">
                    {metTijd && <span className="text-sm font-semibold text-inkt">{tijdstip(b.aangemaaktOp)}</span>}
                    <span className="text-sm text-inkt-body">{b.auteur}</span>
                    {/* Geen status en planning meer in het journaal: enkel tijdstip en auteur (Tom 7 dec). */}
                  </div>
                  <span className="flex items-center gap-2">
                    {!['klantGetekend', 'verwerktInFacturatie'].includes(b.status) && bewerkt !== b.id && <PotloodKnop label="Wijzigen" onClick={() => zetBewerkt(b.id)} />}
                    {/* Geen Open bon meer in het journaal (Tom 7 dec); de bon staat in Veld. */}
                  </span>
                </div>
                {bewerkt === b.id ? (
                  <div className="mt-2">
                    <BezoekLijnen werksoort={type} knop="Opslaan" bezig={wijzig.isPending}
                      begin={b.regels.filter(r => r.soort === 'uitgevoerd_werk' && r.projectregelId).map(r => ({ id: r.projectregelId!, tekst: r.omschrijving }))}
                      onBewaar={l => wijzig.mutate({ werkbonId: b.id, lijnen: l })} onAnnuleer={() => zetBewerkt(null)} />
                  </div>
                ) : b.regels.length > 0 && (
                  <ul className="mt-2 space-y-0.5 text-sm text-inkt-body">
                    {b.regels.map(r => (
                      <li key={r.id} className="flex gap-2">
                        <span className="text-inkt-faint">•</span>
                        <span>{r.artikelCode && <span className="mr-1.5 font-mono text-xs text-inkt-muted">{r.artikelCode}</span>}{r.omschrijving}
                          {r.aantal != null && <span className="text-inkt-muted"> · {r.aantal}{r.eenheid ? ` ${r.eenheid}` : '×'}</span>}</span>
                      </li>
                    ))}
                  </ul>
                )}
                {b.opmerkingen && (
                  <blockquote className="mt-2 border-l-2 border-inkt/15 pl-3 text-sm italic text-inkt-body">
                    {b.opmerkingen}<span className="not-italic text-xs text-inkt-muted"> · {b.plaatser}</span></blockquote>
                )}
                {b.fotos.some(f => f.url) && (
                  <div className="mt-2 flex flex-wrap gap-2">
                    {b.fotos.filter(f => f.url).map(f => (
                      <button key={f.id} type="button" onClick={() => zetGroot(f.url!)} title={f.moment === 'na' ? 'Na' : 'Voor'}
                        className="focusring overflow-hidden rounded-control border border-inkt/10">
                        <img src={f.url!} alt={f.bestandsnaam} className="h-16 w-16 object-cover" />
                      </button>
                    ))}
                  </div>
                )}
              </>
  )
  const [laatste, ...ouder] = bonnen ?? []
  // De laatst aangemaakte bovenaan als eigen kaart met haar status; daaronder de oudere in het journaal (Tom 8 dec).
  return (
    <>
      {laatste && (
        <Paneel titel={
          <span className="flex flex-wrap items-baseline gap-3">
            {`Laatste ${enkel}`}
            <span className="text-sm font-normal text-inkt-muted">{tijdstip(laatste.aangemaaktOp)}</span>
            <Badge status={laatste.status} />
          </span>}>
          {inhoud(laatste, false)}
        </Paneel>
      )}
      <Paneel titel={laatste ? `Eerdere ${naam}` : `Journaal van de ${naam}`}>
        {!bonnen ? <p className="text-sm text-inkt-muted">Laden…</p>
          : bonnen.length === 0 ? <p className="text-sm text-inkt-muted">Nog geen {naam}.</p>
          : ouder.length === 0 ? <p className="text-sm text-inkt-muted">Geen eerdere {naam}.</p>
          : (
            <ol className="relative space-y-5 border-l-2 border-bronze-500/30 pl-6">
              {ouder.map(b => (
                <li key={b.id} className="relative">
                  <span className="absolute -left-[31px] top-1.5 h-3 w-3 rounded-full border-2 border-bronze-500 bg-vlak-surface" />
                  {inhoud(b)}
                </li>
              ))}
            </ol>
          )}
      </Paneel>
      <Modaal open={!!groot} titel="Foto" breed onSluit={() => zetGroot(null)}>
        {groot && <img src={groot} alt="" className="w-full rounded-control" />}
      </Modaal>
    </>
  )
}
