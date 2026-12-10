import { useEffect, useRef, useState } from 'react'
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { Link, useNavigate, useParams, useSearch } from '@tanstack/react-router'
import { FileText, Plus, Send, Trash2, X } from 'lucide-react'
import { clsx } from 'clsx'
import { api } from '../lib/api'
import { datum, euro } from '../lib/formaat'
import type { BtwTarief, Lead, Offerte, Offerteregel } from '../lib/types'
import VerzendWizard from './VerzendWizard'
import ArtikelOmschrijving from '../ArtikelOmschrijving'
import type { ArtikelKeuze } from '../ArtikelKiezer'
import NieuwArtikel, { useMagArtikelMaken } from '../NieuwArtikel'
import ProjectvoorstelPaneel, { type Groep, type VoorstelHandle } from './offerte/ProjectvoorstelPaneel'
import { ManueelVenster } from './offerte/OfferteRijActies'
import ContactHeader, { bewaarNaarBron, contactUit, KopChip, KopDetails } from '../ContactHeader'
import { buzz, Invoer, Knop, Melding, Modaal, PaginaKop, Paneel, PotloodKnop, useEscAnnuleer, TekstVak, Th, statusTekst } from '../ui'

/* Offerte editor (TS-05, opbouw Tom 2026-12-06).
   Algemeen: offertedatum (standaard vandaag), geldigheid in dagen, model, btw verlegd,
   korting op offerteniveau (% of €), een opmerking en foto's die mee op de pdf komen.
   Per lijn: omschrijving (vrij of uit de catalogus), aantal, prijs excl. btw, btw %,
   prijs incl. btw, korting (% of €) en een opmerking. Een nieuwe lijn voeg je toe met
   het stippellijnbalkje onderaan. De backend rekent bij het opslaan; het scherm toont
   intussen een voorlopige berekening. */

type KortingSoort = 'bedrag' | 'procent'
interface OfferteFoto { id: string; bestandsnaam: string; url: string }

const btwPct = (b: BtwTarief) => (b === 'p0' ? 0 : b === 'p6' ? 6 : 21)
const rond = (n: number) => Math.round((n + Number.EPSILON) * 100) / 100
const getal = (v: unknown) => { const n = Number(v); return Number.isFinite(n) ? n : 0 }

function vandaag() {
  const d = new Date()
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`
}
function dagenTussen(van: string, tot: string) {
  const a = new Date(van + 'T00:00:00'), b = new Date(tot + 'T00:00:00')
  return Math.round((b.getTime() - a.getTime()) / 86400000)
}
function plusDagen(dag: string, n: number) {
  const d = new Date(dag + 'T00:00:00'); d.setDate(d.getDate() + n)
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`
}

function regelKorting(r: Offerteregel) {
  const bruto = rond(getal(r.aantal) * getal(r.eenheidsprijs))
  const waarde = getal(r.kortingWaarde ?? r.kortingBedrag)
  return r.kortingSoort === 'procent' ? rond(bruto * waarde / 100) : waarde
}
const regelTotaal = (r: Offerteregel) => rond(rond(getal(r.aantal) * getal(r.eenheidsprijs)) - regelKorting(r))

// Voorlopige totalen, dezelfde logica als de prijsmotor van de backend.
function berekenTotalen(regels: Offerteregel[], kortingPct: number, kortingBedrag: number, verlegd: boolean) {
  const subtotaal = rond(regels.reduce((s, r) => s + regelTotaal(r), 0))
  const korting = Math.min(subtotaal, rond(subtotaal * kortingPct / 100) + kortingBedrag)
  let excl = 0, btw = 0
  for (const tarief of ['p0', 'p6', 'p21'] as BtwTarief[]) {
    const groep = rond(regels.filter(r => r.btw === tarief).reduce((s, r) => s + regelTotaal(r), 0))
    if (!groep) continue
    const grondslag = rond(groep - (subtotaal ? korting * groep / subtotaal : 0))
    excl += grondslag
    btw += verlegd ? 0 : rond(grondslag * btwPct(tarief) / 100)
  }
  return { subtotaal, korting, excl: rond(excl), btw: rond(btw), incl: rond(excl + btw) }
}

// Bedrag plus keuze % of €, voor de korting per lijn en op de offerte.
function KortingVeld({ waarde, soort, disabled, onWaarde, onSoort, breed }: {
  waarde: number; soort: KortingSoort; disabled: boolean; breed?: boolean
  onWaarde: (n: number) => void; onSoort: (s: KortingSoort) => void
}) {
  return (
    <div className="flex items-center gap-1">
      <input disabled={disabled} type="number" step="0.01" min="0" max={soort === 'procent' ? 100 : undefined}
        value={waarde} onChange={e => onWaarde(Number(e.target.value))}
        className={clsx('focusring h-9 rounded-control border border-inkt/15 bg-white px-2 text-right text-sm disabled:border-transparent disabled:bg-transparent', breed ? 'w-28' : 'w-20')} />
      <div className="flex overflow-hidden rounded-control border border-inkt/15 text-xs font-semibold">
        {(['procent', 'bedrag'] as KortingSoort[]).map(s => (
          <button key={s} type="button" disabled={disabled} onClick={() => onSoort(s)}
            className={clsx('px-2 py-1.5', soort === s ? 'bg-bronze-500 text-white' : 'bg-white text-inkt-muted', disabled && soort !== s && 'hidden')}>
            {s === 'procent' ? '%' : '€'}
          </button>
        ))}
      </div>
    </div>
  )
}

// Foto's op de offerte: voorlopig verborgen op vraag van Tom (6 dec).
const TOON_FOTOS = false

export default function OfferteEditor() {
  const { offerteId } = useParams({ from: '/app/offertes/$offerteId' })
  const qc = useQueryClient()
  const { data: offerte } = useQuery({ queryKey: ['offerte', offerteId], queryFn: () => api.get<Offerte>(`/offertes/${offerteId}`) })
  // Verband raming en offerte (Tom 9 dec, TS-05 L28): naar welke offerte deze raming omgezet werd,
  // of uit welke raming deze offerte komt.
  const { data: omzetting } = useQuery({
    queryKey: ['offerte-omzetting', offerteId],
    queryFn: () => api.get<{ offerte?: { id: string; nummer: string } | null; raming?: { id: string; nummer: string } | null }>(`/offertes/${offerteId}/omzetting`),
    enabled: !!offerte && (offerte.soort === 'prijsraming' || !!offerte.uitRamingId)
  })
  const [omzetOpen, zetOmzetOpen] = useState(false)
  const magNieuwArtikel = useMagArtikelMaken()
  const [nieuwArtikel, zetNieuwArtikel] = useState<{ i: number; naam: string } | null>(null)
  const { data: catalogus } = useQuery({ queryKey: ['artikel-keuzelijst'], queryFn: () => api.get<ArtikelKeuze[]>('/artikelen/keuzelijst'), staleTime: 10 * 60_000 })
  const codeVan = (id?: string | null) => id ? catalogus?.find(a => a.id === id)?.code ?? '•' : null
  const navigeerOm = useNavigate()
  const omzetten = useMutation({
    mutationFn: () => api.post<Offerte>(`/offertes/${offerteId}/naar-offerte`),
    onSuccess: o => { zetOmzetOpen(false); qc.invalidateQueries(); navigeerOm({ to: '/offertes/$offerteId', params: { offerteId: o.id }, search: { bewerk: true } }) },
    onError: f => { zetOmzetOpen(false); zetFout((f as Error).message) }
  })
  const { data: fotos } = useQuery({ queryKey: ['offerte-fotos', offerteId], queryFn: () => api.get<OfferteFoto[]>(`/offertes/${offerteId}/fotos`) })
  const [regels, zetRegels] = useState<Offerteregel[]>([])
  const [kortingSoort, zetKortingSoort] = useState<KortingSoort>('procent')
  const [kortingWaarde, zetKortingWaarde] = useState(0)
  const [offerteDatum, zetOfferteDatum] = useState(vandaag())
  const [geldigheid, zetGeldigheid] = useState(30)
  const [opmerking, zetOpmerking] = useState('')
  const [fout, zetFout] = useState<string>()
  const [weigerOpen, zetWeigerOpen] = useState(false)
  // Verzenden gaat via de wizard (TS-05 L10).
  const [verzendOpen, zetVerzendOpen] = useState(false)
  const [reden, zetReden] = useState('')
  const [bewerkModus, zetBewerkModus] = useState(false)
  const [btwVerlegd, zetBtwVerlegd] = useState(false)
  const [model, zetModel] = useState('')
  const voorstel = useRef<VoorstelHandle>(null)
  // Groepen voor de lijnen: hoofdproject en subprojecten uit het blok Project (Tom 8 dec, TS-05 L20).
  const [akkoordOpen, zetAkkoordOpen] = useState(false)
  const [regelFouten, zetRegelFouten] = useState<Record<number, string>>({})
  const [groepen, zetGroepen] = useState<Groep[]>([{ sleutel: null, naam: 'Hoofdproject' }])
  const meerdereGroepen = groepen.length > 1
  const groepVan = (r: Offerteregel) => groepen.some(g => g.sleutel === (r.groep ?? null)) ? (r.groep ?? null) : null
  const magBewerken = offerte?.status === 'nieuw'
  // Een verzonden, geweigerde of verlopen offerte wijzig je ook: Opslaan maakt dan een nieuwe
  // versie en de vorige blijft zoals ze verstuurd is (Tom 8 dec, TS-05 L13).
  const magVersie = offerte?.status === 'verzonden' || offerte?.status === 'geweigerd' || offerte?.status === 'verlopen'
  const bewerkbaar = (magBewerken || magVersie) && bewerkModus
  // Een net gemaakte offerte (of een die nog leeg is) opent meteen in bewerkmodus.
  const zoek = useSearch({ strict: false }) as { bewerk?: boolean }
  const autoOpen = useRef<string | null>(null)
  useEffect(() => {
    if (!offerte || autoOpen.current === offerte.id) return
    autoOpen.current = offerte.id
    if ((offerte.status === 'nieuw' && (zoek.bewerk || offerte.regels.length === 0)) || (zoek.bewerk && (offerte.status === 'verzonden' || offerte.status === 'geweigerd' || offerte.status === 'verlopen'))) zetBewerkModus(true)
  }, [offerte?.id])
  // Contactkop: de klant van het dossier, of de lead zolang er geen dossier is (SSOT).
  const klant = offerte?.project?.klant
  const { data: lead } = useQuery({
    queryKey: ['lead', offerte?.leadId],
    queryFn: () => api.get<Lead>(`/leads/${offerte!.leadId}`),
    enabled: !!offerte?.leadId && !klant
  })

  function laadUit(o: Offerte) {
    zetRegels(o.regels.map(r => ({ ...r, kortingSoort: r.kortingSoort ?? 'bedrag', kortingWaarde: r.kortingWaarde ?? r.kortingBedrag })))
    if (o.kortingBedrag > 0 && !o.kortingPercentage) { zetKortingSoort('bedrag'); zetKortingWaarde(o.kortingBedrag) }
    else { zetKortingSoort('procent'); zetKortingWaarde(o.kortingPercentage) }
    const dag = o.offerteDatum ?? vandaag()
    zetOfferteDatum(dag)
    zetGeldigheid(Math.max(1, dagenTussen(dag, o.geldigTot)))
    zetOpmerking(o.opmerking ?? '')
    zetBtwVerlegd(!!o.btwVerlegd)
    zetModel(o.model ?? '')
  }
  useEffect(() => { if (offerte && !bewerkModus) laadUit(offerte) },
    [offerte?.id, offerte?.status, offerte?.gewijzigdOp, bewerkModus])
  // In bewerkmodus staat er altijd minstens één lege lijn open (Tom 6 dec); lege lijnen worden niet bewaard.
  // Elk (sub)project zonder lijnen krijgt in bewerkmodus één lege lijn, ook een nieuw subproject (Tom 8 dec).
  useEffect(() => {
    if (!bewerkModus) return
    const zonder = groepen.filter(g => !regels.some(r => groepVan(r) === g.sleutel))
    if (zonder.length) zetRegels([...regels, ...zonder.map(g => ({ ...leegRegel(), groep: g.sleutel }))])
  }, [bewerkModus, regels, groepen])

  function annuleerBewerken() {
    if (offerte) laadUit(offerte)
    zetFout(undefined); zetRegelFouten({}); zetBewerkModus(false)
  }
  // Esc annuleert het bewerken, zoals de knop Annuleren (Tom 7 dec).
  useEscAnnuleer(bewerkModus, annuleerBewerken)

  const leegRegel = (): Offerteregel => ({ soort: 'vrij', omschrijving: '', aantal: 1, eenheid: 'stuk', eenheidsprijs: 0,
    kortingBedrag: 0, kortingSoort: 'procent', kortingWaarde: 0, btw: 'p21' })
  function voegLijnToe(groep: string | null = null) { zetRegels([...regels, { ...leegRegel(), groep }]) }
  function wijzig(i: number, deel: Partial<Offerteregel>) {
    zetRegels(regels.map((r, x) => (x === i ? { ...r, ...deel } : r)))
  }
  // Artikel kiezen in de omschrijving (Tom 10 dec, TS-05 L29): naam, eenheid, prijs en btw komen
  // uit de artikellijst en blijven daarna aanpasbaar op de lijn.
  const kiesArtikel = (i: number, a: ArtikelKeuze) => {
    const r = regels[i]
    wijzig(i, { artikelId: a.id, soort: 'product', omschrijving: a.naam, eenheid: a.eenheid as Offerteregel['eenheid'],
      eenheidsprijs: a.prijsOntbreekt || a.basisprijs == null ? r.eenheidsprijs : a.basisprijs, btw: a.btwDefault ?? r.btw })
    if (regelFouten[i]) zetRegelFouten(f => { const n = { ...f }; delete n[i]; return n })
  }

  const kortingPct = kortingSoort === 'procent' ? getal(kortingWaarde) : 0
  const kortingBedrag = kortingSoort === 'bedrag' ? getal(kortingWaarde) : 0
  /* Controle voor Opslaan (Tom 8 dec): een lijn met een prijs maar zonder omschrijving werd stil
     weggelaten. Nu komt er een melding onder dat veld, met buzzer, en wordt er niets bewaard. */
  function probeerBewaar() {
    if (voorstel.current && !voorstel.current.controleer()) return
    const fouten: Record<number, string> = {}
    regels.forEach((r, i) => {
      if (!r.omschrijving.trim() && (getal(r.eenheidsprijs) !== 0 || r.artikelId || getal(r.kortingWaarde) !== 0 || (r.detail ?? '').trim()))
        fouten[i] = 'Geef een omschrijving voor deze lijn, anders wordt ze niet bewaard.'
    })
    // Een subproject zonder ingevulde lijn wordt niet stil bewaard (Tom 10 dec, TS-05 L43): melding met buzzer
    // onder de eerste lijn van dat subproject.
    groepen.filter(g => g.sleutel !== null).forEach(g => {
      if (regels.some(r => groepVan(r) === g.sleutel && r.omschrijving.trim())) return
      const i = regels.findIndex(r => groepVan(r) === g.sleutel)
      if (i >= 0 && !fouten[i]) fouten[i] = `Subproject ${g.naam} heeft nog geen lijn. Vul een omschrijving in of haal het subproject weg.`
    })
    zetRegelFouten(fouten)
    const eerste = Object.keys(fouten)[0]
    if (eerste !== undefined) {
      const el = document.querySelector<HTMLInputElement>(`[data-veld="regel-${eerste}-omschrijving"]`)
      el?.focus({ preventScroll: true }); el?.scrollIntoView({ block: 'center', behavior: 'smooth' })
      setTimeout(() => Object.keys(fouten).forEach(k => buzz(document.querySelector(`[data-veld="regel-${k}-omschrijving"]`))), 0)
      return
    }
    bewaar.mutate()
  }
  const bewaar = useMutation({
    mutationFn: async () => {
      // Hangt de offerte aan een project: eerst het project (nieuwe subprojecten krijgen hun id),
      // dan de offerte, zodat lijnen naar die subprojecten kunnen wijzen.
      await voorstel.current?.bewaarProject()
      const doel = magVersie ? (await api.post<Offerte>(`/offertes/${offerteId}/nieuwe-versie`)).id : offerteId
      const resultaat = await api.patch<Offerte>(`/offertes/${doel}`, {
      regels: regels.filter(r => r.omschrijving.trim()).map(r => ({
        soort: r.soort, artikelId: r.artikelId ?? null, omschrijving: r.omschrijving.trim(),
        detail: r.detail?.trim() || null,
        aantal: getal(r.aantal), eenheid: r.eenheid, eenheidsprijs: getal(r.eenheidsprijs),
        kortingBedrag: regelKorting(r), kortingSoort: r.kortingSoort ?? 'bedrag', kortingWaarde: getal(r.kortingWaarde),
        btw: r.btw, groep: groepVan(r) })),
      kortingPercentage: kortingPct, kortingBedrag, geldigTot: null,
      offerteDatum, geldigheidDagen: getal(geldigheid), opmerking,
      btwVerlegd, model: model || null,
      projectvoorstel: voorstel.current?.body() ?? null
      })
      return resultaat
    },
    onSuccess: r => {
      zetFout(undefined); zetBewerkModus(false); qc.invalidateQueries({ queryKey: ['offerte', offerteId] }); qc.invalidateQueries({ queryKey: ['lead'] })
      if (r.id !== offerteId) { qc.invalidateQueries(); navigeer({ to: '/offertes/$offerteId', params: { offerteId: r.id } }) }
    },
    onError: f => zetFout((f as Error).message)
  })
  const actie = (pad: string, body?: unknown) => useMutation({
    mutationFn: () => api.post<unknown>(`/offertes/${offerteId}/${pad}`, body),
    // Alles verversen: een akkoord kan een dossier maken en de lead op Gewonnen zetten.
    onSuccess: () => { zetFout(undefined); zetWeigerOpen(false); qc.invalidateQueries() },
    onError: (f: unknown) => zetFout((f as Error).message)
  })
  const akkoord = actie('akkoord')
  // Na een nieuwe versie meteen naar het nieuwe document, in bewerkmodus.
  const navigeer = useNavigate()
  const naarNieuw = (o: Offerte) => { qc.invalidateQueries(); navigeer({ to: '/offertes/$offerteId', params: { offerteId: o.id }, search: { bewerk: true } }) }
  const nieuweVersie = useMutation({
    mutationFn: () => api.post<Offerte>(`/offertes/${offerteId}/nieuwe-versie`),
    onSuccess: naarNieuw, onError: f => zetFout((f as Error).message)
  })
  const weigeren = useMutation({
    mutationFn: () => api.post<Offerte>(`/offertes/${offerteId}/weigeren`, { reden }),
    onSuccess: () => { zetWeigerOpen(false); qc.invalidateQueries() },
    onError: f => zetFout((f as Error).message)
  })
  // Foto's: meteen bewaard bij het kiezen, los van Opslaan.
  const fotoRef = useRef<HTMLInputElement>(null)
  const uploadFoto = useMutation({
    mutationFn: async (bestanden: File[]) => {
      for (const b of bestanden) {
        const form = new FormData(); form.append('bestand', b)
        await api.formulier(`/offertes/${offerteId}/fotos`, form)
      }
    },
    onSuccess: () => qc.invalidateQueries({ queryKey: ['offerte-fotos', offerteId] }),
    onError: f => { zetFout((f as Error).message); qc.invalidateQueries({ queryKey: ['offerte-fotos', offerteId] }) }
  })
  const verwijderFoto = useMutation({
    mutationFn: (id: string) => api.del(`/offertes/${offerteId}/fotos/${id}`),
    onSuccess: () => qc.invalidateQueries({ queryKey: ['offerte-fotos', offerteId] }),
    onError: f => zetFout((f as Error).message)
  })

  // Eén offertelijn met haar opmerkingsrij (Tom 6 dec).
  const rij = (r: Offerteregel, i: number) => {
                  const pct = btwPct(r.btw)
                  const incl = rond(getal(r.eenheidsprijs) * (1 + pct / 100))
                  return [
                    <tr key={`r${i}`}>
                      <td className="border-t border-inkt/[.07] py-2 pr-2 align-top">
                        {/* De omschrijving is ook de artikelzoeker: artikel, vrije tekst of nieuw artikel (Tom 10 dec, TS-05 L29). */}
                        <ArtikelOmschrijving tekst={r.omschrijving} artikelCode={codeVan(r.artikelId)} disabled={!bewerkbaar}
                          fout={!!regelFouten[i]} veld={`regel-${i}-omschrijving`}
                          onTekst={t => { wijzig(i, { omschrijving: t }); if (regelFouten[i]) zetRegelFouten(f => { const n = { ...f }; delete n[i]; return n }) }}
                          onKies={a => kiesArtikel(i, a)}
                          onLos={() => wijzig(i, { artikelId: undefined, soort: 'vrij' })}
                          onNieuw={magNieuwArtikel ? t => zetNieuwArtikel({ i, naam: t }) : undefined} />
                        {regelFouten[i] && <p className="mt-1 flex items-center gap-1 text-xs font-semibold text-corten-600"><span aria-hidden="true">●</span>{regelFouten[i]}</p>}
                      </td>
                      <td className="border-t border-inkt/[.07] px-1 py-2 align-top">
                        <input disabled={!bewerkbaar} type="number" step="0.01" min="0.01" className={clsx(veldCls, 'text-right')}
                          value={r.aantal} onChange={e => wijzig(i, { aantal: Number(e.target.value) })} />
                      </td>
                      <td className="border-t border-inkt/[.07] px-1 py-2 align-top">
                        <input disabled={!bewerkbaar} type="number" step="0.01" className={clsx(veldCls, 'text-right')}
                          value={r.eenheidsprijs} onChange={e => wijzig(i, { eenheidsprijs: Number(e.target.value) })} />
                      </td>
                      <td className="border-t border-inkt/[.07] px-1 py-2 align-top">
                        <select disabled={!bewerkbaar} value={r.btw} onChange={e => wijzig(i, { btw: e.target.value as BtwTarief })}
                          className={veldCls}>
                          <option value="p21">21%</option><option value="p6">6%</option><option value="p0">0%</option>
                        </select>
                      </td>
                      <td className="border-t border-inkt/[.07] px-1 py-2 align-top">
                        {/* Incl. btw ingeven rekent de prijs excl. btw terug. */}
                        <input disabled={!bewerkbaar} type="number" step="0.01" className={clsx(veldCls, 'text-right')}
                          value={incl} onChange={e => wijzig(i, { eenheidsprijs: rond(Number(e.target.value) / (1 + pct / 100)) })} />
                      </td>
                      <td className="border-t border-inkt/[.07] px-1 py-2 align-top">
                        <KortingVeld waarde={getal(r.kortingWaarde)} soort={r.kortingSoort ?? 'bedrag'} disabled={!bewerkbaar}
                          onWaarde={n => wijzig(i, { kortingWaarde: n })} onSoort={s => wijzig(i, { kortingSoort: s })} />
                      </td>
                      <td className="cijfers border-t border-inkt/[.07] px-1 py-2 text-right align-top text-sm leading-9">
                        {euro(bewerkbaar ? regelTotaal(r) : (r.totaal ?? regelTotaal(r)))}
                      </td>
                      <td className="border-t border-inkt/[.07] py-2 pl-1 text-right align-top">
                        {bewerkbaar && (
                          <button type="button" title="Lijn verwijderen" aria-label="Lijn verwijderen"
                            onClick={() => { zetRegels(regels.filter((_, x) => x !== i)); zetRegelFouten({}) }}
                            className="flex h-9 w-9 items-center justify-center rounded-control text-inkt-faint hover:text-corten-600"><Trash2 size={15} /></button>
                        )}
                      </td>
                    </tr>,
                    (bewerkbaar || r.detail) ? (
                      <tr key={`o${i}`}>
                        <td colSpan={8} className="pb-3 pr-2">
                          <input disabled={!bewerkbaar} className={clsx(veldCls, 'h-8 text-xs text-inkt-muted')}
                            placeholder="Opmerking bij deze lijn, bijvoorbeeld de gebruikte profielen"
                            value={r.detail ?? ''} onChange={e => wijzig(i, { detail: e.target.value })} />
                        </td>
                      </tr>
                    ) : null
                  ]
  }

  // Lijnen van één (sub)project, onder zijn gegevens in hetzelfde kader (Tom 8 dec, TS-05 L20).
  const lijnenVoor = (g: Groep) => {
    const lijst = regels.map((r, i) => ({ r, i })).filter(x => groepVan(x.r) === g.sleutel)
    const subtotaal = lijst.reduce((som, x) => som + (bewerkbaar ? regelTotaal(x.r) : (x.r.totaal ?? regelTotaal(x.r))), 0)
    if (!bewerkbaar && lijst.length === 0) return null
    return (
      <div className="mt-4">
        {/* Ruimte rond de tabel zodat de focusrand van een veld niet afgeknipt wordt door de scrollzone
            (Tom 10 dec, TS-05 L39); de negatieve marge houdt de uitlijning gelijk. */}
        <div className="-mx-3 -my-2 overflow-x-auto px-3 py-2">
          {/* Vaste kolombreedtes (Tom 6 dec): de omschrijving krijgt de ruimte, cijfers blijven smal. */}
          <table className="w-full min-w-[1000px] table-fixed border-separate border-spacing-0">
            <colgroup>
              <col /><col className="w-24" /><col className="w-32" /><col className="w-24" />
              <col className="w-32" /><col className="w-44" /><col className="w-32" /><col className="w-12" />
            </colgroup>
            <thead><tr>
              <Th>Omschrijving</Th><Th rechts>Aantal</Th><Th rechts>Excl. btw</Th><Th>Btw</Th>
              <Th rechts>Incl. btw</Th><Th>Korting</Th><Th rechts>Totaal excl.</Th><Th />
            </tr></thead>
            <tbody>
              {lijst.map(x => rij(x.r, x.i))}
              {/* Lijn toevoegen links op dezelfde rij als het totaal van dit (sub)project (Tom 8 dec). */}
              {(meerdereGroepen || bewerkbaar) && (
                <tr>
                  <td colSpan={6} className="border-t border-inkt/10 py-2 pr-2">
                    <div className="flex items-center justify-between gap-3">
                      {bewerkbaar ? (
                        <button type="button" onClick={() => voegLijnToe(g.sleutel)}
                          className="focusring inline-flex items-center gap-1 rounded-control px-2 py-1 text-sm font-semibold text-bronze-600 hover:bg-bronze-500/10">
                          <Plus size={14} /> Lijn toevoegen</button>
                      ) : <span />}
                      {meerdereGroepen && <span className="cijfers text-sm text-inkt-muted">Subtotaal {g.naam} excl. btw</span>}
                    </div>
                  </td>
                  <td className="cijfers border-t border-inkt/10 px-1 py-2 text-right text-sm font-semibold text-inkt">{meerdereGroepen ? euro(subtotaal) : ''}</td>
                  <td className="border-t border-inkt/10" />
                </tr>
              )}
            </tbody>
          </table>
        </div>
      </div>
    )
  }

  if (!offerte) return null
  const raming = offerte.soort === 'prijsraming'
  const docNaam = raming ? 'Prijsraming' : 'Offerte'
  // Het potlood ook rechtsboven op elke kaart, zoals bovenaan de pagina (Tom 8 dec).
  const kaartPotlood = !bewerkModus && (magBewerken || magVersie)
    ? <PotloodKnop onClick={() => zetBewerkModus(true)} label={magVersie ? 'Wijzigen in een nieuwe versie' : `${docNaam} bewerken`} />
    : undefined
  const t = bewerkbaar
    ? berekenTotalen(regels, kortingPct, kortingBedrag, btwVerlegd)
    : { subtotaal: 0, korting: 0, excl: offerte.totaalExclBtw, btw: offerte.totaalBtw, incl: offerte.totaalInclBtw }
  const verlegd = bewerkbaar ? btwVerlegd : !!offerte.btwVerlegd
  const veldCls = 'focusring h-9 w-full rounded-control border border-inkt/15 bg-white px-2 text-sm disabled:border-transparent disabled:bg-transparent'

  return (
    <>
      <PaginaKop eyebrow={`${docNaam} · versie ${offerte.versieOfferte}`} titel={offerte.nummer}
        // De herkomst naast het nummer (Tom 10 dec, TS-05 L38).
        naTitel={!raming && omzetting?.raming ? (
          <Link to="/offertes/$offerteId" params={{ offerteId: omzetting.raming.id }}
            className="focusring rounded-control text-sm text-inkt-muted hover:text-bronze-600 hover:underline">Uit prijsraming {omzetting.raming.nummer} ↗</Link>
        ) : undefined}
        actie={bewerkModus ? undefined : (
          <div className="flex items-center gap-2">
            {/* Bewerken via het potlood (platformregel); geen aparte omzetstap meer: een bewaard document is de offerte (Tom 6 dec). */}
            {(magBewerken || magVersie) && <PotloodKnop onClick={() => zetBewerkModus(true)} label={magVersie ? 'Wijzigen in een nieuwe versie' : `${docNaam} bewerken`} />}
            {/* PDF als icoon in dezelfde lijn als potlood en vliegertje (Tom 7 dec). */}
            <button type="button" onClick={() => api.bekijk(`/offertes/${offerte.id}/pdf`).catch(f => zetFout((f as Error).message))} aria-label="PDF bekijken" title="PDF bekijken"
              className="focusring flex h-8 w-8 items-center justify-center rounded-control text-inkt-muted hover:bg-bronze-500/10 hover:text-bronze-600">
              <FileText size={15} strokeWidth={1.8} />
            </button>
            {magBewerken && offerte.regels.length > 0 &&
              <button type="button" onClick={() => zetVerzendOpen(true)} aria-label="Verzenden" title="Verzenden"
                className="focusring flex h-8 w-8 items-center justify-center rounded-control text-inkt-muted hover:bg-bronze-500/10 hover:text-bronze-600">
                <Send size={15} strokeWidth={1.8} />
              </button>}
            {/* Een raming kan één keer een offerte worden; akkoord enkel op een offerte (Tom 9 dec). */}
            {raming && (omzetting?.offerte
              ? <Link to="/offertes/$offerteId" params={{ offerteId: omzetting.offerte.id }}
                  className="focusring rounded-control px-3 py-2 text-sm font-semibold text-bronze-600 hover:bg-bronze-500/10">Bekijk offerte {omzetting.offerte.nummer} ↗</Link>
              : omzetting && <Knop variant="primair" onClick={() => zetOmzetOpen(true)}>Omzetten naar offerte</Knop>)}
            {!raming && (offerte.status === 'nieuw' || offerte.status === 'verzonden' || offerte.status === 'verlopen') && <Knop variant={offerte.status === 'nieuw' ? 'neutraal' : 'primair'} onClick={() => zetAkkoordOpen(true)}>Akkoord klant ↗</Knop>}
            {offerte.status === 'verzonden' && <Knop variant="ghost" onClick={() => zetWeigerOpen(true)}>Weigeren</Knop>}
          </div>
        )} />

      {(klant || lead) && (
        <ContactHeader gegevens={contactUit(klant ?? lead!)} bewerkbaar uitklap={klant ? <KopDetails klantId={klant.id} /> : undefined}
          onBewaar={async g => {
            try { await bewaarNaarBron(klant ? { klant } : { leadId: offerte.leadId }, g); await qc.invalidateQueries() }
            catch (f) { zetFout((f as Error).message); throw f }
          }}
          links={<>
            <KopChip>{statusTekst[offerte.status] ?? offerte.status}</KopChip>
            <span>{(klant ? klant.type === 'bedrijf' : lead?.klantType === 'bedrijf') ? 'Bedrijf' : 'Particulier'}</span>
            {offerte.projectId ? (
              <Link to="/dossiers/$projectId" params={{ projectId: offerte.projectId }}
                className="font-semibold text-[#E4D6B6] underline-offset-2 hover:underline">Naar het dossier</Link>
            ) : offerte.leadId ? (
              <Link to="/leads/$leadId" params={{ leadId: offerte.leadId }}
                className="font-semibold text-[#E4D6B6] underline-offset-2 hover:underline">Naar de lead</Link>
            ) : null}
          </>} />
      )}
      {fout && <div className="mb-4"><Melding soort="fout">{fout}</Melding></div>}
      {!magBewerken && offerte.status !== 'goedgekeurd' && (
        <div className="mb-4"><Melding soort="info">
          {offerte.status === 'vervangen'
            ? <>Deze versie is vervangen door een nieuwere versie van {offerte.nummer}.</>
            : <>Deze versie is {statusTekst[offerte.status]?.toLowerCase() ?? offerte.status}. Wijzigingen vragen een nieuwe versie (TS-05).</>}
        </Melding></div>
      )}

      <div className="space-y-6">
        <Paneel titel="Algemeen" actie={kaartPotlood}>
          <div className="grid grid-cols-2 gap-4 md:grid-cols-4">
            <Invoer label={raming ? 'Datum prijsraming' : 'Offertedatum'} type="date" disabled={!bewerkbaar} value={offerteDatum}
              onChange={e => zetOfferteDatum(e.target.value || vandaag())} />
            <div>
              <Invoer label="Geldigheid (dagen)" type="number" min="1" max="365" disabled={!bewerkbaar} value={geldigheid}
                onChange={e => zetGeldigheid(Number(e.target.value))} />
              <p className="mt-1 text-xs text-inkt-muted">Geldig tot {datum(plusDagen(offerteDatum, Math.max(1, getal(geldigheid))))}</p>
            </div>
            {/* Geen veld Model meer op de offerte (Tom 6 dec); een bestaande waarde blijft bewaard. */}
            <div>
              <div className="mb-1.5 text-sm font-semibold text-inkt-body">{raming ? 'Korting op de prijsraming' : 'Korting op de offerte'}</div>
              <KortingVeld breed waarde={kortingWaarde} soort={kortingSoort} disabled={!bewerkbaar}
                onWaarde={zetKortingWaarde} onSoort={zetKortingSoort} />
            </div>
            {/* Btw verlegd als vierde kolom naast de korting (Tom 8 dec): het blok wordt lager. */}
            <div>
              <div className="mb-1.5 text-sm font-semibold text-inkt-body">Btw</div>
              <label className="flex h-10 items-center gap-2 text-sm text-inkt-body">
                <input type="checkbox" checked={btwVerlegd} disabled={!bewerkbaar}
                  onChange={e => zetBtwVerlegd(e.target.checked)} className="h-4 w-4 accent-bronze-600" />
                Btw verlegd
              </label>
            </div>
          </div>
        </Paneel>

        {/* Project en offertelijnen in één blok (Tom 8 dec): eerst het project (voorstel op de offerte
            of het project zelf, TS-05 L19), dan de lijnen per (sub)project. */}
        <Paneel titel={raming ? 'Project en ramingslijnen' : 'Project en offertelijnen'} actie={kaartPotlood}>
          {offerte && <ProjectvoorstelPaneel ref={voorstel} offerte={offerte} bewerkbaar={bewerkbaar} onGroepen={zetGroepen} zonderKader lijnen={lijnenVoor}
            aantalLijnen={g => regels.filter(r => groepVan(r) === g && r.omschrijving.trim()).length}
            onGroepWeg={(weg, nieuwHoofd) => {
              // Lijnen van het weggehaalde project gaan mee weg; die van het nieuwe hoofdproject schuiven door (Tom 8 dec).
              zetRegels(lijst => lijst.filter(r => groepVan(r) !== weg).map(r => nieuwHoofd && r.groep === nieuwHoofd ? { ...r, groep: null } : r))
              zetRegelFouten({})
            }} />}
          {regels.length === 0 && !bewerkbaar && <p className="mt-4 text-sm text-inkt-muted">{raming ? 'Nog geen ramingslijnen.' : 'Nog geen offertelijnen.'}</p>}

          <div className="mt-6 flex justify-end">
            <dl className="cijfers w-80 space-y-1 text-sm">
              {bewerkbaar && t.korting > 0 && <>
                <div className="flex justify-between"><dt className="text-inkt-muted">Subtotaal</dt><dd>{euro(t.subtotaal)}</dd></div>
                <div className="flex justify-between"><dt className="text-inkt-muted">Korting</dt><dd>− {euro(t.korting)}</dd></div>
              </>}
              <div className="flex justify-between"><dt className="text-inkt-muted">Totaal excl. btw</dt><dd>{euro(t.excl)}</dd></div>
              <div className="flex justify-between"><dt className="text-inkt-muted">Btw</dt><dd>{verlegd ? 'verlegd' : euro(t.btw)}</dd></div>
              <div className="flex justify-between border-t border-inkt/10 pt-2 font-display text-xl font-semibold text-bronze-600">
                <dt>Totaal incl. btw</dt><dd>{euro(t.incl)}</dd></div>
            </dl>
          </div>
        </Paneel>

        {/* Opmerking als apart blok onder de offertelijnen, op de plaats van de foto's (Tom 6 dec). */}
        <Paneel titel={raming ? 'Opmerking op de prijsraming' : 'Opmerking op de offerte'} actie={kaartPotlood}>
          <TekstVak optioneel disabled={!bewerkbaar} value={opmerking}
            onChange={e => zetOpmerking(e.target.value)} rows={4} />
        </Paneel>

        {/* Foto's voorlopig verborgen (Tom 6 dec); de functie blijft bestaan, zet TOON_FOTOS op true. */}
        {TOON_FOTOS && <Paneel titel="Foto's" actie={magBewerken && (
          <>
            <input ref={fotoRef} type="file" accept="image/jpeg,image/png,image/webp" multiple hidden
              onChange={e => { const f = Array.from(e.target.files ?? []); e.target.value = ''; if (f.length) uploadFoto.mutate(f) }} />
            <Knop variant="secundair" onClick={() => fotoRef.current?.click()} disabled={uploadFoto.isPending}>
              {uploadFoto.isPending ? 'Bezig…' : 'Foto toevoegen'}</Knop>
          </>
        )}>
          {(fotos ?? []).length === 0 ? (
            <p className="text-sm text-inkt-muted">Nog geen foto's. Foto's komen mee op de pdf van de offerte.</p>
          ) : (
            <div className="grid grid-cols-2 gap-3 md:grid-cols-4">
              {fotos!.map(f => (
                <figure key={f.id} className="group relative overflow-hidden rounded-card border border-inkt/10 bg-vlak-raised">
                  <img src={f.url} alt={f.bestandsnaam} className="aspect-[4/3] w-full object-cover" />
                  {magBewerken && (
                    <button type="button" title="Foto verwijderen" aria-label="Foto verwijderen"
                      onClick={() => verwijderFoto.mutate(f.id)}
                      className="absolute right-2 top-2 flex h-7 w-7 items-center justify-center rounded-full bg-white/90 text-inkt-muted shadow hover:text-corten-600"><X size={14} /></button>
                  )}
                </figure>
              ))}
            </div>
          )}
        </Paneel>}
      </div>

      <VerzendWizard offerteId={offerte.id} raming={raming} open={verzendOpen} onSluit={() => zetVerzendOpen(false)} />
      <NieuwArtikel open={!!nieuwArtikel} naam={nieuwArtikel?.naam ?? ''} onSluit={() => zetNieuwArtikel(null)}
        onKlaar={a => { if (nieuwArtikel) kiesArtikel(nieuwArtikel.i, a); zetNieuwArtikel(null) }} />
      <Modaal open={omzetOpen} titel="Omzetten naar offerte" onSluit={() => zetOmzetOpen(false)}>
        <div className="space-y-4 text-sm">
          <p className="text-inkt-body">
            Van <span className="font-semibold text-inkt">{offerte.nummer} versie {offerte.versieOfferte}</span> maak je een offerte met een eigen
            nummer.
            De prijsraming blijft bestaan en blijft los bewerkbaar. Omzetten kan één keer.
          </p>
          <div className="flex justify-end gap-2">
            <Knop type="button" variant="ghost" onClick={() => zetOmzetOpen(false)}>Annuleren</Knop>
            <Knop variant="primair" disabled={omzetten.isPending} onClick={() => omzetten.mutate()}>{omzetten.isPending ? 'Bezig…' : 'Omzetten'}</Knop>
          </div>
        </div>
      </Modaal>
      <Modaal open={weigerOpen} titel={`${docNaam} geweigerd`} onSluit={() => zetWeigerOpen(false)}>
        <form className="space-y-4" onSubmit={e => { e.preventDefault(); weigeren.mutate() }}>
          <TekstVak label="Reden van de klant" value={reden} onChange={e => zetReden(e.target.value)} required />
          <div className="flex justify-end gap-2">
            <Knop type="button" variant="ghost" onClick={() => zetWeigerOpen(false)}>Annuleren</Knop>
            <Knop variant="destructief" disabled={weigeren.isPending}>Registreren</Knop>
          </div>
        </form>
      </Modaal>
      {akkoordOpen && offerte && <ManueelVenster offerte={offerte} onSluit={() => zetAkkoordOpen(false)}
        onKlaar={() => { zetAkkoordOpen(false); qc.invalidateQueries() }} />}
      {/* Annuleren en Opslaan in een vaste balk onderaan, ook bij scrollen (Tom 6 dec). */}
      {bewerkModus && (
        <>
          <div className="h-24" aria-hidden="true" />
          <div className="fixed inset-x-0 bottom-0 z-40 border-t border-inkt/10 bg-vlak-surface/95 shadow-[0_-6px_20px_rgba(31,29,25,0.08)] backdrop-blur lg:left-[236px]">
            <div className="mx-auto flex w-full max-w-[1800px] items-center justify-between gap-4 px-6 py-3 xl:px-10">
              <span className="text-sm text-inkt-muted">{magVersie
                ? `Je maakt versie ${offerte.versieOfferte + 1} van ${offerte.nummer}. Versie ${offerte.versieOfferte} blijft zoals ze verstuurd is.`
                : `Je bewerkt de ${raming ? 'prijsraming' : 'offerte'} ${offerte.nummer}`}</span>
              <div className="flex gap-2">
                <Knop variant="ghost" onClick={annuleerBewerken}>Annuleren</Knop>
                <Knop variant="primair" onClick={probeerBewaar} disabled={bewaar.isPending}>
                  {bewaar.isPending ? 'Bezig…' : 'Opslaan'}</Knop>
              </div>
            </div>
          </div>
        </>
      )}
    </>
  )
}
