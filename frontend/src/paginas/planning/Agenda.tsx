import { useEffect, useLayoutEffect, useRef, useState } from 'react'
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { useNavigate } from '@tanstack/react-router'
import { clsx } from 'clsx'
import { Ban, Undo2, User, UserPlus, Users } from 'lucide-react'
import { api } from '../../lib/api'
import { adresRegels, weergaveNaam } from '../../lib/formaat'
import type { PloegRij } from '../../lib/types'
import { Invoer, Knop, Melding, Modaal, Selecteer, Selectievak } from '../../ui'

/* Agenda van de ploegen (Tom 7 dec, TS-06 L59, migratie 0090).
   Dag en week: kolommen per dag, rijen per uur van 07:00 tot 19:00 zoals Apple Agenda. Een bon
   sleep je per kwartier: uit Te plannen naar een dag en een uur, of binnen de agenda naar een
   ander moment. De onderrand van een blok versleep je om de duur te wijzigen. Een klik opent de
   bon: dag, beginuur, duur en ploeg kiezen (zo lukt plannen ook op een tablet of gsm, waar slepen
   niet werkt; audit 7 dec), terug naar Te plannen of het dossier openen.
   Maand: per dag de bonnen als korte blokjes; slepen naar een dag zet de bon om 07:30.
   Te plannen onderaan: herstelling en onderhoud na Aanmaken, plaatsing en automatisatie zodra
   het project op Plaatsing plannen staat. Sleep een blok terug naar Te plannen om het vrij te maken. */

export type AgendaKaart = {
  id: string; type: 'plaatsing' | 'automatisatie' | 'herstelling' | 'onderhoud'; titel: string; status: string
  geplandStart?: string | null; geplandEind?: string | null; ploegId?: string | null; ploeg?: string | null
  lijnen: number; mensen: { id: string; naam: string; functie?: string | null }[]; aanvulling?: string | null; geschatteUren?: number | null; plaatsers?: number | null; transport?: string | null
  project: { id: string; volgnummer: number; werfadres: string; dossierNummer?: number | null
    klant?: { naam: string; voornaam?: string; bedrijfsnaam?: string } | null }
}

const TYPE_VOLGORDE = ['plaatsing', 'automatisatie', 'herstelling', 'onderhoud']
const volgnr = (titel: string) => Number(titel.match(/(\d+)\s*$/)?.[1] ?? 0)
// Plannen kan van 05:00 tot 21:00; in beeld staat standaard 07:00 tot 18:00, de rest is scrollen (Tom 10 dec, TS-08 L11).
const BEGIN = 5 * 60          // 05:00
const EINDE = 21 * 60         // 21:00
const ZICHT_BEGIN = 7 * 60    // 07:00 bovenaan in beeld
const ZICHT_EINDE = 18 * 60   // tot ongeveer 18:00 zichtbaar zonder scrollen
const PX_PER_MIN = 1          // 60 px per uur
const STAP = 15               // slepen per kwartier
const WERKDAG_MIN = 8 * 60    // een werkdag in de schatting
const STANDAARD_MIN = 120     // herstelling en onderhoud zonder schatting
const STANDAARD_START = 7 * 60 + 30 // maandweergave: 07:30

const PLOEGKLEUREN = [
  'border-bronze-500 bg-bronze-500/15', 'border-olive-500 bg-olive-500/15', 'border-[#3f6f8f] bg-[#3f6f8f]/15',
  'border-corten-500 bg-corten-500/15', 'border-[#7a5c8e] bg-[#7a5c8e]/15'
]
const typeStip: Record<string, string> = {
  plaatsing: 'bg-bronze-500', automatisatie: 'bg-[#3f6f8f]', herstelling: 'bg-corten-500', onderhoud: 'bg-olive-500'
}

type Afwezig = { medewerkerId: string; naam: string; datum: string; type: string; deel: string; aangevraagd: boolean; vanUur?: string | null; totUur?: string | null }
const hhmm = (t?: string | null) => { if (!t) return null; const [h, m] = t.split(':').map(Number); return h * 60 + (m || 0) }
const AFW: Record<string, string> = { vakantie: 'vakantie', recuperatie: 'recup', ziekte: 'ziek', onbetaald: 'onbetaald' }
// Diagonal corten hatching for blocked time (TS-08 L17).
const ARCERING = 'repeating-linear-gradient(135deg, rgba(166,84,50,.13) 0 6px, rgba(166,84,50,.04) 6px 12px)'
// Always visible, lighter: someone is absent or it is a public holiday (Tom 13 dec, TS-08 L27).
const ARCERING_ZACHT = 'repeating-linear-gradient(135deg, rgba(166,84,50,.07) 0 6px, rgba(166,84,50,.02) 6px 12px)'
const iso = (d: Date) => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`
const uur = (min: number) => `${String(Math.floor(min / 60)).padStart(2, '0')}:${String(min % 60).padStart(2, '0')}`
const minVan = (d: Date) => d.getHours() * 60 + d.getMinutes()
const opDag = (dag: Date, min: number) => { const d = new Date(dag); d.setHours(0, 0, 0, 0); d.setMinutes(min); return d }
const rond = (min: number) => Math.round(min / STAP) * STAP
const duurVan = (k: AgendaKaart) => {
  if (k.geplandStart && k.geplandEind) return (new Date(k.geplandEind).getTime() - new Date(k.geplandStart).getTime()) / 60000
  if (k.geschatteUren) return Math.min(Math.round(k.geschatteUren * 60 / STAP) * STAP, WERKDAG_MIN)
  return STANDAARD_MIN
}
const schatTekst = (u?: number | null) => {
  if (!u) return null
  const d = Math.floor(u / 8), r = Math.round((u - d * 8) * 10) / 10
  return [d ? `${d} d` : '', r ? `${String(r).replace('.', ',')} u` : ''].filter(Boolean).join(' ')
}

export default function Agenda({ dagen, maand, ploegen, perScherm = 5, doel, onZicht, onRand }: {
  dagen: Date[]; maand: boolean; ploegen: PloegRij[]
  // Continuous horizontal scrolling (TS-08 L22): days in view, scroll target, first day in view, buffer edge reached.
  perScherm?: number; doel?: { dag: Date; tik: number }; onZicht?: (d: Date) => void; onRand?: (r: -1 | 1) => void
}) {
  // Current time, refreshed every minute, for today's marker and the now line (TS-08 L12).
  const [nu, zetNu] = useState(() => new Date())
  useEffect(() => { const t = window.setInterval(() => zetNu(new Date()), 60_000); return () => window.clearInterval(t) }, [])
  const qc = useQueryClient()
  const navigeer = useNavigate()
  const [fout, zetFout] = useState<string>()
  const van = new Date(dagen[0]); van.setHours(0, 0, 0, 0)
  const tot = new Date(dagen[dagen.length - 1]); tot.setHours(23, 59, 59, 0)
  const { data: gepland } = useQuery({
    queryKey: ['agenda', iso(van), iso(tot)], placeholderData: vorige => vorige,
    queryFn: () => api.get<AgendaKaart[]>(`/agenda?van=${encodeURIComponent(van.toISOString())}&tot=${encodeURIComponent(tot.toISOString())}`)
  })
  const { data: tePlannen } = useQuery({ queryKey: ['te-plannen'], queryFn: () => api.get<AgendaKaart[]>('/agenda/te-plannen') })
  // Afwezigheden en feestdagen uit de tijdsregistratie (TS-18 5.5): met type, ook aangevraagd (lichter).
  const { data: tijd } = useQuery({
    queryKey: ['tijd-planning', iso(van), iso(tot)], retry: false, placeholderData: vorige => vorige,
    queryFn: () => api.get<{ afwezig: Afwezig[]; feestdagen: { datum: string; naam: string; soort: string }[] }>(`/tijd/planning?van=${iso(van)}&tot=${iso(tot)}`)
  })
  // Mensen manueel aan een bon toevoegen (Tom 9 dec, TS-06 L79): techniekers en plaatsers uit Beheer.
  const { data: mensen } = useQuery({ queryKey: ['agenda-mensen'], queryFn: () => api.get<{ id: string; naam: string; functie: string }[]>('/agenda/mensen'), staleTime: 5 * 60_000 })
  const [mensKaart, zetMensKaart] = useState<AgendaKaart | null>(null)
  const [gekozen, zetGekozen] = useState<string[]>([])
  const openMensen = (k: AgendaKaart) => { zetMensKaart(k); zetGekozen((k.mensen ?? []).map(m => m.id)) }
  // A job without people cannot be dropped in the agenda: the people window opens first and the job is
  // placed once someone is chosen (Tom 10 dec, TS-08 L24).
  const [wachtOp, zetWachtOp] = useState<{ k: AgendaKaart; dag: Date; min: number } | null>(null)
  const zetMensen = useMutation({
    mutationFn: (v: { id: string; ids: string[] }) => api.put(`/agenda/werkbonnen/${v.id}/mensen`, { medewerkerIds: v.ids }),
    onSuccess: (_r, v) => {
      ververs(); zetMensKaart(null)
      if (wachtOp && wachtOp.k.id === v.id) {
        const k = { ...wachtOp.k, mensen: (mensen ?? []).filter(m => v.ids.includes(m.id)) }
        zetWachtOp(null)
        probeerOp(k, wachtOp.dag, wachtOp.min)
      }
      zetOpen(o => o && o.id === v.id ? { ...o, mensen: (mensen ?? []).filter(m => v.ids.includes(m.id)) } : o)
    },
    onError: f => zetFout((f as Error).message)
  })
  const afwezigOp = (dag: Date) => (tijd?.afwezig ?? []).filter(a => a.datum === iso(dag))
  const feestOp = (dag: Date) => (tijd?.feestdagen ?? []).find(f => f.datum === iso(dag))
  // Waarschuwing: wie van de ploeg van deze kaart is die dag afwezig?
  const afwezigInPloeg = (k: { ploegId?: string | null; geplandStart?: string | null; mensen?: { id: string }[] }) => {
    if ((!k.ploegId && !k.mensen?.length) || !k.geplandStart) return []
    const leden = [...(ploegen.find(p => p.id === k.ploegId)?.leden ?? []), ...(k.mensen ?? []).map(m => m.id)]
    const dag = iso(new Date(k.geplandStart))
    return (tijd?.afwezig ?? []).filter(a => a.datum === dag && leden.includes(a.medewerkerId))
  }
  const afwTekst = (a: Afwezig) => `${a.naam} · ${AFW[a.type] ?? a.type}${a.deel === 'vm' ? ' (vm)' : a.deel === 'nm' ? ' (nm)' : ''}${a.aangevraagd ? ' (aangevraagd)' : ''}`
  const AfwBand = ({ dag }: { dag: Date }) => {
    const f = feestOp(dag), lijst = afwezigOp(dag)
    if (!f && !lijst.length) return null
    return (
      <div className="mt-1 flex flex-wrap gap-1 normal-case tracking-normal">
        {f && <span className="rounded-chip bg-inkt/[.08] px-1.5 text-[10px] font-semibold text-inkt-muted">{f.naam}</span>}
        {lijst.map(a => (
          <span key={a.medewerkerId} title={afwTekst(a)}
            className={clsx('rounded-chip px-1.5 text-[10px] font-semibold', a.aangevraagd ? 'border border-dashed border-inkt/20 text-inkt-faint' : 'bg-corten-500/10 text-corten-600')}>
            {a.naam} · {AFW[a.type] ?? a.type}{a.deel === 'vm' ? ' vm' : a.deel === 'nm' ? ' nm' : ''}
          </span>
        ))}
      </div>
    )
  }
  const ververs = () => { qc.invalidateQueries({ queryKey: ['agenda'] }); qc.invalidateQueries({ queryKey: ['te-plannen'] }); qc.invalidateQueries({ queryKey: ['projecten-kanban'] }) }
  const plan = useMutation({
    mutationFn: (v: { id: string; start: Date | null; eind: Date | null; ploegId: string | null }) =>
      api.put(`/agenda/werkbonnen/${v.id}`, { start: v.start?.toISOString() ?? null, eind: v.eind?.toISOString() ?? null, ploegId: v.ploegId }),
    onSuccess: () => { zetFout(undefined); ververs() },
    onError: f => { zetFout((f as Error).message); ververs() }
  })
  const kleurVan = (ploegId?: string | null) => {
    const i = ploegen.findIndex(p => p.id === ploegId)
    return i < 0 ? 'border-inkt/25 bg-white' : PLOEGKLEUREN[i % PLOEGKLEUREN.length]
  }
  const alle = [...(gepland ?? []), ...(tePlannen ?? [])]
  const vind = (id: string) => alle.find(k => k.id === id)

  // Slepen: een bon (uit Te plannen of de agenda) naar een dag en een kwartier.
  const [sleep, zetSleep] = useState<{ id: string; grijp: number } | null>(null)
  // Dragging a planned job over Te plannen (TS-08 L21).
  const [overTp, zetOverTp] = useState(false)
  const terugMogelijk = !!sleep && !!vind(sleep.id)?.geplandStart
  useEffect(() => { if (!sleep) zetOverTp(false) }, [sleep])
  const [schaduw, zetSchaduw] = useState<{ dag: string; min: number; duur: number } | null>(null)
  const zetOp = (k: AgendaKaart, dag: Date, min: number) => {
    const duur = duurVan(k)
    const start = Math.max(BEGIN, Math.min(rond(min), EINDE - STAP))
    const eind = Math.min(start + duur, EINDE)
    plan.mutate({ id: k.id, start: opDag(dag, start), eind: opDag(dag, eind), ploegId: k.ploegId ?? null })
  }

  // Absence blocks for the people on a card (Tom 10 dec, TS-08 L17): a full day blocks the whole
  // column, a half day only its hours. Only the dragged card's people count; other jobs that day
  // are not affected.
  // An official public holiday blocks every job, with or without people (Tom 10 dec, TS-08 L20).
  type Blok = { s: number; e: number; naam: string; soort: string; aangevraagd?: boolean }
  const blokkenVoor = (k: AgendaKaart | undefined, dag: Date): Blok[] => {
    if (!k) return []
    const f = feestOp(dag)
    const feest: Blok[] = f && f.soort === 'feestdag' ? [{ s: BEGIN, e: EINDE, naam: f.naam, soort: 'feestdag' }] : []
    const ids = (k.mensen ?? []).map(m => m.id)
    return [...feest, ...(tijd?.afwezig ?? []).filter(a => a.datum === iso(dag) && ids.includes(a.medewerkerId))
      .map(a => ({ s: hhmm(a.vanUur) ?? BEGIN, e: hhmm(a.totUur) ?? EINDE, naam: a.naam, soort: AFW[a.type] ?? a.type, aangevraagd: a.aangevraagd }))]
  }
  const botsing = (k: AgendaKaart, dag: Date, start: number, duur: number) =>
    blokkenVoor(k, dag).filter(b => start < b.e && start + duur > b.s)
  const blokTekst = (b: Blok) => b.soort === 'feestdag' ? `${b.naam} · feestdag`
    : `${b.naam} · ${b.soort}${b.s <= BEGIN && b.e >= EINDE ? ' · hele dag' : ` · ${uur(b.s)} tot ${uur(b.e)}`}`
  // Pop-up when someone still drops a job on a blocked moment.
  const [geblokkeerd, zetGeblokkeerd] = useState<{ k: AgendaKaart; dag: Date; blokken: Blok[] } | null>(null)
  function probeerOp(k: AgendaKaart, dag: Date, min: number) {
    if (!k.mensen?.length) { zetWachtOp({ k, dag, min }); openMensen(k); return }
    const start = Math.max(BEGIN, Math.min(rond(min), EINDE - STAP))
    const lijst = botsing(k, dag, start, Math.min(duurVan(k), EINDE - start))
    if (lijst.length) { zetGeblokkeerd({ k, dag, blokken: lijst }); return }
    zetOp(k, dag, min)
  }

  // Duur wijzigen met de onderrand.
  const [rek, zetRek] = useState<{ id: string; dag: Date; start: number; duur: number; y0: number } | null>(null)
  useEffect(() => {
    if (!rek) return
    const beweeg = (e: MouseEvent) => {
      const duur = Math.max(STAP, rond(rek.duur + (e.clientY - rek.y0) / PX_PER_MIN))
      zetRek(r => r && { ...r, duur: Math.min(duur, EINDE - r.start) })
    }
    const los = () => {
      const k = vind(rek.id)
      const lijst = k ? botsing(k, rek.dag, rek.start, rek.duur) : []
      if (k && lijst.length) zetGeblokkeerd({ k, dag: rek.dag, blokken: lijst })
      else if (k) plan.mutate({ id: k.id, start: opDag(rek.dag, rek.start), eind: opDag(rek.dag, rek.start + rek.duur), ploegId: k.ploegId ?? null })
      zetRek(null)
    }
    window.addEventListener('mousemove', beweeg)
    window.addEventListener('mouseup', los, { once: true })
    return () => { window.removeEventListener('mousemove', beweeg); window.removeEventListener('mouseup', los) }
  }, [rek?.id]) // eslint-disable-line react-hooks/exhaustive-deps

  const [open, zetOpen] = useState<AgendaKaart | null>(null)
  // Formulier in het kaartvenster: dag, beginuur en duur.
  const [vorm, zetVorm] = useState<{ dag: string; start: number; duur: number }>({ dag: '', start: STANDAARD_START, duur: STANDAARD_MIN })
  const openKaart = (k: AgendaKaart) => {
    const vandaag = new Date()
    const standaardDag = dagen.some(d => iso(d) === iso(vandaag)) ? vandaag : dagen[0]
    const s = k.geplandStart ? new Date(k.geplandStart) : null
    zetVorm({
      dag: iso(s ?? standaardDag),
      start: s ? minVan(s) : STANDAARD_START,
      duur: Math.min(duurVan(k), EINDE - (s ? minVan(s) : STANDAARD_START))
    })
    zetOpen(k)
  }
  const kwartieren = Array.from({ length: (EINDE - BEGIN) / STAP }, (_, i) => BEGIN + i * STAP)
  const duurTekst = (m: number) => [Math.floor(m / 60) ? `${Math.floor(m / 60)} u` : '', m % 60 ? `${m % 60} min` : ''].filter(Boolean).join(' ')
  const bewaarVorm = () => {
    if (!open || !vorm.dag) return
    const [j, m, d] = vorm.dag.split('-').map(Number)
    const dag = new Date(j, m - 1, d)
    const eind = Math.min(vorm.start + vorm.duur, EINDE)
    const lijst = botsing(open, dag, vorm.start, eind - vorm.start)
    if (lijst.length) { zetGeblokkeerd({ k: open, dag, blokken: lijst }); return }
    plan.mutate({ id: open.id, start: opDag(dag, vorm.start), eind: opDag(dag, eind), ploegId: open.ploegId ?? null })
    zetOpen(null)
  }

  // Blokken van een dag naast elkaar zetten als ze overlappen.
  // Bij het openen en bij een andere week: scroll naar 07:00, of naar de vroegste bon als die vroeger begint.
  const scrollZone = useRef<HTMLDivElement>(null)
  const vroegste = (gepland ?? []).filter(k => k.geplandStart).reduce((m, k) => Math.min(m, minVan(new Date(k.geplandStart!))), ZICHT_BEGIN)
  useEffect(() => {
    if (scrollZone.current) scrollZone.current.scrollTop = (Math.max(BEGIN, vroegste - 30) - BEGIN) * PX_PER_MIN
  }, [maand ? iso(van) : doel?.tik]) // eslint-disable-line react-hooks/exhaustive-deps

  // ---- Continuous horizontal scrolling like Apple Calendar, no snapping (Tom 10 dec, TS-08 L22) ----
  const [breedte, zetBreedte] = useState(0)
  useEffect(() => {
    const el = scrollZone.current
    if (!el || maand) return
    const ro = new ResizeObserver(() => zetBreedte(el.clientWidth))
    ro.observe(el); zetBreedte(el.clientWidth)
    return () => ro.disconnect()
  }, [maand])
  const dagW = Math.max(110, breedte > 0 ? (breedte - 64) / perScherm : 160)
  const bewaard = useRef<{ dag: string; rest: number } | null>(null)
  const doelOpen = useRef<string | null>(null)
  const randKlaar = useRef(false)
  const zichtNu = useRef('')
  const zachtig = () => !window.matchMedia?.('(prefers-reduced-motion: reduce)').matches
  // Scroll so that `dag` (or the first day after it) is the first column in view.
  const scrolNaar = (dagIso: string, zacht: boolean) => {
    const el = scrollZone.current
    const i = dagen.findIndex(d => iso(d) >= dagIso)
    if (!el || i < 0) return false
    el.scrollTo({ left: i * dagW, behavior: zacht && zachtig() ? 'smooth' : 'auto' })
    return true
  }
  // A new target from Vandaag or the arrows: smooth when it is in the buffer, otherwise after the buffer moved.
  useEffect(() => {
    if (maand || !doel) return
    const d = iso(doel.dag)
    if (scrolNaar(d, doel.tik > 0)) doelOpen.current = null
    else doelOpen.current = d
  }, [doel?.tik, maand]) // eslint-disable-line react-hooks/exhaustive-deps
  // The buffer moved or the column width changed: keep the same day at the same place, without a jump.
  const bufferSleutel = `${dagen.length ? iso(dagen[0]) : ''}|${dagen.length}|${Math.round(dagW)}`
  useLayoutEffect(() => {
    const el = scrollZone.current
    if (maand || !el || breedte === 0) return
    randKlaar.current = false
    if (doelOpen.current && scrolNaar(doelOpen.current, false)) { doelOpen.current = null; return }
    if (bewaard.current) {
      const i = dagen.findIndex(d => iso(d) >= bewaard.current!.dag)
      if (i >= 0) el.scrollLeft = i * dagW + bewaard.current.rest
    } else if (doel) scrolNaar(iso(doel.dag), false)
  }, [bufferSleutel, breedte]) // eslint-disable-line react-hooks/exhaustive-deps
  const opScroll = () => {
    const el = scrollZone.current
    if (maand || !el || !dagen.length) return
    const i = Math.min(dagen.length - 1, Math.max(0, Math.floor((el.scrollLeft + 1) / dagW)))
    bewaard.current = { dag: iso(dagen[i]), rest: el.scrollLeft - i * dagW }
    const eerste = Math.min(dagen.length - 1, Math.round(el.scrollLeft / dagW))
    if (zichtNu.current !== iso(dagen[eerste])) { zichtNu.current = iso(dagen[eerste]); onZicht?.(dagen[eerste]) }
    if (!randKlaar.current && el.scrollLeft < dagW * 4) { randKlaar.current = true; onRand?.(-1) }
    else if (!randKlaar.current && el.scrollLeft + el.clientWidth > el.scrollWidth - dagW * 4) { randKlaar.current = true; onRand?.(1) }
  }
  // Trackpad and wheel: lock to the axis the gesture started on, so the agenda never drifts diagonally.
  // Shift plus wheel scrolls sideways. Momentum from the trackpad arrives as wheel events and keeps working.
  useEffect(() => {
    const el = scrollZone.current
    if (!el || maand) return
    let as: 'x' | 'y' | null = null
    let stil: number | undefined
    const wiel = (e: WheelEvent) => {
      if (e.ctrlKey) return // pinch zoom stays with the browser
      const dx = e.shiftKey && !e.deltaX ? e.deltaY : e.deltaX
      const dy = e.shiftKey && !e.deltaX ? 0 : e.deltaY
      if (!as) as = Math.abs(dx) > Math.abs(dy) ? 'x' : 'y'
      window.clearTimeout(stil); stil = window.setTimeout(() => { as = null }, 160)
      if (as === 'x') { e.preventDefault(); el.scrollLeft += dx }
      else if (el.scrollHeight > el.clientHeight) {
        const kan = (dy < 0 && el.scrollTop > 0) || (dy > 0 && el.scrollTop + el.clientHeight < el.scrollHeight)
        if (kan) { e.preventDefault(); el.scrollTop += dy }
      }
    }
    el.addEventListener('wheel', wiel, { passive: false })
    return () => { el.removeEventListener('wheel', wiel); window.clearTimeout(stil) }
  }, [maand])
  // While dragging a job: scroll along near the edges, slowly at the edge and faster further in.
  const randScroll = (e: React.DragEvent) => {
    const el = scrollZone.current
    if (!el || maand) return
    const r = el.getBoundingClientRect()
    const zone = 70
    const links = e.clientX - (r.left + 64), rechts = r.right - e.clientX
    if (links < zone) el.scrollLeft -= Math.ceil((zone - Math.max(0, links)) / 5)
    else if (rechts < zone) el.scrollLeft += Math.ceil((zone - Math.max(0, rechts)) / 5)
    const boven = e.clientY - r.top - 56, onder = r.bottom - e.clientY
    if (boven < 40) el.scrollTop -= Math.ceil((40 - Math.max(0, boven)) / 4)
    else if (onder < 40) el.scrollTop += Math.ceil((40 - Math.max(0, onder)) / 4)
  }
  const blokkenVan = (dag: Date) => {
    const lijst = (gepland ?? []).filter(k => k.geplandStart && iso(new Date(k.geplandStart)) === iso(dag))
      .map(k => {
        const s = minVan(new Date(k.geplandStart!))
        const d = rek?.id === k.id ? rek.duur : duurVan(k)
        return { k, s, e: s + d }
      }).sort((a, b) => a.s - b.s || b.e - a.e)
    const kolommen: number[] = []
    const geplaatst = lijst.map(b => {
      let c = kolommen.findIndex(e => e <= b.s)
      if (c < 0) { c = kolommen.length; kolommen.push(b.e) } else kolommen[c] = b.e
      return { ...b, c }
    })
    return geplaatst.map(b => ({ ...b, n: Math.max(1, ...geplaatst.filter(x => x.s < b.e && x.e > b.s).map(x => x.c + 1)) }))
  }

  const sleepStart = (e: React.DragEvent, k: AgendaKaart) => {
    const r = (e.currentTarget as HTMLElement).getBoundingClientRect()
    // Ook vanuit Te plannen telt waar je de kaart vastnam, zodat het gestippelde vak onder de
    // kaart valt en niet onder de muis (Tom 8 dec).
    zetSleep({ id: k.id, grijp: e.clientY - r.top })
    e.dataTransfer.effectAllowed = 'move'
    e.dataTransfer.setData('text/plain', k.id)
  }
  const minUitY = (e: React.DragEvent, kolom: HTMLElement) =>
    BEGIN + (e.clientY - kolom.getBoundingClientRect().top - (sleep?.grijp ?? 0)) / PX_PER_MIN

  const kaartInhoud = (k: AgendaKaart, compact?: boolean) => (
    <>
      <div className="flex items-center gap-1.5 truncate font-semibold text-inkt">
        <span className={clsx('h-2 w-2 flex-none rounded-full', typeStip[k.type])} />{k.titel}
        {k.project.dossierNummer && <span className="font-normal text-inkt-muted">· {k.project.dossierNummer}</span>}
        {afwezigInPloeg(k).length > 0 && <span className="ml-auto flex-none text-corten-600" title={`Afwezig: ${afwezigInPloeg(k).map(afwTekst).join(', ')}`}>⚠</span>}
        <button type="button" title="Techniekers of plaatsers toevoegen" draggable={false}
          onClick={e => { e.stopPropagation(); openMensen(k) }} onMouseDown={e => e.stopPropagation()}
          className={clsx('focusring flex-none rounded p-0.5 text-inkt-muted hover:bg-bronze-500/15 hover:text-bronze-600', afwezigInPloeg(k).length === 0 && 'ml-auto')}>
          <UserPlus size={14} />
        </button>
      </div>
      {/* People on the job with a person icon (one) or people icon (several), Tom 10 dec, TS-08 L13. */}
      {(k.mensen?.length ?? 0) > 0 && (
        <div className="flex items-center gap-1 truncate font-semibold text-bronze-600">
          {k.mensen.length > 1 ? <Users size={12} strokeWidth={2} className="flex-none" aria-hidden="true" /> : <User size={12} strokeWidth={2} className="flex-none" aria-hidden="true" />}
          <span className="truncate">{k.mensen.map(m => m.naam).join(', ')}</span>
        </div>
      )}
      <div className="truncate text-inkt-body">{weergaveNaam(k.project.klant ?? undefined)}</div>
      {/* Kaart: type, naam, straat en huisnummer, postcode en gemeente (Tom 8 dec). */}
      {!compact && adresRegels(k.project.werfadres).map((r, i) => <div key={i} className="truncate text-inkt-muted">{r}</div>)}
      {/* De ploeg lees je af aan de kleur, niet als tekst (Tom 8 dec). */}
      {/* Aanvulling van het (sub)project (Tom 8 dec, 0100). */}
      {!compact && k.aanvulling && <div className="truncate text-inkt-body">{k.aanvulling}</div>}
      {!compact && (schatTekst(k.geschatteUren) || k.plaatsers || k.transport) && (
        <div className="truncate text-inkt-muted">
          {[schatTekst(k.geschatteUren) && `geschat ${schatTekst(k.geschatteUren)}`,
            k.plaatsers ? `${k.plaatsers} ${k.type === 'plaatsing' ? 'plaatsers' : 'techniekers'}` : null, k.transport].filter(Boolean).join(' · ')}
        </div>
      )}
    </>
  )

  const uren = Array.from({ length: (EINDE - BEGIN) / 60 }, (_, i) => BEGIN + i * 60)
  const vandaag = iso(nu)
  const nuMin = nu.getHours() * 60 + nu.getMinutes()
  // Today's date as a bronze pill, the way most calendars mark it (Tom 10 dec, TS-08 L12).
  const dagLabel = (dag: Date, opties: Intl.DateTimeFormatOptions) => {
    const delen = new Intl.DateTimeFormat('nl-BE', opties).formatToParts(dag)
    const dagNr = delen.find(d => d.type === 'day')?.value ?? ''
    const rest = delen.filter(d => d.type !== 'day').map(d => d.value).join('').trim()
    return iso(dag) === vandaag
      ? <span className="inline-flex items-center gap-1.5">{rest}<span className="inline-flex h-5 min-w-5 items-center justify-center rounded-full bg-bronze-500 px-1 text-stone2-50">{dagNr}</span></span>
      : <>{rest} {dagNr}</>
  }

  return (
    <div className="space-y-4">
      {fout && <Melding soort="fout" onSluit={() => zetFout(undefined)}>{fout}</Melding>}
      {maand ? (
        <div className="grid gap-px overflow-hidden rounded-control border border-inkt/10 bg-inkt/10"
          style={{ gridTemplateColumns: `repeat(${new Set(dagen.map(d => d.getDay())).size}, minmax(0, 1fr))` }}>
          {/* Lege vakjes voor de eerste dag, zodat maandag altijd links staat. */}
          {Array.from({ length: (dagen[0].getDay() + 6) % 7 }, (_, i) => <div key={`leeg${i}`} className="bg-vlak-canvas" />)}
          {dagen.map(dag => {
            const dagKaarten = (gepland ?? []).filter(k => k.geplandStart && iso(new Date(k.geplandStart)) === iso(dag))
            return (
              <div key={iso(dag)}
                onDragOver={e => { if (sleep) { e.preventDefault(); zetSchaduw({ dag: iso(dag), min: STANDAARD_START, duur: 0 }) } }}
                onDrop={e => { e.preventDefault(); const k = sleep && vind(sleep.id); if (k) probeerOp(k, dag, minVan(k.geplandStart ? new Date(k.geplandStart) : opDag(dag, STANDAARD_START))); zetSleep(null); zetSchaduw(null) }}
                style={sleep && blokkenVoor(vind(sleep.id), dag).some(b => b.s <= BEGIN && b.e >= EINDE) ? { backgroundImage: ARCERING } : undefined}
                className={clsx('min-h-24 p-1.5 transition-colors', schaduw?.dag === iso(dag) ? 'bg-bronze-500/10' : iso(dag) === vandaag ? 'bg-[#F6EEE2]' : 'bg-vlak-surface')}>
                <div className={clsx('mb-1 text-xs font-semibold', iso(dag) === vandaag ? 'text-bronze-600' : 'text-inkt-muted')}>
                  {dagLabel(dag, { weekday: 'short', day: '2-digit' })}<AfwBand dag={dag} /></div>
                <div className="space-y-1">
                  {dagKaarten.map(k => (
                    <button key={k.id} type="button" draggable onDragStart={e => sleepStart(e, k)} onDragEnd={() => { zetSleep(null); zetSchaduw(null) }}
                      onClick={() => openKaart(k)}
                      className={clsx('focusring block w-full truncate rounded-[6px] border-l-[3px] px-1.5 py-0.5 text-left text-[11px]', kleurVan(k.ploegId))}>
                      {afwezigInPloeg(k).length > 0 && <span className="text-corten-600" title={afwezigInPloeg(k).map(afwTekst).join(', ')}>⚠ </span>}
                      <span className="font-semibold">{uur(minVan(new Date(k.geplandStart!)))}</span> {k.titel} · {k.project.dossierNummer ?? ''}
                    </button>
                  ))}
                </div>
              </div>
            )
          })}
        </div>
      ) : (
        <div ref={scrollZone} tabIndex={0} aria-label="Agenda, scroll horizontaal door de dagen"
          onScroll={opScroll} onDragOver={randScroll}
          onKeyDown={e => {
            if (e.target !== e.currentTarget) return
            if (e.key === 'ArrowLeft' || e.key === 'ArrowRight') {
              e.preventDefault()
              e.currentTarget.scrollBy({ left: (e.key === 'ArrowLeft' ? -1 : 1) * dagW, behavior: zachtig() ? 'smooth' : 'auto' })
            }
          }}
          className="focusring overflow-auto overscroll-x-contain rounded-control border border-inkt/10 bg-vlak-surface"
          style={{ maxHeight: `calc(${(ZICHT_EINDE - ZICHT_BEGIN) * PX_PER_MIN}px + 3.5rem)` }}>
          <div className="grid" style={{ gridTemplateColumns: `64px repeat(${dagen.length}, ${dagW}px)`, width: 64 + dagen.length * dagW }}>
            {/* De dagkop blijft staan tijdens het scrollen; de urenkolom blijft links staan (TS-08 L22). */}
            <div className="sticky left-0 top-0 z-30 border-b border-inkt/10 bg-vlak-surface px-2 py-2 text-xs font-bold uppercase tracking-[0.1em] text-inkt-muted">Uren</div>
            {dagen.map(dag => (
              <div key={iso(dag)} className={clsx('sticky top-0 z-20 border-b border-l border-inkt/10 px-2 py-2 text-xs font-bold uppercase tracking-[0.1em]',
                iso(dag) === vandaag ? 'bg-[#F6EEE2] text-bronze-600' : 'bg-vlak-surface text-inkt-muted')}>
                {dagLabel(dag, { weekday: dagen.length === 1 ? 'long' : 'short', day: '2-digit' })}
                <AfwBand dag={dag} />
              </div>
            ))}
            {/* Uren links, vast bij horizontaal scrollen */}
            <div className="sticky left-0 z-20 bg-vlak-surface" style={{ height: (EINDE - BEGIN) * PX_PER_MIN }}>
              {uren.map(u => (
                <div key={u} className="absolute right-2 -translate-y-1/2 text-[11px] text-inkt-muted" style={{ top: (u - BEGIN) * PX_PER_MIN }}>
                  {u === BEGIN ? '' : uur(u)}</div>
              ))}
            </div>
            {dagen.map(dag => (
              <div key={iso(dag)} className="relative border-l border-inkt/10" style={{ height: (EINDE - BEGIN) * PX_PER_MIN }}
                onDragOver={e => {
                  if (!sleep) return
                  e.preventDefault()
                  const k = vind(sleep.id)
                  zetSchaduw({ dag: iso(dag), min: Math.max(BEGIN, Math.min(rond(minUitY(e, e.currentTarget)), EINDE - STAP)), duur: k ? duurVan(k) : STANDAARD_MIN })
                }}
                onDragLeave={e => { if (!e.currentTarget.contains(e.relatedTarget as Node)) zetSchaduw(s => s?.dag === iso(dag) ? null : s) }}
                onDrop={e => {
                  e.preventDefault()
                  const k = sleep && vind(sleep.id)
                  if (k) probeerOp(k, dag, minUitY(e, e.currentTarget))
                  zetSleep(null); zetSchaduw(null)
                }}>
                {/* Today: a light bronze tint over the column and a line at the current time (TS-08 L12). */}
                {iso(dag) === vandaag && <div className="pointer-events-none absolute inset-0 bg-bronze-500/[.05]" />}
                {iso(dag) === vandaag && nuMin >= BEGIN && nuMin <= EINDE && (
                  <div className="pointer-events-none absolute inset-x-0 z-10 border-t-2 border-corten-500" style={{ top: (nuMin - BEGIN) * PX_PER_MIN }}>
                    <span className="absolute -left-1 -top-[5px] h-2 w-2 rounded-full bg-corten-500" />
                  </div>
                )}
                {/* Vroeg en laat (voor 07:00, na 18:00) licht getint: kan, maar valt buiten de gewone werkdag. */}
                <div className="pointer-events-none absolute inset-x-0 top-0 bg-inkt/[.035]" style={{ height: (ZICHT_BEGIN - BEGIN) * PX_PER_MIN }} />
                <div className="pointer-events-none absolute inset-x-0 bg-inkt/[.035]" style={{ top: (ZICHT_EINDE - BEGIN) * PX_PER_MIN, bottom: 0 }} />
                {/* Uurlijnen en halfuurlijnen */}
                {uren.map(u => (
                  <div key={u}>
                    <div className="absolute inset-x-0 border-t border-inkt/[.08]" style={{ top: (u - BEGIN) * PX_PER_MIN }} />
                    <div className="absolute inset-x-0 border-t border-dashed border-inkt/[.04]" style={{ top: (u + 30 - BEGIN) * PX_PER_MIN }} />
                  </div>
                ))}
                {/* Always: absences and a public holiday of this day lightly hatched with their names, so you see at a
                    glance who is away (Tom 13 dec, TS-08 L27). While dragging, the dragged job's own blocks turn stronger below. */}
                {(() => {
                  const sterk = sleep ? blokkenVoor(vind(sleep.id), dag) : []
                  const f = feestOp(dag)
                  const alle: Blok[] = [
                    ...(f && f.soort === 'feestdag' ? [{ s: BEGIN, e: EINDE, naam: f.naam, soort: 'feestdag' }] : []),
                    ...afwezigOp(dag).map(a => ({ s: hhmm(a.vanUur) ?? BEGIN, e: hhmm(a.totUur) ?? EINDE, naam: a.naam, soort: AFW[a.type] ?? a.type, aangevraagd: a.aangevraagd }))
                  ].filter(b => !sterk.some(x => x.naam === b.naam && x.s === b.s && x.e === b.e))
                  return alle.map((b, i) => (
                    <div key={`z${i}`} className="pointer-events-none absolute inset-x-0 z-[1] border-y border-corten-500/15"
                      style={{ top: (Math.max(b.s, BEGIN) - BEGIN) * PX_PER_MIN, height: (Math.min(b.e, EINDE) - Math.max(b.s, BEGIN)) * PX_PER_MIN, backgroundImage: ARCERING_ZACHT }}>
                      <span className="sticky top-12 m-1.5 inline-flex items-center gap-1 rounded-full bg-white/90 px-2 py-0.5 text-[10px] font-semibold text-corten-600/80 ring-1 ring-corten-500/15"
                        style={{ marginTop: 6 + i * 22 }}>
                        <Ban size={11} strokeWidth={2.2} />{blokTekst(b)}</span>
                    </div>
                  ))
                })()}
                {/* While dragging: the absence of the people on this job, hatched and fading in (TS-08 L17). */}
                {sleep && blokkenVoor(vind(sleep.id), dag).map((b, i) => (
                  <div key={i} className="pointer-events-none absolute inset-x-0 z-[5] animate-[afwezigIn_.25s_ease-out] border-y border-corten-500/30"
                    style={{ top: (Math.max(b.s, BEGIN) - BEGIN) * PX_PER_MIN, height: (Math.min(b.e, EINDE) - Math.max(b.s, BEGIN)) * PX_PER_MIN, backgroundImage: ARCERING }}>
                    <span className="sticky top-12 m-1.5 inline-flex items-center gap-1 rounded-full bg-white/95 px-2 py-0.5 text-[10px] font-semibold text-corten-600 shadow-sm ring-1 ring-corten-500/20">
                      <Ban size={11} strokeWidth={2.2} />{blokTekst(b)}</span>
                  </div>
                ))}
                {schaduw?.dag === iso(dag) && (() => {
                  const k = sleep ? vind(sleep.id) : undefined
                  const bots = k ? botsing(k, dag, schaduw.min, Math.min(schaduw.duur, EINDE - schaduw.min)).length > 0 : false
                  return (
                    <div className={clsx('pointer-events-none absolute inset-x-1 z-[6] rounded-[6px] border-2 border-dashed text-[11px] font-semibold transition-colors',
                      bots ? 'animate-[afwezigSchud_.3s_ease-in-out] border-corten-500 bg-corten-500/10 text-corten-600' : 'border-bronze-500 bg-bronze-500/10 text-bronze-600')}
                      style={{ top: (schaduw.min - BEGIN) * PX_PER_MIN, height: Math.min(schaduw.duur, EINDE - schaduw.min) * PX_PER_MIN }}>
                      <span className="px-1.5">{bots ? 'Niet beschikbaar' : uur(schaduw.min)}</span>
                    </div>
                  )
                })()}
                {blokkenVan(dag).map(({ k, s, e, c, n }) => (
                  <div key={k.id} draggable onDragStart={ev => sleepStart(ev, k)} onDragEnd={() => { zetSleep(null); zetSchaduw(null) }}
                    onClick={() => openKaart(k)}
                    className={clsx('absolute z-[2] cursor-grab overflow-hidden rounded-[6px] border-l-[3px] px-1.5 py-1 text-[11px] leading-tight shadow-sm active:cursor-grabbing',
                      kleurVan(k.ploegId), sleep?.id === k.id && 'opacity-40')}
                    style={{ top: (Math.max(s, BEGIN) - BEGIN) * PX_PER_MIN, height: Math.max(STAP, Math.min(e, EINDE) - Math.max(s, BEGIN)) * PX_PER_MIN - 1,
                      left: `calc(${(c / n) * 100}% + 2px)`, width: `calc(${100 / n}% - 4px)` }}>
                    <div className="font-semibold text-inkt-muted">{uur(s)} tot {uur(e)}</div>
                    {kaartInhoud(k, e - s < 60)}
                    <div onMouseDown={ev => { ev.stopPropagation(); ev.preventDefault(); zetRek({ id: k.id, dag, start: s, duur: e - s, y0: ev.clientY }) }}
                      onClick={ev => ev.stopPropagation()}
                      className="absolute inset-x-0 bottom-0 h-2 cursor-ns-resize" title="Sleep om de duur te wijzigen" />
                  </div>
                ))}
              </div>
            ))}
          </div>
        </div>
      )}

      {/* Te plannen (Tom 7 dec), always visible at the bottom of the screen so you can drag
          straight into the agenda (Tom 10 dec, TS-08 L14); a long list scrolls inside the panel. */}
      <section
        onDragOver={e => { if (sleep && vind(sleep.id)?.geplandStart) { e.preventDefault(); e.dataTransfer.dropEffect = 'move'; zetSchaduw(null); if (!overTp) zetOverTp(true) } }}
        onDragLeave={e => { if (!e.currentTarget.contains(e.relatedTarget as Node)) zetOverTp(false) }}
        onDrop={e => { e.preventDefault(); zetOverTp(false); const k = sleep && vind(sleep.id); if (k?.geplandStart) plan.mutate({ id: k.id, start: null, eind: null, ploegId: k.ploegId ?? null }); zetSleep(null) }}
        className={clsx('sticky bottom-0 z-30 rounded-card border bg-vlak-surface p-4 shadow-[0_-8px_24px_-12px_rgba(20,28,21,.25)] transition-[border-color,box-shadow,background-color] duration-200',
          overTp ? 'border-bronze-500 bg-[#FBF6EC] ring-2 ring-bronze-500/30' : terugMogelijk ? 'border-dashed border-bronze-500/50' : 'border-inkt/10')}>
        <div className="mb-3 flex items-baseline justify-between">
          <h2 className="text-base font-semibold text-inkt">Te plannen <span className="font-normal text-inkt-muted">({tePlannen?.length ?? 0})</span></h2>
        </div>
        {!tePlannen ? <p className="text-sm text-inkt-muted">Laden…</p>
          : tePlannen.length === 0 && !terugMogelijk ? <p className="text-sm text-inkt-muted">Niets te plannen.</p>
          : (
            <div className="grid max-h-[28vh] grid-cols-[repeat(auto-fill,minmax(220px,1fr))] gap-2 overflow-y-auto pr-1">
              {/* Placeholder while a planned job is dragged: drop it anywhere on this panel (Tom 10 dec, TS-08 L21). */}
              {terugMogelijk && (
                <div className={clsx('pointer-events-none flex min-h-[88px] animate-[afwezigIn_.2s_ease-out] flex-col items-center justify-center gap-1 rounded-control border-2 border-dashed text-xs font-semibold transition-colors',
                  overTp ? 'border-bronze-500 bg-bronze-500/10 text-bronze-600' : 'border-bronze-500/40 text-inkt-muted')}>
                  <Undo2 size={16} strokeWidth={2} />
                  {overTp ? 'Loslaten om terug te zetten' : 'Sleep hierheen om terug te zetten'}
                </div>
              )}
              {/* Per dossier together and in order: Plaatsing 1, 2, 3, then automation, repair, maintenance (Tom 11 dec, TS-08 L25). */}
              {[...tePlannen].sort((a, b) =>
                (a.project.dossierNummer ?? 1e9) - (b.project.dossierNummer ?? 1e9)
                || a.project.volgnummer - b.project.volgnummer
                || TYPE_VOLGORDE.indexOf(a.type) - TYPE_VOLGORDE.indexOf(b.type)
                || volgnr(a.titel) - volgnr(b.titel)).map(k => (
                <div key={k.id} draggable onDragStart={e => sleepStart(e, k)} onDragEnd={() => { zetSleep(null); zetSchaduw(null) }}
                  onClick={() => openKaart(k)}
                  className={clsx('cursor-grab rounded-control border border-l-[3px] bg-white px-3 py-2 text-xs shadow-sm hover:border-bronze-500 active:cursor-grabbing',
                    k.ploegId ? kleurVan(k.ploegId) : 'border-inkt/15', sleep?.id === k.id && 'opacity-40')}>
                  {kaartInhoud(k)}
                </div>
              ))}
            </div>
          )}
      </section>

      <Modaal open={!!mensKaart} titel={wachtOp ? 'Wie voert deze bon uit?' : 'Stel ploeg samen'} onSluit={() => { zetMensKaart(null); zetWachtOp(null) }}>
        {mensKaart && (
          <div className="space-y-4 text-sm">
            {wachtOp && (
              <p className="rounded-control bg-bronze-500/10 px-3 py-2 text-inkt-body">
                Deze bon heeft nog geen uitvoerder. Kies wie de werken zal uitvoeren, daarna komt hij in de agenda op
                {' '}{new Intl.DateTimeFormat('nl-BE', { weekday: 'short', day: '2-digit', month: 'short' }).format(wachtOp.dag)} om {uur(Math.max(BEGIN, Math.min(rond(wachtOp.min), EINDE - STAP)))}.
              </p>
            )}
            {(['technieker', 'plaatser'] as const).map(f => {
              const lijst = (mensen ?? []).filter(m => m.functie === f)
              return (
                <div key={f}>
                  <div className="mb-1.5 text-[11px] font-bold uppercase tracking-[0.12em] text-inkt-muted">{f === 'technieker' ? 'Techniekers' : 'Plaatsers'}</div>
                  {lijst.length === 0 ? <p className="text-inkt-muted">Nog niemand met deze functie (Beheer › medewerker › Functie).</p> : (
                    <div className="space-y-1">
                      {lijst.map(m => {
                        const afw = (tijd?.afwezig ?? []).find(a => a.medewerkerId === m.id && mensKaart.geplandStart && a.datum === iso(new Date(mensKaart.geplandStart)))
                        // Someone absent during the job's hours cannot be added; a half day off outside
                        // those hours still can. Already on the job: can still be removed (Tom 10 dec).
                        const s = mensKaart.geplandStart ? new Date(mensKaart.geplandStart) : null
                        const sMin = s ? s.getHours() * 60 + s.getMinutes() : 0
                        const bezet = !!afw && !!s && sMin < (hhmm(afw.totUur) ?? EINDE) && sMin + duurVan(mensKaart) > (hhmm(afw.vanUur) ?? BEGIN)
                        const aan = gekozen.includes(m.id)
                        return (
                          <Selectievak key={m.id} checked={aan} disabled={bezet && !aan}
                            onChange={v => zetGekozen(v ? (bezet ? gekozen : [...gekozen, m.id]) : gekozen.filter(x => x !== m.id))}>
                            {m.naam}{afw && <span className="ml-2 text-xs font-semibold text-corten-600">afwezig ({AFW[afw.type] ?? afw.type}{afw.aangevraagd ? ', aangevraagd' : ''})</span>}
                          </Selectievak>
                        )
                      })}
                    </div>
                  )}
                </div>
              )
            })}
            <div className="flex justify-end gap-2">
              <Knop type="button" variant="ghost" onClick={() => { zetMensKaart(null); zetWachtOp(null) }}>Annuleren</Knop>
              <Knop type="button" variant="primair" disabled={zetMensen.isPending || (!!wachtOp && gekozen.length === 0)}
                onClick={() => zetMensen.mutate({ id: mensKaart.id, ids: gekozen })}>{wachtOp ? 'Opslaan en inplannen' : 'Opslaan'}</Knop>
            </div>
          </div>
        )}
      </Modaal>

      <Modaal open={!!open} titel={open ? `${open.titel}${open.project.dossierNummer ? ` · ${open.project.dossierNummer}` : ''}` : ''} onSluit={() => zetOpen(null)}>
        {open && (
          <div className="space-y-4 text-sm">
            <div className="space-y-0.5">
              <div className="font-semibold text-inkt">{weergaveNaam(open.project.klant ?? undefined)}</div>
              {/* Address on two lines; date, hours and estimate are in the fields below (Tom 10 dec, TS-08 L18). */}
              {adresRegels(open.project.werfadres).map((r, i) => <div key={i} className="text-inkt-muted">{r}</div>)}
            </div>
            {/* No Ploeg field any more: people are added per job (Tom 10 dec, TS-08 L15). */}
            <div>
              <div className="mb-1 flex items-center justify-between">
                <span className="text-[11px] font-bold uppercase tracking-[0.12em] text-inkt-muted">Techniekers en plaatsers</span>
                <Knop type="button" variant="ghost" className="h-7 px-2 text-xs" onClick={() => { const k = open; zetOpen(null); openMensen(k) }}><UserPlus size={13} className="mr-1 inline" />Toevoegen</Knop>
              </div>
              {/* Each person with the person icon, like on the cards (Tom 10 dec, TS-08 L13). */}
              {open.mensen?.length ? (
                <div className="flex flex-wrap gap-x-4 gap-y-1 text-inkt-body">
                  {open.mensen.map(m => (
                    <span key={m.id} className="inline-flex items-center gap-1.5"><User size={14} strokeWidth={2} className="text-bronze-600" aria-hidden="true" />{m.naam}</span>
                  ))}
                </div>
              ) : <div className="text-inkt-muted">Nog niemand toegevoegd</div>}
            </div>
            {afwezigInPloeg(open).length > 0 && (
              <Melding soort="fout">Afwezig: {afwezigInPloeg(open).map(afwTekst).join(', ')}</Melding>
            )}
            {/* Day wider, start and end time narrower (Tom 10 dec, TS-08 L18). */}
            <div className="grid grid-cols-1 gap-3 sm:grid-cols-[minmax(0,1.6fr)_minmax(0,1fr)_minmax(0,1fr)]">
              <Invoer label="Dag" type="date" value={vorm.dag} onChange={e => zetVorm(v => ({ ...v, dag: e.target.value }))} />
              {/* Start- en einduur per kaart (Jef, Tom 8 dec): het einduur bepaalt de grootte van de kaart.
                  Een ander begin houdt het einduur zolang dat na het begin valt. */}
              <Selecteer label="Startuur" value={String(vorm.start)}
                onChange={e => { const start = Number(e.target.value); zetVorm(v => { const eind = v.start + v.duur; return { ...v, start, duur: eind > start ? eind - start : Math.min(v.duur, EINDE - start) } }) }}>
                {kwartieren.map(m => <option key={m} value={m}>{uur(m)}</option>)}
              </Selecteer>
              <Selecteer label="Einduur" value={String(vorm.start + vorm.duur)} onChange={e => zetVorm(v => ({ ...v, duur: Number(e.target.value) - v.start }))}>
                {Array.from({ length: (EINDE - vorm.start) / STAP }, (_, i) => vorm.start + (i + 1) * STAP).map(m => <option key={m} value={m}>{uur(m)}</option>)}
              </Selecteer>
            </div>
            {/* Open dossier next to Opslaan; no Sluiten (the cross closes) and no Terug naar Te plannen:
                drag the card onto Te plannen for that (Tom 10 dec, TS-08 L18). */}
            <div className="flex flex-wrap items-center justify-end gap-2 pt-2">
              <Knop type="button" variant="ghost" onClick={() => navigeer({ to: '/dossiers/$projectId', params: { projectId: open.project.id } })}>Open dossier</Knop>
              <Knop type="button" variant="primair" disabled={!vorm.dag || plan.isPending} onClick={bewaarVorm}>
                {open.geplandStart ? 'Opslaan' : 'Inplannen'}</Knop>
            </div>
          </div>
        )}
      </Modaal>
      {/* Last in the tree so it opens on top of the card window (TS-08 L17). Dropped on a blocked moment anyway: explain who is away and offer to change the people (TS-08 L17). */}
      <Modaal open={!!geblokkeerd} titel="Niet beschikbaar" onSluit={() => zetGeblokkeerd(null)}>
        {geblokkeerd && (
          <div className="space-y-4 text-sm">
            <p className="text-inkt-body">
              {geblokkeerd.k.titel}{geblokkeerd.k.project.dossierNummer ? ` · ${geblokkeerd.k.project.dossierNummer}` : ''} kan niet op{' '}
              {new Intl.DateTimeFormat('nl-BE', { weekday: 'long', day: 'numeric', month: 'long' }).format(geblokkeerd.dag)} op dat uur:
            </p>
            <ul className="space-y-1.5">
              {geblokkeerd.blokken.map((b, i) => (
                <li key={i} className="flex items-center gap-2 rounded-control bg-corten-500/[.07] px-3 py-2 font-medium text-corten-600">
                  <Ban size={14} strokeWidth={2} className="flex-none" />{blokTekst(b)}{b.aangevraagd ? ' (aangevraagd)' : ''}
                </li>
              ))}
            </ul>
            <p className="text-inkt-muted">{geblokkeerd.blokken.some(b => b.soort !== 'feestdag') ? 'Kies een ander moment, of pas aan wie op deze bon staat.' : 'Kies een andere dag.'}</p>
            <div className="flex justify-end gap-2">
              <Knop type="button" variant="ghost" onClick={() => zetGeblokkeerd(null)}>Sluiten</Knop>
              {geblokkeerd.blokken.some(b => b.soort !== 'feestdag') && (
                <Knop type="button" variant="primair" onClick={() => { const k = geblokkeerd.k; zetGeblokkeerd(null); zetOpen(null); openMensen(k) }}>Ploeg aanpassen</Knop>
              )}
            </div>
          </div>
        )}
      </Modaal>

    </div>
  )
}
