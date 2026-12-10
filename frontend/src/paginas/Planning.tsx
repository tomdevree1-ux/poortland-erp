import { useState } from 'react'
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { clsx } from 'clsx'
import { api } from '../lib/api'
import { datum, weergaveNaam } from '../lib/formaat'
import { inschattingTekst, type MedewerkerKeuze, type PlanningsItemRij, type PloegRij, type Projectfase } from '../lib/types'
import { Invoer, Knop, Melding, Modaal, PaginaKop, Selecteer, Selectievak, TekstVak } from '../ui'
import ProjectKanban from './planning/ProjectKanban'
import Agenda from './planning/Agenda'

/* TS-08: de centrale planning per week. De planner plant fases in met een
   medewerker of ploeg; iedereen leest mee (FR-010). */

// Eén generieke fase plaatsing: meerdere plaatsingen plan je in als
// meerdere items met deze fase (zelfde lijn als de werkbonnen).
export const faseTekst: Record<string, string> = {
  voorbereiding: 'Voorbereiding', draadafsluiting: 'Draadafsluiting',
  plaatsing: 'Plaatsing', automatisering: 'Automatisering'
}
const faseOpties = Object.entries(faseTekst) as [Projectfase, string][]
const statusKleur: Record<string, string> = {
  gepland: 'border-inkt/15 bg-vlak-surface',
  bevestigd: 'border-bronze-500/50 bg-bronze-500/10',
  uitgevoerd: 'border-olive-500/50 bg-olive-500/10'
}

function maandagVan(d: Date) {
  const kopie = new Date(d)
  kopie.setDate(kopie.getDate() - ((kopie.getDay() + 6) % 7))
  kopie.setHours(0, 0, 0, 0)
  return kopie
}
// Lokale datum als iso, nooit via UTC (anders verschuift de dag in de zomertijd).
const iso = (d: Date) => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`
const plusDagen = (d: Date, n: number) => { const k = new Date(d); k.setDate(k.getDate() + n); return k }

// Projecten = kanban per status; Ploegen = rijen per ploeg op dag, week of maand (Tom 6 dec).
type Weergave = 'projecten' | 'ploegen'
type Periode = 'dag' | 'week' | 'maand'

export default function Planning() {
  const [toeBeheer, zetToeBeheer] = useState(false)
  const qc = useQueryClient()
  const [fout, zetFout] = useState<string>()
  const [weergave, zetWeergave] = useState<Weergave>('projecten')
  const [periode, zetPeriode] = useState<Periode>('week')
  const [dagSel, zetDagSel] = useState(() => { const d = new Date(); d.setHours(0, 0, 0, 0); return d })
  const [start, zetStart] = useState(() => maandagVan(new Date()))
  const [maand, zetMaand] = useState(() => { const d = new Date(); d.setDate(1); d.setHours(0, 0, 0, 0); return d })
  // Weekends standaard verborgen; met het vinkje Weekend toon je ze (Tom 7 dec). De keuze
  // blijft bewaard in deze browser.
  const [toonWeekend, zetToonWeekendState] = useState(() => {
    try { return localStorage.getItem('pl-planning-weekend') === '1' } catch { return false }
  })
  const zetToonWeekend = (v: boolean) => {
    zetToonWeekendState(v)
    try { localStorage.setItem('pl-planning-weekend', v ? '1' : '0') } catch { /* geen opslag: enkel deze sessie */ }
  }
  const isWeekend = (d: Date) => d.getDay() === 0 || d.getDay() === 6
  const dagen = [...Array(7)].map((_, i) => plusDagen(start, i)).filter(d => toonWeekend || !isWeekend(d))

  const maandEinde = new Date(maand.getFullYear(), maand.getMonth() + 1, 0)
  // Kolommen van de ploegweergave volgen de gekozen periode.
  const ploegDagen = periode === 'dag' ? [dagSel]
    : periode === 'maand' ? [...Array(maandEinde.getDate())].map((_, i) => new Date(maand.getFullYear(), maand.getMonth(), i + 1))
        .filter(d => toonWeekend || !isWeekend(d))
      : dagen
  const [van, tot] = [iso(ploegDagen[0]), iso(ploegDagen[ploegDagen.length - 1])]
  // In de dagweergave springen de pijlen over het weekend zolang dat verborgen is.
  const volgendeDag = (d: Date, stap: number) => {
    let n = plusDagen(d, stap)
    while (!toonWeekend && isWeekend(n)) n = plusDagen(n, stap)
    return n
  }

  const { data: items } = useQuery({
    queryKey: ['planning', van, tot], enabled: weergave !== 'projecten',
    queryFn: () => api.get<PlanningsItemRij[]>(`/planning?van=${van}&tot=${tot}`)
  })
  const { data: medewerkers } = useQuery({
    queryKey: ['medewerker-overzicht'],
    queryFn: () => api.get<MedewerkerKeuze[]>('/medewerkers/overzicht'), staleTime: 5 * 60 * 1000
  })
  const { data: ploegen } = useQuery({ queryKey: ['ploegen'], queryFn: () => api.get<PloegRij[]>('/ploegen'), staleTime: 5 * 60 * 1000 })
  const { data: projecten } = useQuery({
    queryKey: ['projecten-keuze'],
    queryFn: () => api.get<{ id: string; nummer?: number; werfadres: string; klant: { naam: string; voornaam?: string; bedrijfsnaam?: string } }[]>('/projecten'),
    staleTime: 60 * 1000
  })
  const ververs = () => { zetFout(undefined); qc.invalidateQueries({ queryKey: ['planning'] }) }
  const bijFout = (f: unknown) => zetFout((f as Error).message)

  const leegVorm = { projectId: '', fase: 'voorbereiding' as Projectfase, toewijzing: '', geplandeDatum: '', status: 'gepland', benodigdeMaterialen: '', klantafspraken: '' }
  const [open, zetOpen] = useState(false)
  const [bewerkId, zetBewerkId] = useState<string | null>(null)
  const [vorm, zetVorm] = useState(leegVorm)
  function openNieuw(dag?: string, toewijzing?: string) {
    zetBewerkId(null)
    zetVorm({ ...leegVorm, geplandeDatum: dag ?? van, toewijzing: toewijzing ?? '' })
    zetOpen(true)
  }
  function openBewerk(item: PlanningsItemRij) {
    zetBewerkId(item.id)
    zetVorm({
      projectId: item.projectId, fase: item.fase,
      toewijzing: item.ploegId ? `ploeg:${item.ploegId}` : (item.medewerkerId ? `medewerker:${item.medewerkerId}` : ''),
      geplandeDatum: item.geplandeDatum, status: item.status,
      benodigdeMaterialen: item.benodigdeMaterialen ?? '', klantafspraken: item.klantafspraken ?? ''
    })
    zetOpen(true)
  }
  const bewaar = useMutation({
    mutationFn: () => {
      const [soort, id] = vorm.toewijzing.split(':')
      const payload = {
        projectId: vorm.projectId, fase: vorm.fase,
        medewerkerId: soort === 'medewerker' ? id : null,
        ploegId: soort === 'ploeg' ? id : null,
        geplandeDatum: vorm.geplandeDatum, status: vorm.status,
        benodigdeMaterialen: vorm.benodigdeMaterialen || null,
        klantafspraken: vorm.klantafspraken || null
      }
      return bewerkId ? api.patch(`/planning/${bewerkId}`, payload) : api.post('/planning', payload)
    },
    onSuccess: () => { ververs(); zetOpen(false) },
    onError: bijFout
  })
  const verwijder = useMutation({
    mutationFn: (id: string) => api.del(`/planning/${id}`),
    onSuccess: () => { ververs(); zetOpen(false) },
    onError: bijFout
  })

  // Ploegbeheer
  const [ploegOpen, zetPloegOpen] = useState(false)
  const [ploegBewerkId, zetPloegBewerkId] = useState<string | null>(null)
  const [ploegVorm, zetPloegVorm] = useState<{ naam: string; leden: string[] }>({ naam: '', leden: [] })
  function openPloegNieuw() { zetPloegBewerkId(null); zetPloegVorm({ naam: '', leden: [] }); zetPloegOpen(true) }
  function openPloegBewerk(p: PloegRij) { zetPloegBewerkId(p.id); zetPloegVorm({ naam: p.naam, leden: [...p.leden] }); zetPloegOpen(true) }
  const bewaarPloeg = useMutation({
    mutationFn: () => ploegBewerkId
      ? api.put(`/ploegen/${ploegBewerkId}`, { naam: ploegVorm.naam, leden: ploegVorm.leden })
      : api.post('/ploegen', { naam: ploegVorm.naam, leden: ploegVorm.leden }),
    onSuccess: () => { qc.invalidateQueries({ queryKey: ['ploegen'] }); zetPloegOpen(false) },
    onError: bijFout
  })

  const maandTekst = new Intl.DateTimeFormat('nl-BE', { month: 'long', year: 'numeric' }).format(maand)

  function ItemKaart({ item, groot }: { item: PlanningsItemRij; groot?: boolean }) {
    return (
      <button type="button" onClick={() => openBewerk(item)}
        className={clsx('focusring block w-full rounded-control border text-left transition hover:border-bronze-500',
          statusKleur[item.status], groot ? 'px-4 py-3 text-sm' : 'px-2 py-1.5 text-xs')}>
        <div className="font-semibold">{item.project.nummer ? `${item.project.nummer} · ` : ''}{weergaveNaam(item.project.klant)}</div>
        <div className="text-inkt-muted">{faseTekst[item.fase]} · {item.toegewezene}</div>
        {/* Inschatting van de plaatsing (Tom 7 dec). */}
        {inschattingTekst(item.inschatting) && <div className="font-semibold text-bronze-600">{inschattingTekst(item.inschatting)}</div>}
        {groot && (
          <div className="mt-1.5 space-y-0.5 text-xs text-inkt-muted">
            <div>{item.project.werfadres}</div>
            {item.benodigdeMaterialen && <div>Materialen: {item.benodigdeMaterialen}</div>}
            {item.klantafspraken && <div>Afspraken: {item.klantafspraken}</div>}
          </div>
        )}
      </button>
    )
  }

  // Planbordrijen: eerst de actieve ploegen, dan de medewerkers. Een medewerker
  // telt ook mee wanneer zijn ploeg is ingepland, zodat dubbelboeking opvalt.
  const bordRijen = [
    ...(ploegen ?? []).filter(p => p.isActief).map(p => ({
      sleutel: `ploeg:${p.id}`, naam: `Ploeg · ${p.naam}`,
      vanItem: (i: PlanningsItemRij) => i.ploegId === p.id
    })),
    ...(medewerkers ?? []).map(m => ({
      sleutel: `medewerker:${m.id}`, naam: m.naam,
      vanItem: (i: PlanningsItemRij) => i.medewerkerId === m.id
        || (i.ploegId != null && (ploegen ?? []).some(p => p.id === i.ploegId && p.leden.includes(m.id)))
    }))
  ]

  // Continuous horizontal scrolling in Dag and Week, like Apple Calendar, without snapping
  // (Tom 10 dec, TS-08 L22). The agenda gets a buffer of seven weeks around `centrum`; when the
  // user scrolls near an edge the buffer moves on by two weeks. `doel` is where the agenda
  // scrolls to (Vandaag and the arrows); `zicht` is the first day in view, for the label.
  const doorlopend = periode !== 'maand'
  const [centrum, zetCentrum] = useState(() => maandagVan(new Date()))
  const [zicht, zetZicht] = useState<Date>(() => maandagVan(new Date()))
  const [doel, zetDoel] = useState<{ dag: Date; tik: number }>(() => ({ dag: maandagVan(new Date()), tik: 0 }))
  const buffer = [...Array(49)].map((_, i) => plusDagen(centrum, i - 21)).filter(d => toonWeekend || !isWeekend(d))
  const perScherm = periode === 'dag' ? 1 : toonWeekend ? 7 : 5
  const gaNaar = (dag: Date) => {
    const d = new Date(dag); d.setHours(0, 0, 0, 0)
    if (Math.abs(d.getTime() - centrum.getTime()) > 14 * 86_400_000) zetCentrum(maandagVan(d))
    zetDoel(o => ({ dag: d, tik: o.tik + 1 }))
  }
  const schuif = (r: -1 | 1) => {
    if (periode === 'dag') { const n = volgendeDag(zicht, r); zetDagSel(n); gaNaar(n) }
    else if (periode === 'week') { const n = maandagVan(plusDagen(zicht, 7 * r)); zetStart(n); gaNaar(n) }
    else zetMaand(m => new Date(m.getFullYear(), m.getMonth() + r, 1))
  }
  const zichtIndex = Math.max(0, buffer.findIndex(d => iso(d) === iso(zicht)))
  const zichtLaatste = buffer[Math.min(buffer.length - 1, zichtIndex + perScherm - 1)] ?? zicht

  return (
    <>
      <PaginaKop titel="Planning" />
      {fout && <div className="mb-4"><Melding soort="fout">{fout}</Melding></div>}

      <div className="mb-4 flex flex-wrap items-center justify-between gap-4">
        <div className="flex flex-wrap items-center gap-4">
          <div className="flex gap-1 rounded-control border border-inkt/10 p-1">
            {/* No more crews (Tom 10 dec, TS-08 L15): people are added per job, so this view is the Agenda. */}
            {([['projecten', 'Projecten'], ['ploegen', 'Agenda']] as [Weergave, string][]).map(([w, t]) => (
              <button key={w} type="button" onClick={() => {
                // Switching to Projecten or Agenda always reloads that view (Tom 10 dec, TS-08 L19).
                zetWeergave(w)
                qc.invalidateQueries({ queryKey: ['agenda'] }); qc.invalidateQueries({ queryKey: ['te-plannen'] })
                qc.invalidateQueries({ queryKey: ['tijd-planning'] }); qc.invalidateQueries({ queryKey: ['projecten-kanban'] }); qc.invalidateQueries({ queryKey: ['planning'] })
              }}
                className={clsx('focusring rounded-[6px] px-3 py-1.5 text-sm font-semibold transition',
                  weergave === w ? 'bg-bronze-500 text-forest-950' : 'text-inkt-muted hover:text-inkt')}>
                {t}
              </button>
            ))}
          </div>
          {weergave === 'ploegen' && (
            /* Navigatie compact links naast de weergave (Tom 8 dec): Vandaag, pijlen en de periode. */
            <div className="flex items-center gap-1">
              <button type="button" onClick={() => {
                const nu = new Date(); nu.setHours(0, 0, 0, 0)
                const dag = !toonWeekend && isWeekend(nu) ? volgendeDag(nu, 1) : nu
                zetDagSel(dag)
                zetStart(maandagVan(nu))
                zetMaand(new Date(nu.getFullYear(), nu.getMonth(), 1))
                gaNaar(periode === 'dag' ? dag : maandagVan(nu))
              }} className="focusring mr-1 rounded-control border border-inkt/15 px-2.5 py-1 text-xs font-semibold text-inkt hover:border-bronze-500">Vandaag</button>
              <button type="button" aria-label="Vorige" onClick={() => schuif(-1)}
                className="focusring flex h-7 w-7 items-center justify-center rounded-control text-inkt-muted hover:bg-inkt/5 hover:text-inkt">←</button>
              <button type="button" aria-label="Volgende" onClick={() => schuif(1)}
                className="focusring flex h-7 w-7 items-center justify-center rounded-control text-inkt-muted hover:bg-inkt/5 hover:text-inkt">→</button>
              <div className="ml-1 text-sm font-semibold capitalize text-inkt">
                {periode === 'dag' ? new Intl.DateTimeFormat('nl-BE', { weekday: 'long', day: '2-digit', month: 'long' }).format(zicht)
                  : periode === 'week' ? `${datum(iso(zicht))} tot ${datum(iso(zichtLaatste))}` : maandTekst}
              </div>
            </div>
          )}
        </div>
        {weergave === 'ploegen' && (
          <div className="flex items-center gap-3">
            {/* Ploegen beheren is gone and Toeleveranciers moved to Beheer (Tom 10 dec, TS-08 L15). */}
            {/* Periode als keuzelijst (Tom 8 dec). */}
            <Selecteer klein className="w-28" aria-label="Periode" value={periode} onChange={e => zetPeriode(e.target.value as Periode)}>
              <option value="dag">Dag</option>
              <option value="week">Week</option>
              <option value="maand">Maand</option>
            </Selecteer>
            <Selectievak checked={toonWeekend} onChange={zetToonWeekend}>Weekend</Selectievak>
          </div>
        )}
      </div>

      {weergave === 'projecten' && <ProjectKanban />}

      {/* Ploegen: agenda van 07:00 tot 19:00 met Te plannen eronder (Tom 7 dec, TS-06 L59). */}
      {weergave === 'ploegen' && (doorlopend
        ? <Agenda dagen={buffer} maand={false} ploegen={[]} perScherm={perScherm} doel={doel} onZicht={zetZicht}
            onRand={r => zetCentrum(c => plusDagen(c, 14 * r))} />
        : <Agenda dagen={ploegDagen} maand ploegen={[]} />)}

      <Modaal open={open} titel={bewerkId ? 'Planningsitem bewerken' : 'Inplannen'} onSluit={() => zetOpen(false)}>
        <form className="space-y-4" onSubmit={e => { e.preventDefault(); bewaar.mutate() }}>
          <Selecteer label="Dossier" value={vorm.projectId} onChange={e => zetVorm({ ...vorm, projectId: e.target.value })} required>
            <option value="">Kies een dossier…</option>
            {projecten?.map(p => <option key={p.id} value={p.id}>{p.nummer ? `${p.nummer} · ` : ''}{weergaveNaam(p.klant)} · {p.werfadres}</option>)}
          </Selecteer>
          <div className="grid grid-cols-2 gap-4">
            <Selecteer label="Fase" value={vorm.fase} onChange={e => zetVorm({ ...vorm, fase: e.target.value as Projectfase })}>
              {faseOpties.map(([w, t]) => <option key={w} value={w}>{t}</option>)}
            </Selecteer>
            <Invoer label="Datum" type="date" value={vorm.geplandeDatum} onChange={e => zetVorm({ ...vorm, geplandeDatum: e.target.value })} required />
          </div>
          <div className="grid grid-cols-2 gap-4">
            <Selecteer label="Toewijzing" value={vorm.toewijzing} onChange={e => zetVorm({ ...vorm, toewijzing: e.target.value })} required>
              <option value="">Kies medewerker of ploeg…</option>
              {(ploegen ?? []).filter(p => p.isActief).map(p => <option key={p.id} value={`ploeg:${p.id}`}>Ploeg · {p.naam}</option>)}
              {(medewerkers ?? []).map(m => <option key={m.id} value={`medewerker:${m.id}`}>{m.naam}</option>)}
            </Selecteer>
            <Selecteer label="Status" value={vorm.status} onChange={e => zetVorm({ ...vorm, status: e.target.value })}>
              <option value="gepland">Gepland</option>
              <option value="bevestigd">Bevestigd</option>
              <option value="uitgevoerd">Uitgevoerd</option>
            </Selecteer>
          </div>
          <TekstVak label="Benodigde materialen" optioneel value={vorm.benodigdeMaterialen}
            onChange={e => zetVorm({ ...vorm, benodigdeMaterialen: e.target.value })} />
          <TekstVak label="Klantafspraken" optioneel value={vorm.klantafspraken}
            onChange={e => zetVorm({ ...vorm, klantafspraken: e.target.value })} />
          <div className="flex items-center justify-between gap-2">
            {bewerkId
              ? <Knop type="button" variant="destructief" onClick={() => verwijder.mutate(bewerkId)}>Verwijderen</Knop>
              : <span />}
            <div className="flex gap-2">
              <Knop type="button" variant="ghost" onClick={() => zetOpen(false)}>Annuleren</Knop>
              <Knop variant="primair" disabled={bewaar.isPending || !vorm.projectId || !vorm.toewijzing || !vorm.geplandeDatum}>
                {bewaar.isPending ? 'Bezig…' : 'Opslaan'}
              </Knop>
            </div>
          </div>
        </form>
      </Modaal>

      <Modaal open={ploegOpen} titel={ploegBewerkId ? 'Ploeg bewerken' : 'Ploegen'} onSluit={() => zetPloegOpen(false)}>
        <div className="space-y-4">
          {!ploegBewerkId && (ploegen ?? []).length > 0 && (
            <div className="space-y-2">
              {(ploegen ?? []).map(p => (
                <button key={p.id} type="button" onClick={() => openPloegBewerk(p)}
                  className="focusring flex w-full items-center justify-between rounded-control border border-inkt/10 bg-vlak-surface px-3 py-2 text-left text-sm hover:border-bronze-500">
                  <span className="font-semibold">{p.naam}</span>
                  <span className="text-xs text-inkt-muted">{p.leden.length} leden</span>
                </button>
              ))}
              <div className="border-t border-inkt/10 pt-3 text-xs font-bold uppercase tracking-[0.14em] text-inkt-muted">Nieuwe ploeg</div>
            </div>
          )}
          <form className="space-y-4" onSubmit={e => { e.preventDefault(); bewaarPloeg.mutate() }}>
            <Invoer label="Naam" value={ploegVorm.naam} onChange={e => zetPloegVorm({ ...ploegVorm, naam: e.target.value })} required />
            <div>
              <div className="mb-1.5 text-[11px] font-bold uppercase tracking-[0.14em] text-inkt-muted">Leden</div>
              <div className="space-y-2">
                {(medewerkers ?? []).map(m => (
                  <Selectievak key={m.id} checked={ploegVorm.leden.includes(m.id)}
                    onChange={aan => zetPloegVorm({ ...ploegVorm, leden: aan ? [...ploegVorm.leden, m.id] : ploegVorm.leden.filter(l => l !== m.id) })}>
                    {m.naam}
                  </Selectievak>
                ))}
              </div>
            </div>
            <div className="flex justify-end gap-2">
              <Knop type="button" variant="ghost" onClick={() => zetPloegOpen(false)}>Sluiten</Knop>
              <Knop variant="primair" disabled={bewaarPloeg.isPending || !ploegVorm.naam.trim()}>
                {bewaarPloeg.isPending ? 'Bezig…' : (ploegBewerkId ? 'Opslaan' : 'Ploeg aanmaken')}
              </Knop>
            </div>
          </form>
        </div>
      </Modaal>
    </>
  )
}
