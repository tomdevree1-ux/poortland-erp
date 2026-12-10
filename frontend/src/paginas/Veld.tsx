import { Fragment, useRef, useState } from 'react'
import { Navigation, User } from 'lucide-react'
import { clsx } from 'clsx'
import { KlantKop, KopChip } from '../ContactHeader'
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { useSearch } from '@tanstack/react-router'
import { api } from '../lib/api'
import ArtikelKiezer, { eenheidKort, type ArtikelKeuze } from '../ArtikelKiezer'
import { datum, leeg, weergaveNaam } from '../lib/formaat'
import { inschattingTekst, type WerkbonMateriaal, type WerkbonRegelRij, type WerkbonRij } from '../lib/types'
import { Badge, Invoer, Knop, LegeStaat, Melding, Modaal, PaginaKop, Paneel, Schakelaar, Selecteer, Selectievak, Th, Td, rijKlik } from '../ui'

/* TS-09: het veldscherm van de plaatser. De eigen werkbonnen met het
   invulscherm (werken, materialen, meerwerk), foto's voor en na en de
   klanthandtekening op het scherm (FR-009, FR-012 en FR-013). */

const soortTekst: Record<string, string> = {
  uitgevoerd_werk: 'Uitgevoerd werk', materiaal: 'Materiaal', meerwerk: 'Meerwerk'
}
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
  m.breedteMm || m.hoogteMm ? [m.breedteMm, m.hoogteMm, m.diepteMm].filter(Boolean).join(' × ') + ' mm' : null,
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
type Filter = 'rond' | 'nietGepland' | 'alles'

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

/* Handtekeningvlak: tekenen met vinger, stylus of muis op een canvas. */
function HandtekeningVlak({ bijKlaar, bijAnnuleer, bezig }:
  { bijKlaar: (dataUrl: string) => void; bijAnnuleer: () => void; bezig: boolean }) {
  const canvasRef = useRef<HTMLCanvasElement>(null)
  const [getekend, zetGetekend] = useState(false)
  const tekenen = useRef(false)

  function positie(e: React.PointerEvent<HTMLCanvasElement>) {
    const rect = e.currentTarget.getBoundingClientRect()
    return { x: e.clientX - rect.left, y: e.clientY - rect.top }
  }
  function start(e: React.PointerEvent<HTMLCanvasElement>) {
    tekenen.current = true
    e.currentTarget.setPointerCapture(e.pointerId)
    const ctx = e.currentTarget.getContext('2d')!
    const { x, y } = positie(e)
    ctx.beginPath(); ctx.moveTo(x, y)
  }
  function beweeg(e: React.PointerEvent<HTMLCanvasElement>) {
    if (!tekenen.current) return
    const ctx = e.currentTarget.getContext('2d')!
    ctx.lineWidth = 2.2; ctx.lineCap = 'round'; ctx.strokeStyle = '#141C15'
    const { x, y } = positie(e)
    ctx.lineTo(x, y); ctx.stroke()
    zetGetekend(true)
  }
  function stop() { tekenen.current = false }
  function wis() {
    const canvas = canvasRef.current!
    canvas.getContext('2d')!.clearRect(0, 0, canvas.width, canvas.height)
    zetGetekend(false)
  }
  return (
    <div className="space-y-3">
      <p className="text-sm text-inkt-muted">Laat de klant hieronder tekenen voor akkoord met de uitgevoerde werken.</p>
      <canvas ref={canvasRef} width={520} height={200}
        onPointerDown={start} onPointerMove={beweeg} onPointerUp={stop} onPointerLeave={stop}
        className="w-full touch-none rounded-control border border-inkt/20 bg-white" />
      <div className="flex items-center justify-between gap-2">
        <Knop type="button" variant="ghost" onClick={wis}>Wissen</Knop>
        <div className="flex gap-2">
          <Knop type="button" variant="ghost" onClick={bijAnnuleer}>Annuleren</Knop>
          <Knop type="button" variant="primair" disabled={!getekend || bezig}
            onClick={() => bijKlaar(canvasRef.current!.toDataURL('image/png'))}>
            {bezig ? 'Bezig…' : 'Bevestig handtekening'}
          </Knop>
        </div>
      </div>
    </div>
  )
}

export default function Veld() {
  const qc = useQueryClient()
  const [fout, zetFout] = useState<string>()
  // De planner komt hier binnen met ?bon=<id> vanuit het dossier. Die bon staat
  // niet in zijn eigen lijst, dus halen wij ze er apart bij.
  const zoek = useSearch({ strict: false }) as { bon?: string }
  const [openId, zetOpenId] = useState<string | null>(zoek.bon ?? null)
  const { data: bonnen } = useQuery({ queryKey: ['werkbonnen-mijn'], queryFn: () => api.get<WerkbonRij[]>('/werkbonnen/mijn') })
  // Field staff start on yesterday to the day after tomorrow; planning and the administrator on everything (TS-09 L02).
  const { data: mij } = useQuery({ queryKey: ['mij'], queryFn: () => api.get<{ rollen: string[] }>('/medewerkers/mij'), staleTime: 5 * 60_000 })
  const kantoor = !!mij?.rollen?.some(x => x === 'planning' || x === 'beheerder')
  const [filterKeuze, zetFilter] = useState<Filter | null>(null)
  const filter: Filter = filterKeuze ?? (kantoor ? 'alles' : 'rond')
  const zichtbaar = (bonnen ?? []).filter(b => {
    const v = verschil(dagVan(b))
    return filter === 'alles' ? true : filter === 'nietGepland' ? v === null : v !== null && v >= -1 && v <= 2
  }).sort((a, b) => (a.geplandStart ?? '9999').localeCompare(b.geplandStart ?? '9999'))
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
  const vink = useMutation({
    mutationFn: (v: { id: string; uitgevoerd: boolean }) => api.put(`/werkbonregels/${v.id}/uitgevoerd`, { uitgevoerd: v.uitgevoerd }),
    onSuccess: () => ververs(), onError: f => zetFout((f as Error).message)
  })

  const wijzig = useMutation({
    mutationFn: (deel: Record<string, unknown>) => api.patch(`/werkbonnen/${bon!.id}`, deel),
    onSuccess: ververs, onError: bijFout
  })
  const [regelVorm, zetRegelVorm] = useState({ soort: 'uitgevoerd_werk', omschrijving: '', aantal: '', eenheid: '', afwijking: false })
  // Een regel verwijst bij voorkeur naar de catalogus. Vrije tekst blijft
  // mogelijk voor wat er niet in staat.
  const [artikel, zetArtikel] = useState<ArtikelKeuze | null>(null)
  const maakRegel = useMutation({
    mutationFn: () => api.post(`/werkbonnen/${bon!.id}/regels`, {
      soort: regelVorm.soort, omschrijving: regelVorm.omschrijving || artikel?.naam || '',
      aantal: regelVorm.aantal !== '' ? Number(regelVorm.aantal) : null,
      eenheid: regelVorm.eenheid || null,
      afwijkingVanStuklijst: regelVorm.afwijking,
      artikelId: artikel?.id ?? null
    }),
    onSuccess: () => {
      ververs()
      zetRegelVorm({ soort: 'uitgevoerd_werk', omschrijving: '', aantal: '', eenheid: '', afwijking: false })
      zetArtikel(null)
    },
    onError: bijFout
  })
  const verwijderRegel = useMutation({
    mutationFn: (id: string) => api.del(`/werkbonregels/${id}`),
    onSuccess: ververs, onError: bijFout
  })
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
    onSuccess: ververs, onError: bijFout
  })
  const [tekenOpen, zetTekenOpen] = useState(false)
  const tekenen = useMutation({
    mutationFn: (dataUrl: string) => api.post(`/werkbonnen/${bon!.id}/tekenen`, { handtekeningPng: dataUrl }),
    onSuccess: () => { ververs(); zetTekenOpen(false) },
    onError: bijFout
  })

  const [urenVorm, zetUrenVorm] = useState({ begin: '', einde: '', opmerkingen: '' })
  function openBon(b: WerkbonRij) {
    zetOpenId(b.id)
    zetUrenVorm({ begin: b.urenBegin ?? '', einde: b.urenEinde ?? '', opmerkingen: b.opmerkingen ?? '' })
    zetFout(undefined)
  }

  return (
    <>
      <PaginaKop eyebrow="Veld · werkbonnen" titel="Veld" />
      {fout && <div className="mb-4"><Melding soort="fout">{fout}</Melding></div>}

      {!bon ? (
        <>
        <div className="mb-4">
          <Schakelaar<Filter> label="Welke bonnen" waarde={filter} onKies={zetFilter}
            opties={[{ waarde: 'rond', label: 'Gisteren tot overmorgen' }, { waarde: 'nietGepland', label: 'Niet ingepland' }, { waarde: 'alles', label: 'Alles' }]} />
        </div>
        {zichtbaar.length === 0 ? (
          <LegeStaat titel="Geen bonnen" tekst={filter === 'rond' ? 'Er staan geen bonnen gepland van gisteren tot overmorgen.' : 'Er zijn hier geen open bonnen.'} />
        ) : (
          <table className="w-full border-separate border-spacing-0">
            <thead><tr>
              <Th>Dossier</Th><Th>Klant</Th><Th>Type</Th><Th>Werfadres</Th><Th>Gepland</Th><Th>Mensen</Th><Th rechts>Status</Th>
            </tr></thead>
            <tbody>
              {zichtbaar.map(b => {
                const v = verschil(dagVan(b))
                const vandaag = v === 0
                return (
                <tr key={b.id} className={clsx(rijKlik, vandaag && '[&>td]:bg-[#F6EEE2] [&>td:first-child]:border-l-[3px] [&>td:first-child]:border-l-bronze-500')} onClick={() => openBon(b)}>
                  <Td className="font-semibold">{b.project?.nummer ?? '—'}</Td>
                  <Td className="font-semibold">{weergaveNaam(b.project?.klant)}</Td>
                  <Td>{werkbonTitel(b)}</Td>
                  <Td className="max-w-72 truncate text-inkt-muted">{b.project?.werfadres}</Td>
                  <Td className="whitespace-nowrap">
                    {v !== null && relatief[String(v)] && (
                      <span className={clsx('mr-2 rounded-chip px-1.5 py-0.5 text-[11px] font-semibold', vandaag ? 'bg-bronze-500 text-stone2-50' : 'bg-inkt/[.06] text-inkt-muted')}>{relatief[String(v)]}</span>
                    )}
                    {b.geplandStart || b.uitvoeringsdatum ? geplandTekst(b) : <span className="text-inkt-faint">Nog niet ingepland</span>}
                  </Td>
                  <Td className="max-w-56 truncate text-inkt-body">{b.mensen?.length ? b.mensen.map(m => m.naam).join(', ') : <span className="text-inkt-faint">—</span>}</Td>
                  <Td className="text-right"><Badge status={b.status} /></Td>
                </tr>
                )
              })}
            </tbody>
          </table>
        )}
        </>
      ) : (
        <div className="space-y-6">
          <div className="flex items-center justify-between">
            <Knop variant="ghost" onClick={() => zetOpenId(null)}>← Alle werkbonnen</Knop>
            <div className="flex items-center gap-3">
              <Badge status={bon.status} />
              <Knop variant="neutraal" onClick={() => api.download(`/werkbonnen/${bon.id}/pdf`).catch(bijFout)}>PDF</Knop>
              {bon.status === 'open' && (
                <Knop variant="secundair" onClick={() => afronden.mutate()} disabled={afronden.isPending}>Werken afronden</Knop>
              )}
              {bon.status === 'uitgevoerd' && (
                <Knop variant="primair" onClick={() => zetTekenOpen(true)}>Klant laat tekenen ↗</Knop>
              )}
            </div>
          </div>

          {/* Dezelfde contactkop als op het dossier (SSOT). */}
          {bon.project?.id && <KlantKop projectId={bon.project.id}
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
                <div className="mt-0.5 font-semibold capitalize text-white">{geplandTekst(bon)}</div>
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

          {/* The job itself: the same way for placement, repair, maintenance and automation (TS-09 L01). */}
          <Paneel titel={`Opdracht (${opdrachtLijnen.length})`} actie={opdrachtLijnen.length > 0 && (
            <span className="text-sm text-inkt-muted">{opdrachtLijnen.filter(r => r.uitgevoerd).length} van {opdrachtLijnen.length} uitgevoerd</span>
          )}>
            {opdrachtLijnen.length === 0 ? <p className="text-sm text-inkt-muted">Geen opdrachtlijnen op deze bon.</p> : (
              <div className="space-y-3">
                {perGroep(opdrachtLijnen).map(g => (
                  <div key={g.groep}>
                    {perGroep(opdrachtLijnen).length > 1 && <div className="mb-1 px-1 text-xs font-bold uppercase tracking-wider text-bronze-600">{g.groep}</div>}
                    <ul className="space-y-1.5">
                      {g.items.map(r => (
                        <li key={r.id} className={clsx('flex items-center gap-3 rounded-control border px-3 py-2 text-sm transition-colors',
                          r.uitgevoerd ? 'border-olive-500/30 bg-olive-500/[.07]' : 'border-inkt/[.07] bg-vlak-surface')}>
                          <Selectievak checked={!!r.uitgevoerd} onChange={v => { if (bewerkbaar) vink.mutate({ id: r.id, uitgevoerd: v }) }}>
                            <span className={clsx(r.uitgevoerd && 'text-inkt-muted line-through decoration-inkt/30')}>{r.omschrijving}</span>
                          </Selectievak>
                          {r.aantal != null && r.aantal !== 1 && <span className="ml-auto text-inkt-muted">{r.aantal} {leeg(r.eenheid)}</span>}
                        </li>
                      ))}
                    </ul>
                  </div>
                ))}
              </div>
            )}
          </Paneel>

          {/* What goes along: article lines with their product sheet, per (sub)project (TS-09 L01). */}
          {(bon.materiaal?.length ?? 0) > 0 && (
            <Paneel titel="Mee te nemen">
              <div className="space-y-4">
                {perGroep(bon.materiaal!).map(g => (
                  <div key={g.groep}>
                    {perGroep(bon.materiaal!).length > 1 && <div className="mb-1 px-1 text-xs font-bold uppercase tracking-wider text-bronze-600">{g.groep}</div>}
                    <table className="w-full border-separate border-spacing-0 text-sm">
                      <thead><tr><Th>Rubriek</Th><Th>Code</Th><Th rechts>Aantal</Th><Th>Omschrijving</Th></tr></thead>
                      <tbody>
                        {g.items.map(m => (
                          <tr key={m.id}>
                            <Td className="whitespace-nowrap text-inkt-muted">{rubriekTekst[m.rubriek] ?? m.rubriek}</Td>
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
            </Paneel>
          )}

          <Paneel titel="Uren en opmerkingen">
            {bewerkbaar && (
              <form className="grid grid-cols-3 items-end gap-4"
                onSubmit={e => { e.preventDefault(); wijzig.mutate({ urenBegin: urenVorm.begin || null, urenEinde: urenVorm.einde || null, opmerkingen: urenVorm.opmerkingen }) }}>
                <Invoer label="Uren begin" optioneel type="time" value={urenVorm.begin} onChange={e => zetUrenVorm({ ...urenVorm, begin: e.target.value })} />
                <Invoer label="Uren einde" optioneel type="time" value={urenVorm.einde} onChange={e => zetUrenVorm({ ...urenVorm, einde: e.target.value })} />
                <Knop variant="secundair" disabled={wijzig.isPending}>{wijzig.isPending ? 'Bezig…' : 'Uren bewaren'}</Knop>
                <Invoer label="Opmerkingen" optioneel className="col-span-3" value={urenVorm.opmerkingen}
                  onChange={e => zetUrenVorm({ ...urenVorm, opmerkingen: e.target.value })} />
              </form>
            )}
            {!bewerkbaar && bon.opmerkingen && <p className="mt-3 text-sm text-inkt-body">{bon.opmerkingen}</p>}
          </Paneel>

          <Paneel titel="Terugmelden: meerwerk en materiaal">
            {meldingen.length === 0 ? (
              <p className="text-sm text-inkt-muted">Nog niets gemeld. Meerwerk, extra materiaal of afwijkingen van de stuklijst noteer je hieronder.</p>
            ) : (
              <ul className="space-y-1.5 text-sm">
                {meldingen.map((r, i) => (
                  <Fragment key={r.id}>
                  {/* Kop per (sub)project als de bon lijnen van meer dan een groep heeft (Tom 7 dec). */}
                  {new Set(meldingen.map(x => x.groep)).size > 1 && r.groep !== meldingen[i - 1]?.groep && (
                    <li className={clsx('px-1 text-xs font-bold uppercase tracking-wider text-bronze-600', i > 0 && 'pt-3')}>{r.groep}</li>
                  )}
                  <li className="flex items-center justify-between gap-3 rounded-control border border-inkt/[.07] bg-vlak-surface px-3 py-1.5">
                    <span>
                      <span className="mr-2 rounded-chip bg-bronze-500/15 px-1.5 py-0.5 text-xs font-semibold text-bronze-600">{soortTekst[r.soort]}</span>
                      {r.artikelCode && <span className="mr-1.5 font-mono text-xs text-inkt-muted">{r.artikelCode}</span>}
                      {r.omschrijving}
                      {r.aantal != null && <span className="text-inkt-muted"> · {r.aantal} {leeg(r.eenheid)}</span>}
                      {r.afwijkingVanStuklijst && <span className="ml-2 text-xs font-semibold text-corten-600">afwijking van stuklijst</span>}
                    </span>
                    {bewerkbaar && (
                      <button type="button" className="focusring text-corten-600" aria-label="Verwijderen"
                        onClick={() => verwijderRegel.mutate(r.id)}>×</button>
                    )}
                  </li>
                  </Fragment>
                ))}
              </ul>
            )}
            {bewerkbaar && (
              <form className="mt-4 space-y-3 border-t border-inkt/[.06] pt-4"
                onSubmit={e => { e.preventDefault(); maakRegel.mutate() }}>
                <div className="grid grid-cols-4 gap-3">
                  <Selecteer label="Soort" value={regelVorm.soort} onChange={e => zetRegelVorm({ ...regelVorm, soort: e.target.value })}>
                    <option value="uitgevoerd_werk">Uitgevoerd werk</option>
                    <option value="materiaal">Materiaal</option>
                    <option value="meerwerk">Meerwerk</option>
                  </Selecteer>
                  <div className="col-span-3">
                    <ArtikelKiezer waarde={artikel} label="Artikel uit de catalogus"
                      onKies={a => {
                        zetArtikel(a)
                        if (a) zetRegelVorm(v => ({
                          ...v,
                          omschrijving: v.omschrijving || a.naam,
                          eenheid: v.eenheid || eenheidKort[a.eenheid]
                        }))
                      }} />
                  </div>
                </div>
                <Invoer label="Omschrijving" value={regelVorm.omschrijving}
                  placeholder={artikel ? artikel.naam : 'Wat is er gedaan of geleverd'}
                  onChange={e => zetRegelVorm({ ...regelVorm, omschrijving: e.target.value })} />
                <div className="flex items-end gap-3">
                  <Invoer label="Aantal" optioneel type="number" step="0.01" className="w-28" value={regelVorm.aantal}
                    onChange={e => zetRegelVorm({ ...regelVorm, aantal: e.target.value })} />
                  <Invoer label="Eenheid" optioneel placeholder="stuk, m, u…" className="w-32" value={regelVorm.eenheid}
                    onChange={e => zetRegelVorm({ ...regelVorm, eenheid: e.target.value })} />
                  {regelVorm.soort === 'materiaal' && (
                    <Selectievak checked={regelVorm.afwijking} onChange={v => zetRegelVorm({ ...regelVorm, afwijking: v })}>
                      Afwijking van de stuklijst
                    </Selectievak>
                  )}
                  <Knop variant="secundair" className="ml-auto" disabled={maakRegel.isPending || (!regelVorm.omschrijving.trim() && !artikel)}>
                    Toevoegen
                  </Knop>
                </div>
              </form>
            )}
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
            <Paneel titel="Klanthandtekening">
              <img src={bon.handtekeningUrl} alt="Handtekening van de klant" className="h-28 rounded-control border border-inkt/10 bg-white" />
            </Paneel>
          )}
        </div>
      )}

      <Modaal open={tekenOpen} titel="Akkoord van de klant" onSluit={() => zetTekenOpen(false)}>
        <HandtekeningVlak bezig={tekenen.isPending}
          bijKlaar={dataUrl => tekenen.mutate(dataUrl)}
          bijAnnuleer={() => zetTekenOpen(false)} />
      </Modaal>
    </>
  )
}
