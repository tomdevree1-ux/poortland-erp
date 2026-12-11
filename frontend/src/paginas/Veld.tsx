import { Fragment, useEffect, useRef, useState } from 'react'
import { Navigation, User, Users } from 'lucide-react'
import { clsx } from 'clsx'
import { KlantKop, KopChip } from '../ContactHeader'
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { useNavigate, useSearch } from '@tanstack/react-router'
import { api } from '../lib/api'
import { adresRegels, datum, leeg, weergaveNaam } from '../lib/formaat'
import { inschattingTekst, type WerkbonMateriaal, type WerkbonRegelRij, type WerkbonRij } from '../lib/types'
import { Badge, Invoer, Knop, Melding, Modaal, PaginaKop, Paneel, PotloodKnop, Selecteer, Selectievak, Th, Td } from '../ui'
import KlantModus, { type Ondertekening } from '../veld/KlantModus'
import MeldLijnen from '../veld/MeldLijnen'

/* TS-09: het veldscherm van de plaatser. De eigen werkbonnen met het
   invulscherm (werken, materialen, meerwerk), foto's voor en na en de
   klanthandtekening op het scherm (FR-009, FR-012 en FR-013). */

// De vier LSB types; plaatsingen zijn onbeperkt in aantal en het volgnummer
// loopt per dossier op.
const typeTekst: Record<string, string> = {
  automatisatie: 'Automatisatie', onderhoud: 'Onderhoud', herstelling: 'Herstelling'
}
// Planned moment of a job: "di 22 dec · 09:00 tot 16:00" (TS-09 L01).
const uurTekst = (iso: string) => new Date(iso).toLocaleTimeString('nl-BE', { hour: '2-digit', minute: '2-digit' })
export const geplandTekst = (b: { geplandStart?: string | null; geplandEind?: string | null; uitvoeringsdatum?: string }) =>
  b.geplandStart
    ? `${new Intl.DateTimeFormat('nl-BE', { weekday: 'short', day: '2-digit', month: 'short' }).format(new Date(b.geplandStart))} · ${uurTekst(b.geplandStart)}${b.geplandEind ? ` tot ${uurTekst(b.geplandEind)}` : ''}`
    : b.uitvoeringsdatum ? datum(b.uitvoeringsdatum) : 'Nog niet ingepland'
const rubriekTekst: Record<string, string> = { hekwerk: 'Hekwerk', accessoires: 'Accessoires', afsluitingen: 'Afsluitingen', automatisering: 'Automatisering' }
const ficheTekst = (m: WerkbonMateriaal) => [m.model, m.materiaal,
  m.breedteMm || m.hoogteMm ? (m.tweedeBreedteMm || m.tweedeHoogteMm
    ? `V1 ${[m.breedteMm, m.hoogteMm, m.diepteMm].filter(Boolean).join(' × ')} · V2 ${[m.tweedeBreedteMm, m.tweedeHoogteMm, m.tweedeDiepteMm].filter(Boolean).join(' × ')} mm`
    : [m.breedteMm, m.hoogteMm, m.diepteMm].filter(Boolean).join(' × ') + ' mm') : null,
  m.ralCode ? `RAL ${m.ralCode}` : null, m.lakklasse, m.voorbehandeling].filter(Boolean).join(' · ')
// Day of a job relative to today: -1 yesterday, 0 today, 1 tomorrow ... (TS-09 L02).
const dagIso = (d: Date) => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`
const dagVan = (b: { geplandStart?: string | null; uitvoeringsdatum?: string }) =>
  b.geplandStart ? dagIso(new Date(b.geplandStart)) : b.uitvoeringsdatum ?? null
const verschil = (dag: string | null) => {
  if (!dag) return null
  const [j, m, d] = dag.split('-').map(Number)
  const nu = new Date(); nu.setHours(0, 0, 0, 0)
  return Math.round((new Date(j, m - 1, d).getTime() - nu.getTime()) / 86_400_000)
}
const relatief: Record<string, string> = { '-1': 'Gisteren', '0': 'Vandaag', '1': 'Morgen', '2': 'Overmorgen' }

// Group lines per (sub)project while keeping their order.
function perGroep<T extends { groep?: string }>(lijst: T[]) {
  const uit: { groep: string; items: T[] }[] = []
  for (const x of lijst) {
    const g = x.groep ?? ''
    const laatste = uit[uit.length - 1]
    if (laatste && laatste.groep === g) laatste.items.push(x); else uit.push({ groep: g, items: [x] })
  }
  return uit
}

export const werkbonTitel = (b: { type: string; plaatsingNummer?: number }) =>
  b.type === 'plaatsing' ? `Plaatsing ${b.plaatsingNummer ?? ''}`.trim() : (typeTekst[b.type] ?? b.type)

/* Job card in the calendar, the same layout as the card in Planning (Tom 10 dec, TS-09 L13):
   time, type dot with title and dossier, people, customer, street and town. */
const typeStip: Record<string, string> = {
  plaatsing: 'bg-bronze-500', automatisatie: 'bg-[#3f6f8f]', herstelling: 'bg-corten-500', onderhoud: 'bg-olive-500'
}
function BonKaart({ b, onOpen }: { b: WerkbonRij; onOpen: () => void }) {
  return (
    <button type="button" onClick={onOpen}
      className={clsx('focusring block w-full overflow-hidden rounded-[6px] border border-l-[3px] px-1.5 py-1 text-left text-[11px] leading-tight shadow-sm transition hover:border-bronze-500',
        // Done (executed, signed or invoiced): light green (Tom 10 dec, TS-09 L14).
        b.status === 'open' ? 'border-inkt/25 bg-white' : 'border-olive-500/50 bg-[#EEF2DF]')}>
      <div className="flex items-center gap-1.5 font-semibold text-inkt-muted">
        {b.geplandStart ? `${uurTekst(b.geplandStart)}${b.geplandEind ? ` tot ${uurTekst(b.geplandEind)}` : ''}` : 'Hele dag'}
        {b.status !== 'open' && <span className="ml-auto"><Badge status={b.status} /></span>}
      </div>
      {/* Two columns to save height: job and people left, customer and address right (Tom 10 dec, TS-09 L22). */}
      <div className="grid grid-cols-2 gap-x-3">
        <div className="min-w-0">
          <div className="flex items-center gap-1.5 truncate font-semibold text-inkt">
            <span className={clsx('h-2 w-2 flex-none rounded-full', typeStip[b.type])} />{werkbonTitel(b)}
            {b.project?.nummer && <span className="font-normal text-inkt-muted">· {b.project.nummer}</span>}
          </div>
          {(b.mensen?.length ?? 0) > 0 && (
            <div className="flex items-center gap-1 truncate font-semibold text-bronze-600">
              {b.mensen!.length > 1 ? <Users size={12} strokeWidth={2} className="flex-none" aria-hidden="true" /> : <User size={12} strokeWidth={2} className="flex-none" aria-hidden="true" />}
              <span className="truncate">{b.mensen!.map(m => m.naam).join(', ')}</span>
            </div>
          )}
        </div>
        <div className="min-w-0">
          <div className="truncate text-inkt-body">{weergaveNaam(b.project?.klant)}</div>
          {adresRegels(b.project?.werfadres).map((r, i) => <div key={i} className="truncate text-inkt-muted">{r}</div>)}
        </div>
      </div>
    </button>
  )
}

export default function Veld() {
  const qc = useQueryClient()
  const [fout, zetFout] = useState<string>()
  // De planner komt hier binnen met ?bon=<id> vanuit het dossier. Die bon staat
  // niet in zijn eigen lijst, dus halen wij ze er apart bij.
  const zoek = useSearch({ strict: false }) as { bon?: string }
  // The open job lives in the address (?bon=), so Terug and the browser's back button return to the list (Tom 10 dec, TS-09 L05).
  const navigeer = useNavigate()
  const openId = zoek.bon ?? null
  const zetOpenId = (id: string | null) => navigeer({ to: '/veld', search: id ? { bon: id } : {} })
  const { data: bonnen } = useQuery({ queryKey: ['werkbonnen-mijn'], queryFn: () => api.get<WerkbonRij[]>('/werkbonnen/mijn') })
  // Planning and the administrator see a line per technician and fitter (Tom 10 dec, TS-09 L13).
  const { data: mij } = useQuery({ queryKey: ['mij'], queryFn: () => api.get<{ rollen: string[] }>('/medewerkers/mij'), staleTime: 5 * 60_000 })
  const kantoor = !!mij?.rollen?.some(x => x === 'planning' || x === 'beheerder')
  const { data: mensen } = useQuery({
    queryKey: ['agenda-mensen'], enabled: kantoor, staleTime: 5 * 60_000,
    queryFn: () => api.get<{ id: string; naam: string; functie: string }[]>('/agenda/mensen')
  })
  // Always yesterday to the day after tomorrow as four day columns, no filter (Tom 10 dec, TS-09 L12).
  const dagen = [-1, 0, 1, 2].map(v => {
    const d = new Date(); d.setHours(0, 0, 0, 0); d.setDate(d.getDate() + v)
    return {
      v, datum: d,
      bonnen: (bonnen ?? []).filter(b => verschil(dagVan(b)) === v)
        .sort((a, b) => (a.geplandStart ?? '9999').localeCompare(b.geplandStart ?? '9999'))
    }
  })
  const losseId = openId && !(bonnen ?? []).some(b => b.id === openId) ? openId : null
  const { data: losseBon } = useQuery({
    queryKey: ['werkbon', losseId],
    queryFn: () => api.get<WerkbonRij>(`/werkbonnen/${losseId}`),
    enabled: !!losseId
  })
  const bon = (bonnen ?? []).find(b => b.id === openId) ?? losseBon ?? null
  const ververs = () => {
    zetFout(undefined)
    qc.invalidateQueries({ queryKey: ['werkbonnen-mijn'] })
    qc.invalidateQueries({ queryKey: ['werkbon'] })
  }
  const bijFout = (f: unknown) => zetFout((f as Error).message)
  const bewerkbaar = bon != null && (bon.status === 'open' || bon.status === 'uitgevoerd')
  // Job lines from the dossier versus what was reported in the field (TS-09 L01).
  const opdrachtLijnen: WerkbonRegelRij[] = (bon?.regels ?? []).filter(r => r.opdracht)
  const meldingen: WerkbonRegelRij[] = (bon?.regels ?? []).filter(r => !r.opdracht)
  // Optimistic: the tick shows at once, the server follows; on an error it is put back (Tom 10 dec, TS-09 L06).
  const vink = useMutation({
    mutationFn: (v: { id: string; uitgevoerd: boolean; reden?: string | null }) =>
      api.put(`/werkbonregels/${v.id}/uitgevoerd`, { uitgevoerd: v.uitgevoerd, reden: v.reden ?? null }),
    onMutate: async v => {
      const zet = (b: WerkbonRij) => ({ ...b, regels: b.regels.map(r => r.id === v.id
        ? { ...r, uitgevoerd: v.uitgevoerd, nietUitgevoerdReden: v.uitgevoerd ? null : (v.reden?.trim() || null) } : r) })
      await qc.cancelQueries({ queryKey: ['werkbonnen-mijn'] }); await qc.cancelQueries({ queryKey: ['werkbon'] })
      const lijstVoor = qc.getQueryData<WerkbonRij[]>(['werkbonnen-mijn'])
      const losVoor = qc.getQueriesData<WerkbonRij>({ queryKey: ['werkbon'] })
      qc.setQueryData<WerkbonRij[]>(['werkbonnen-mijn'], l => l?.map(b => b.regels.some(r => r.id === v.id) ? zet(b) : b))
      qc.setQueriesData<WerkbonRij>({ queryKey: ['werkbon'] }, b => b && b.regels.some(r => r.id === v.id) ? zet(b) : b)
      return { lijstVoor, losVoor }
    },
    onError: (f, _v, ctx) => {
      if (ctx) { qc.setQueryData(['werkbonnen-mijn'], ctx.lijstVoor); for (const [k, d] of ctx.losVoor) qc.setQueryData(k, d) }
      zetFout((f as Error).message)
    }
  })

  // A line not done this time gets a reason (Tom 10 dec, TS-09 L09).
  const [redenVoor, zetRedenVoor] = useState<string | null>(null)
  const [redenTekst, zetRedenTekst] = useState('')
  function bewaarReden(id: string) {
    vink.mutate({ id, uitgevoerd: false, reden: redenTekst })
    zetRedenVoor(null)
  }
  const fotoRef = useRef<HTMLInputElement>(null)
  const [fotoMoment, zetFotoMoment] = useState<'voor' | 'na'>('voor')
  const uploadFoto = useMutation({
    mutationFn: async (bestand: File) => {
      const form = new FormData()
      form.append('bestand', bestand)
      form.append('moment', fotoMoment)
      // FR-009: gps meesturen wanneer de tablet het toelaat.
      const gps = await new Promise<GeolocationPosition | null>(resolve => {
        if (!navigator.geolocation) return resolve(null)
        navigator.geolocation.getCurrentPosition(p => resolve(p), () => resolve(null), { timeout: 3000 })
      })
      if (gps) {
        form.append('gpsLat', String(gps.coords.latitude.toFixed(6)))
        form.append('gpsLon', String(gps.coords.longitude.toFixed(6)))
      }
      return api.formulier(`/werkbonnen/${bon!.id}/fotos`, form)
    },
    onSuccess: ververs, onError: bijFout
  })
  const afronden = useMutation({
    mutationFn: () => api.post(`/werkbonnen/${bon!.id}/afronden`, {}),
    onSuccess: () => { ververs(); zetFotoVraag(false); zetToonOpen(false) },
    // Open lines: unlock the job block and mark the lines that still need a tick or a reason (Tom 10 dec, TS-09 L19).
    onError: f => { zetFotoVraag(false); bijFout(f); zetSlot(x => ({ ...x, opdracht: false })); zetToonOpen(true) }
  })
  // No photos is allowed but asked once (Tom 10 dec, TS-09 L09).
  const [fotoVraag, zetFotoVraag] = useState(false)
  const [toonOpen, zetToonOpen] = useState(false)
  const rondAf = () => bon!.fotos.length === 0 ? zetFotoVraag(true) : afronden.mutate()
  // Customer mode: the customer signs, the fitter signs and validates; the pdf goes to the customer (TS-09 L09).
  const [klantModus, zetKlantModus] = useState(false)
  const [modusFout, zetModusFout] = useState<string>()
  const [ok, zetOk] = useState<string>()
  const meldVerzonden = (r: { verzonden?: boolean; aan?: string | null }) => zetOk(r.verzonden
    ? `Werkbon gevalideerd en als pdf gemaild naar ${r.aan}.`
    : 'Werkbon gevalideerd. Er is geen e-mailadres van de klant bekend; de bon staat in het dossier.')
  const onderteken = useMutation({
    mutationFn: async (o: Ondertekening) => {
      if (bon!.status === 'uitgevoerd') await api.post(`/werkbonnen/${bon!.id}/tekenen`, o)
      return api.post<{ verzonden?: boolean; aan?: string | null }>(`/werkbonnen/${bon!.id}/valideren`, {})
    },
    onMutate: () => zetModusFout(undefined),
    onSuccess: r => { ververs(); zetKlantModus(false); meldVerzonden(r) },
    onError: f => { ververs(); zetModusFout((f as Error).message) }
  })
  const valideer = useMutation({
    mutationFn: () => api.post<{ verzonden?: boolean; aan?: string | null }>(`/werkbonnen/${bon!.id}/valideren`, {}),
    onSuccess: r => { ververs(); meldVerzonden(r) }, onError: bijFout
  })

  const [urenVorm, zetUrenVorm] = useState({ begin: '', einde: '', opmerkingen: '', opmerkingKlant: '' })
  // Autosave for hours and remarks, no button (Tom 10 dec, TS-09 L08): fill the form from the job when it
  // opens, then save 700 ms after the last change; the last saved values are the baseline.
  const basis = useRef('')
  const [bewaard, zetBewaard] = useState<'' | 'bezig' | 'ok'>('')
  useEffect(() => {
    if (!bon) return
    const v = { begin: bon.urenBegin?.slice(0, 5) ?? '', einde: bon.urenEinde?.slice(0, 5) ?? '', opmerkingen: bon.opmerkingen ?? '', opmerkingKlant: bon.opmerkingKlant ?? '' }
    zetUrenVorm(v); basis.current = JSON.stringify(v); zetBewaard('')
  }, [bon?.id]) // eslint-disable-line react-hooks/exhaustive-deps
  const autosave = useMutation({
    mutationFn: (v: typeof urenVorm) => api.patch(`/werkbonnen/${bon!.id}`, { urenBegin: v.begin || null, urenEinde: v.einde || null, opmerkingen: v.opmerkingen, opmerkingKlant: v.opmerkingKlant }),
    onMutate: () => zetBewaard('bezig'),
    onSuccess: (_r, v) => { basis.current = JSON.stringify(v); zetBewaard('ok') },
    onError: f => { zetBewaard(''); zetFout((f as Error).message) }
  })
  useEffect(() => {
    if (!bon || !(bon.status === 'open' || bon.status === 'uitgevoerd')) return
    if (JSON.stringify(urenVorm) === basis.current) return
    const t = window.setTimeout(() => autosave.mutate(urenVorm), 700)
    return () => window.clearTimeout(t)
  }, [urenVorm]) // eslint-disable-line react-hooks/exhaustive-deps
  // After Opslaan the blocks lock; each block has its own pencil to unlock it again (Tom 10 dec, TS-09 L17).
  type Blok = 'opdracht' | 'uren' | 'meld'
  const [slot, zetSlot] = useState<Record<Blok, boolean>>({ opdracht: false, uren: false, meld: false })
  useEffect(() => { zetSlot({ opdracht: false, uren: false, meld: false }) }, [bon?.id])
  const open = (b: Blok) => bewerkbaar && !slot[b]
  const ontgrendel = (b: Blok) => bewerkbaar && slot[b] && <PotloodKnop label="Ontgrendelen" onClick={() => zetSlot(x => ({ ...x, [b]: false }))} />
  // Opslaan in the bar: leave the field you are in (a report line saves on leaving) and save hours and remarks now.
  function bewaarAlles(vergrendel = true) {
    (document.activeElement as HTMLElement | null)?.blur?.()
    if (bon && JSON.stringify(urenVorm) !== basis.current) autosave.mutate(urenVorm)
    else zetBewaard('ok')
    if (vergrendel) zetSlot({ opdracht: true, uren: true, meld: true })
  }
  function openBon(b: WerkbonRij) {
    zetOpenId(b.id)
    zetFout(undefined)
  }

  return (
    <>
      {!bon && <PaginaKop titel="Werkbonnen" />}
      {fout && <div className="mb-4"><Melding soort="fout">{fout}</Melding></div>}
      {ok && <div className="mb-4"><Melding soort="ok" onSluit={() => zetOk(undefined)}>{ok}</Melding></div>}

      {!bon ? (
        kantoor ? (
          /* A line per technician and fitter, the four days as columns. */
          <div className="overflow-x-auto rounded-card border border-inkt/[.07] bg-vlak-surface">
            <div className="grid min-w-[56rem] grid-cols-[11rem_repeat(4,minmax(0,1fr))]">
              <div className="border-b border-inkt/[.07]" />
              {dagen.map(dag => (
                <div key={dag.v} className={clsx('flex items-baseline justify-between border-b border-l border-inkt/[.07] px-3 py-2.5',
                  dag.v === 0 && 'bg-bronze-600 text-white')}>
                  <span className="font-semibold">{relatief[String(dag.v)]}</span>
                  <span className={clsx('text-sm', dag.v === 0 ? 'text-[#F1E6CF]' : 'text-inkt-muted')}>
                    {new Intl.DateTimeFormat('nl-BE', { weekday: 'short', day: '2-digit', month: 'short' }).format(dag.datum)}</span>
                </div>
              ))}
              {/* Only technicians and fitters; a job without people is not shown here (Tom 10 dec, TS-09 L15). */}
              {(mensen ?? []).map(m => ({ id: m.id, naam: m.naam, functie: m.functie as string | null })).map(m => (
                <Fragment key={m.id}>
                  <div className="border-b border-inkt/[.07] px-3 py-2">
                    <div className="flex items-center gap-1.5 font-semibold text-inkt-body"><User size={13} strokeWidth={2.2} />{m.naam}</div>
                    {m.functie && <div className="pl-5 text-xs text-inkt-muted">{m.functie === 'plaatser' ? 'Plaatser' : m.functie === 'technieker' ? 'Technieker' : m.functie}</div>}
                  </div>
                  {dagen.map(dag => {
                    const lijst = dag.bonnen.filter(b => b.mensen?.some(x => x.id === m.id))
                    return (
                      <div key={dag.v} className={clsx('space-y-1.5 border-b border-l border-inkt/[.07] p-1.5', dag.v === 0 && 'bg-[#F6EEE2]')}>
                        {lijst.map(b => <BonKaart key={b.id} b={b} onOpen={() => openBon(b)} />)}
                      </div>
                    )
                  })}
                </Fragment>
              ))}
            </div>
          </div>
        ) : (
        <div className="grid gap-4 md:grid-cols-2 xl:grid-cols-4">
          {dagen.map(dag => (
            <section key={dag.v} className={clsx('flex flex-col rounded-card border',
              dag.v === 0 ? 'border-bronze-500/50 bg-[#F6EEE2]' : 'border-inkt/[.07] bg-vlak-surface')}>
              <header className={clsx('flex items-baseline justify-between rounded-t-card px-4 py-3',
                dag.v === 0 ? 'bg-bronze-600 text-white' : 'border-b border-inkt/[.07]')}>
                <span className="font-semibold">{relatief[String(dag.v)]}</span>
                <span className={clsx('text-sm', dag.v === 0 ? 'text-[#F1E6CF]' : 'text-inkt-muted')}>
                  {new Intl.DateTimeFormat('nl-BE', { weekday: 'short', day: '2-digit', month: 'short' }).format(dag.datum)}</span>
              </header>
              <div className="space-y-1.5 p-2">
                {dag.bonnen.length === 0 ? <p className="px-1 py-1.5 text-sm text-inkt-faint">Geen werkbonnen</p>
                  : dag.bonnen.map(b => <BonKaart key={b.id} b={b} onOpen={() => openBon(b)} />)}
              </div>
            </section>
          ))}
        </div>
        )
      ) : (
        <div className="space-y-6">
          <div className="flex items-center justify-between">
            {/* No separate back button: Terug at the top returns to the list (TS-09 L05). */}
            <span />
            <div className="flex items-center gap-3">
              <Badge status={bon.status} />
            </div>
          </div>

          {/* Dezelfde contactkop als op het dossier (SSOT). */}
          {bon.project?.id && <KlantKop projectId={bon.project.id} alleenLezen
            links={<KopChip>{bon.project.nummer ? `Dossier ${bon.project.nummer}` : 'Dossier'}</KopChip>} />}
          {/* Project banner like in the dossier: project, address with route, job type, planned moment and people (Tom 10 dec, TS-09 L01). */}
          <div className="flex flex-wrap items-center justify-between gap-x-8 gap-y-3 rounded-card bg-bronze-600 px-5 py-4">
            <div className="min-w-0">
              <div className="flex flex-wrap items-center gap-2">
                <span className="truncate text-lg font-semibold text-[#FBF8F1]">{bon.project?.volgnummer ? `Project ${bon.project.volgnummer}` : 'Project'}</span>
                {bon.project?.naam && bon.project.naam !== `Project ${bon.project.volgnummer}` && <span className="truncate text-sm text-[#F1E6CF]">· {bon.project.naam}</span>}
                <span className="rounded-chip bg-white/20 px-2 py-0.5 text-[11px] font-semibold text-white">{werkbonTitel(bon)}</span>
              </div>
              <div className="mt-0.5 flex items-center gap-2 text-sm text-[#F1E6CF]">
                {bon.project?.werfadres || 'Nog geen werfadres'}
                {bon.project?.werfadres && (
                  <a href={`https://www.google.com/maps/dir/?api=1&destination=${encodeURIComponent(bon.project.werfadres)}`} target="_blank" rel="noreferrer"
                    className="focusring inline-flex items-center gap-1 rounded-control px-1.5 py-0.5 text-xs font-semibold text-white hover:bg-white/15">
                    <Navigation size={12} strokeWidth={2.2} />Route</a>
                )}
              </div>
            </div>
            <div className="flex flex-wrap items-start gap-x-8 gap-y-3 text-sm">
              <div>
                <div className="text-[11px] font-semibold uppercase tracking-[0.12em] text-[#F1E6CF]">Gepland</div>
                <div className="mt-0.5 font-semibold text-white">{geplandTekst(bon)}</div>
              </div>
              <div>
                <div className="text-[11px] font-semibold uppercase tracking-[0.12em] text-[#F1E6CF]">Op deze bon</div>
                <div className="mt-0.5 flex flex-wrap gap-x-3 gap-y-0.5 text-white">
                  {bon.mensen?.length ? bon.mensen.map(m => (
                    <span key={m.id} className="inline-flex items-center gap-1 font-semibold"><User size={13} strokeWidth={2.2} />{m.naam}</span>
                  )) : <span className="text-[#F1E6CF]">Nog niemand</span>}
                </div>
              </div>
              {inschattingTekst(bon.inschatting) && (
                <div>
                  <div className="text-[11px] font-semibold uppercase tracking-[0.12em] text-[#F1E6CF]">Inschatting</div>
                  <div className="mt-0.5 font-semibold text-white">{inschattingTekst(bon.inschatting)}</div>
                </div>
              )}
            </div>
          </div>

          {/* Opdracht and Uren en opmerkingen side by side on a wide screen (Tom 10 dec, TS-09 L07). */}
          <div className="grid items-start gap-6 lg:grid-cols-2">
          {/* The job itself: the same way for placement, repair, maintenance and automation (TS-09 L01). */}
          <Paneel titel={`Opdracht (${opdrachtLijnen.length})`} actie={(opdrachtLijnen.length > 0 || slot.opdracht) && (
            <span className="flex items-center gap-2">
              {opdrachtLijnen.length > 0 && <span className="text-sm text-inkt-muted">{opdrachtLijnen.filter(r => r.uitgevoerd).length} van {opdrachtLijnen.length} uitgevoerd</span>}
              {ontgrendel('opdracht')}
            </span>
          )}>
            {opdrachtLijnen.length === 0 ? <p className="text-sm text-inkt-muted">Geen opdrachtlijnen op deze bon.</p> : (
              <div className="space-y-3">
                {perGroep(opdrachtLijnen).map(g => (
                  <div key={g.groep}>
                    {perGroep(opdrachtLijnen).length > 1 && <div className="mb-1 px-1 text-xs font-bold uppercase tracking-wider text-bronze-600">{g.groep}</div>}
                    <ul className="space-y-1.5">
                      {g.items.map(r => (
                        <li key={r.id} className={clsx('rounded-control border px-3 py-2 text-sm transition-colors',
                          r.uitgevoerd ? 'border-olive-500/30 bg-olive-500/[.07]'
                            : r.nietUitgevoerdReden ? 'border-bronze-500/30 bg-bronze-500/[.06]'
                            : toonOpen ? 'border-corten-500 bg-corten-500/[.06]' : 'border-inkt/[.07] bg-vlak-surface')}>
                          <div className="flex items-center gap-3">
                            <Selectievak checked={!!r.uitgevoerd} disabled={!open('opdracht')} onChange={v => { if (open('opdracht')) vink.mutate({ id: r.id, uitgevoerd: v }) }}>
                              <span className={clsx(r.uitgevoerd && 'text-inkt-muted line-through decoration-inkt/30')}>{r.omschrijving}</span>
                            </Selectievak>
                            <span className="ml-auto flex items-center gap-2">
                              {r.aantal != null && r.aantal !== 1 && <span className="text-inkt-muted">{r.aantal} {leeg(r.eenheid)}</span>}
                              {open('opdracht') && !r.uitgevoerd && redenVoor !== r.id && (
                                <button type="button" onClick={() => { zetRedenVoor(r.id); zetRedenTekst(r.nietUitgevoerdReden ?? '') }}
                                  className="focusring rounded-control px-2 py-0.5 text-xs font-semibold text-bronze-600 hover:bg-bronze-500/10">
                                  {r.nietUitgevoerdReden ? 'Reden wijzigen' : 'Niet uitgevoerd'}</button>
                              )}
                            </span>
                          </div>
                          {redenVoor === r.id ? (
                            <form className="mt-2 flex items-center gap-2" onSubmit={e => { e.preventDefault(); bewaarReden(r.id) }}>
                              <Invoer autoFocus className="flex-1" aria-label="Reden" value={redenTekst} onChange={e => zetRedenTekst(e.target.value)}
                                placeholder="Waarom niet uitgevoerd? Bv. paal niet geleverd" />
                              <Knop type="submit" variant="secundair" className="h-10">Bewaren</Knop>
                              <Knop type="button" variant="ghost" className="h-10" onClick={() => zetRedenVoor(null)}>Annuleren</Knop>
                            </form>
                          ) : !r.uitgevoerd && r.nietUitgevoerdReden && (
                            <p className="mt-1 pl-7 text-xs text-bronze-600">Nog uit te voeren · {r.nietUitgevoerdReden}</p>
                          )}
                        </li>
                      ))}
                    </ul>
                  </div>
                ))}
              </div>
            )}
          </Paneel>

          <Paneel titel="Uren en opmerkingen" actie={(bewaard || slot.uren) && (
            <span className="flex items-center gap-2">
              {bewaard && <span className="text-xs text-inkt-muted">{bewaard === 'bezig' ? 'Bewaren…' : 'Bewaard ✓'}</span>}
              {ontgrendel('uren')}
            </span>
          )}>
            {bewerkbaar && slot.uren && (
              <dl className="grid grid-cols-2 gap-x-4 gap-y-3 text-sm">
                <div><dt className="text-inkt-muted">Uren</dt><dd className="font-semibold text-inkt-body">{urenVorm.begin || urenVorm.einde ? `${urenVorm.begin || '…'} tot ${urenVorm.einde || '…'}` : '—'}</dd></div>
                <div className="col-span-2"><dt className="text-inkt-muted">Opmerkingen</dt><dd className="text-inkt-body">{urenVorm.opmerkingen || '—'}</dd></div>
              </dl>
            )}
            {open('uren') && (
              <form className="grid grid-cols-2 items-end gap-4" onSubmit={e => e.preventDefault()}>
                <Invoer label="Uren begin" optioneel type="time" value={urenVorm.begin} onChange={e => zetUrenVorm({ ...urenVorm, begin: e.target.value })} />
                <Invoer label="Uren einde" optioneel type="time" value={urenVorm.einde} onChange={e => zetUrenVorm({ ...urenVorm, einde: e.target.value })} />
                {/* One remarks field; it also goes on the job sheet and to the customer (Tom 10 dec, TS-09 L18). */}
                <Invoer label="Opmerkingen · komen op de bon" optioneel className="col-span-2" value={urenVorm.opmerkingen}
                  onChange={e => zetUrenVorm({ ...urenVorm, opmerkingen: e.target.value })} />
              </form>
            )}
            {!bewerkbaar && bon.opmerkingen && <p className="mt-3 text-sm text-inkt-body">{bon.opmerkingen}</p>}
          </Paneel>
          </div>

          {/* What goes along: article lines with their product sheet, per (sub)project (TS-09 L01). */}
          {(bon.materiaal?.length ?? 0) > 0 && (
            <Paneel titel="Mee te nemen">
              <div className="space-y-4">
                {perGroep(bon.materiaal!).map(g => (
                  <div key={g.groep}>
                    {perGroep(bon.materiaal!).length > 1 && <div className="mb-1 px-1 text-xs font-bold uppercase tracking-wider text-bronze-600">{g.groep}</div>}
                    {/* A table per rubric with its name as title: Hekwerk, Accessoires, Afsluitingen, Automatisering (Tom 10 dec, TS-09 L20). */}
                    <div className="space-y-4">
                      {['hekwerk', 'accessoires', 'afsluitingen', 'automatisering', ...new Set(g.items.map(m => m.rubriek))]
                        .filter((r, i, l) => l.indexOf(r) === i && g.items.some(m => m.rubriek === r)).map(r => (
                        <div key={r}>
                          <div className="mb-1 px-1 text-sm font-semibold text-inkt">{rubriekTekst[r] ?? r}</div>
                          <table className="w-full table-fixed border-separate border-spacing-0 text-sm">
                            <colgroup><col className="w-40" /><col className="w-24" /><col /></colgroup>
                            <thead><tr><Th>Code</Th><Th rechts>Aantal</Th><Th>Omschrijving</Th></tr></thead>
                            <tbody>
                              {g.items.filter(m => m.rubriek === r).map(m => (
                                <tr key={m.id}>
                                  <Td className="font-mono text-xs text-inkt-muted">{m.artikelCode ?? '—'}</Td>
                                  <Td rechts>{String(m.aantal).replace('.', ',')}</Td>
                                  <Td>
                                    <div>{m.omschrijving}</div>
                                    {ficheTekst(m) && <div className="text-xs text-inkt-muted">{ficheTekst(m)}</div>}
                                    {m.commentaar && <div className="text-xs text-inkt-body">{m.commentaar}</div>}
                                  </Td>
                                </tr>
                              ))}
                            </tbody>
                          </table>
                        </div>
                      ))}
                    </div>
                  </div>
                ))}
              </div>
            </Paneel>
          )}


          {/* One line per report: Materiaal with a quantity, or Meerwerk (Tom 10 dec, TS-09 L10). */}
          <Paneel titel="Terugmelden: meerwerk en materiaal" actie={ontgrendel('meld')}>
            <MeldLijnen key={`${bon.id}-${slot.meld}`} bonId={bon.id} meldingen={meldingen} bewerkbaar={open('meld')} bijFout={bijFout} bijGewijzigd={ververs} />
          </Paneel>

          <Paneel titel="Foto's voor en na" actie={bewerkbaar && (
            <div className="flex items-center gap-2">
              <Selecteer value={fotoMoment} onChange={e => zetFotoMoment(e.target.value as 'voor' | 'na')} className="w-28">
                <option value="voor">Voor</option>
                <option value="na">Na</option>
              </Selecteer>
              <input ref={fotoRef} type="file" accept="image/*" capture="environment" hidden
                onChange={e => { const b = e.target.files?.[0]; if (b) uploadFoto.mutate(b); e.target.value = '' }} />
              <Knop variant="secundair" className="h-8 px-3 text-xs" onClick={() => fotoRef.current?.click()}
                disabled={uploadFoto.isPending}>{uploadFoto.isPending ? 'Bezig…' : 'Foto toevoegen'}</Knop>
            </div>)}>
            {bon.fotos.length === 0 ? (
              <p className="text-sm text-inkt-muted">Nog geen foto's. Leg de situatie voor en na de werken vast.</p>
            ) : (
              <div className="grid grid-cols-4 gap-3">
                {bon.fotos.map(f => (
                  <figure key={f.id} className="overflow-hidden rounded-control border border-inkt/10 bg-vlak-sunken">
                    <a href={f.url} target="_blank" rel="noreferrer">
                      <img src={f.url} alt={f.bestandsnaam} className="aspect-[4/3] w-full object-cover" />
                    </a>
                    <figcaption className="px-2 py-1 text-xs text-inkt-muted">
                      {f.moment === 'voor' ? 'Voor' : 'Na'} · {datum(f.aangemaaktOp)}{f.gpsLat ? ' · gps' : ''}
                    </figcaption>
                  </figure>
                ))}
              </div>
            )}
          </Paneel>

          {bon.handtekeningUrl && (
            <Paneel titel="Klanthandtekening" actie={<span className="text-sm text-inkt-muted">{bon.gevalideerd ? `Gevalideerd ${datum(bon.gevalideerdOp!)}` : 'Nog niet gevalideerd'}</span>}>
              <img src={bon.handtekeningUrl} alt="Handtekening van de klant" className="h-28 rounded-control border border-inkt/10 bg-white" />
              <p className="mt-2 text-sm text-inkt-body">{[bon.klantNaam, bon.getekendOp && datum(bon.getekendOp)].filter(Boolean).join(' · ')}</p>
              {bon.akkoordVoorbehoud && <p className="mt-1 text-sm font-semibold text-corten-600">Onder voorbehoud: {bon.voorbehoudTekst}</p>}
              {bon.klantOpmerking && <p className="mt-1 text-sm text-inkt-body">Opmerking klant: {bon.klantOpmerking}</p>}
            </Paneel>
          )}
          {/* Fixed bar at the bottom (Tom 10 dec, TS-09 L16): save state, progress, Opslaan and the next step. */}
          <div className="sticky bottom-0 z-20 -mx-1 flex flex-wrap items-center gap-x-6 gap-y-2 rounded-card border border-inkt/10 bg-vlak-raised/95 px-5 py-3 shadow-[0_-6px_20px_rgba(20,28,21,.08)] backdrop-blur">
            <span className="text-sm text-inkt-muted">
              {autosave.isPending || vink.isPending ? 'Bewaren…' : !bewerkbaar ? 'Getekend, wijzigt niet meer' : Object.values(slot).every(Boolean) ? 'Opgeslagen ✓' : 'Wijzigingen bewaren automatisch'}
            </span>
            <span className="text-sm text-inkt-body">
              {opdrachtLijnen.filter(r => r.uitgevoerd).length} van {opdrachtLijnen.length} uitgevoerd · {bon.fotos.length} {bon.fotos.length === 1 ? 'foto' : "foto's"}
            </span>
            <div className="ml-auto flex items-center gap-2">
              <Knop variant="neutraal" onClick={() => api.download(`/werkbonnen/${bon.id}/pdf`).catch(bijFout)}>PDF</Knop>
              {bewerkbaar && <Knop variant="secundair" onClick={() => bewaarAlles()} disabled={autosave.isPending}>Opslaan</Knop>}
              {bon.status === 'open' && (
                <Knop variant="primair" onClick={() => { bewaarAlles(false); rondAf() }} disabled={afronden.isPending}>Werken afronden</Knop>
              )}
              {bon.status === 'uitgevoerd' && (
                <Knop variant="primair" onClick={() => { bewaarAlles(false); zetModusFout(undefined); zetKlantModus(true) }}>Klant laten tekenen</Knop>
              )}
              {bon.status === 'klantGetekend' && !bon.gevalideerd && (
                <Knop variant="primair" onClick={() => valideer.mutate()} disabled={valideer.isPending}>{valideer.isPending ? 'Bezig…' : 'Valideren en versturen'}</Knop>
              )}
            </div>
          </div>
        </div>
      )}

      <Modaal open={fotoVraag} titel="Geen foto's" onSluit={() => zetFotoVraag(false)}>
        <p className="text-sm text-inkt-body">Je hebt geen foto's toegevoegd. Ben je zeker dat je verder wil zonder foto's?</p>
        <div className="mt-5 flex justify-end gap-2">
          <Knop variant="ghost" onClick={() => { zetFotoVraag(false); fotoRef.current?.click() }}>Foto toevoegen</Knop>
          <Knop variant="primair" onClick={() => afronden.mutate()} disabled={afronden.isPending}>{afronden.isPending ? 'Bezig…' : 'Toch afronden'}</Knop>
        </div>
      </Modaal>
      {klantModus && bon && (
        <KlantModus bon={bon} titel={werkbonTitel(bon)} gepland={geplandTekst(bon)} bezig={onderteken.isPending} fout={modusFout}
          bijSluit={() => zetKlantModus(false)} bijValideer={o => onderteken.mutate(o)} />
      )}
    </>
  )
}
