import { useEffect, useMemo, useState } from 'react'
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { clsx } from 'clsx'
import { api } from '../lib/api'
import { Invoer, Knop, Melding, Modaal, PaginaKop, Paneel, PotloodKnop, Selecteer, TekstVak, VuilbakKnop } from '../ui'

/* Tijdsregistratie (TS-18, Tom 9 dec). Eén menu-item met tabbladen: Mijn tijd (de klokknop), Mijn overzicht,
   Mijn afwezigheid, en voor planning en beheerder Team, voor de beheerder Goedkeuren en Instellingen.
   Alles wordt op de server berekend, exact op de minuut. */

type DagRegel = {
  datum: string; roosterMin: number; roosterBegin?: string | null; roosterEinde?: string | null
  brutoMin: number; pauzeMin: number; gewerktMin: number; verschilMin: number; status: string
  afwezig?: string | null; afwezigDeel?: string | null; afwezigAangevraagd: boolean; feestdag?: string | null
  gecorrigeerd: boolean; in?: string | null; uit?: string | null; open: boolean; recuperatieMin: number
}
type Mijn = {
  vandaag: string; dag: DagRegel; momenten: { id: string; soort: string; tijd: string; bron: string }[]
  ingeklokt: boolean; inPauze: boolean; pauzeSinds?: string | null; sinds?: string | null; laatsteUit?: string | null; saldoWeek: number; saldoTotaal: number; onvolledig: string[]
}

export const duur = (m: number) => `${m < 0 ? '−' : ''}${Math.floor(Math.abs(m) / 60)}:${String(Math.abs(m) % 60).padStart(2, '0')}`
const metTeken = (m: number) => (m > 0 ? '+' : '') + duur(m)
const kleur = (m: number) => m > 0 ? 'text-olive-600' : m < 0 ? 'text-corten-600' : 'text-inkt-muted'
const iso = (d: Date) => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`
const datumLang = (s: string) => new Intl.DateTimeFormat('nl-BE', { weekday: 'long', day: 'numeric', month: 'long' }).format(new Date(s + 'T12:00'))
const datumKort = (s: string) => new Intl.DateTimeFormat('nl-BE', { weekday: 'short', day: 'numeric' }).format(new Date(s + 'T12:00'))
const AFWEZIG: Record<string, string> = { vakantie: 'Vakantie', recuperatie: 'Recuperatie', ziekte: 'Ziek', onbetaald: 'Onbetaald verlof' }
const DEEL: Record<string, string> = { dag: '', vm: ' (vm)', nm: ' (nm)' }
const STATUS: Record<string, { tekst: string; stijl: string }> = {
  volledig: { tekst: 'Volledig', stijl: 'bg-olive-500/15 text-olive-600' },
  gecorrigeerd: { tekst: 'Gecorrigeerd', stijl: 'bg-bronze-500/15 text-bronze-600' },
  bezig: { tekst: 'Bezig', stijl: 'bg-[#3f6f8f]/15 text-[#3f6f8f]' },
  onvolledig: { tekst: 'Onvolledig', stijl: 'bg-corten-500/15 text-corten-600' },
  afwezig: { tekst: 'Afwezig', stijl: 'bg-inkt/[.07] text-inkt-muted' },
  feestdag: { tekst: 'Feestdag', stijl: 'bg-inkt/[.07] text-inkt-muted' },
  geen_rooster: { tekst: 'Geen rooster', stijl: 'text-inkt-faint' },
  nog_niet: { tekst: 'Nog niet begonnen', stijl: 'text-inkt-faint' },
  niet_ingeklokt: { tekst: 'Niet ingeklokt', stijl: 'bg-corten-500/10 text-corten-600' }
}
const statusLabel = (d: DagRegel) => {
  if (d.afwezig && d.status !== 'onvolledig' && !['volledig', 'gecorrigeerd', 'bezig'].includes(d.status))
    return { tekst: `${AFWEZIG[d.afwezig] ?? d.afwezig}${DEEL[d.afwezigDeel ?? 'dag'] ?? ''}${d.afwezigAangevraagd ? ' aangevraagd' : ''}`, stijl: STATUS.afwezig.stijl }
  if (d.status === 'feestdag' && d.feestdag) return { tekst: d.feestdag, stijl: STATUS.feestdag.stijl }
  return STATUS[d.status] ?? { tekst: d.status, stijl: '' }
}

type Tab = 'mijn' | 'overzicht' | 'afwezigheid' | 'team' | 'goedkeuren' | 'instellingen'

export default function Tijdsregistratie() {
  const { data: mij } = useQuery({ queryKey: ['mij'], queryFn: () => api.get<{ medewerker: { id: string }; rollen: string[] }>('/medewerkers/mij'), staleTime: 5 * 60_000 })
  const rollen = mij?.rollen ?? []
  const beheerder = rollen.includes('beheerder'), team = beheerder || rollen.includes('planning')
  const [tab, zetTab] = useState<Tab>('mijn')
  const { data: teKeuren } = useQuery({ queryKey: ['tijd-goedkeuren'], queryFn: () => api.get<unknown[]>('/tijd/goedkeuren'), enabled: beheerder })
  const tabs: { k: Tab; t: string; n?: number }[] = [
    { k: 'mijn', t: 'Mijn tijd' }, { k: 'overzicht', t: 'Mijn overzicht' }, { k: 'afwezigheid', t: 'Mijn afwezigheid' },
    ...(team ? [{ k: 'team' as Tab, t: 'Team' }] : []),
    ...(beheerder ? [{ k: 'goedkeuren' as Tab, t: 'Goedkeuren', n: teKeuren?.length }, { k: 'instellingen' as Tab, t: 'Instellingen' }] : [])
  ]
  return (
    <>
      <PaginaKop eyebrow="Personeel" titel="Tijdsregistratie" />
      <div className="mb-5 flex flex-wrap gap-1 border-b border-inkt/10">
        {tabs.map(x => (
          <button key={x.k} type="button" onClick={() => zetTab(x.k)}
            className={clsx('focusring -mb-px flex items-center gap-2 border-b-2 px-3 py-2 text-sm font-semibold',
              tab === x.k ? 'border-bronze-500 text-inkt' : 'border-transparent text-inkt-muted hover:text-inkt')}>
            {x.t}{x.n ? <span className="rounded-full bg-bronze-500 px-1.5 text-xs text-stone2-50">{x.n}</span> : null}
          </button>
        ))}
      </div>
      {tab === 'mijn' && <MijnTijd />}
      {tab === 'overzicht' && <Overzicht magCorrigeren />}
      {tab === 'afwezigheid' && <Afwezigheid />}
      {tab === 'team' && team && <Team beheerder={beheerder} />}
      {tab === 'goedkeuren' && beheerder && <Goedkeuren eigenId={mij?.medewerker?.id} />}
      {tab === 'instellingen' && beheerder && <Instellingen />}
    </>
  )
}

// ---------- Mijn tijd ----------

function MijnTijd() {
  const qc = useQueryClient()
  const { data, refetch } = useQuery({ queryKey: ['tijd-mijn'], queryFn: () => api.get<Mijn>('/tijd/mijn'), refetchInterval: 30_000 })
  const [melding, zetMelding] = useState<string>()
  const [fout, zetFout] = useState<string>()
  const [corrigeer, zetCorrigeer] = useState<string | null>(null)
  const [nu, zetNu] = useState(new Date())
  useEffect(() => { const t = setInterval(() => zetNu(new Date()), 15_000); return () => clearInterval(t) }, [])
  const klok = useMutation({
    mutationFn: (pauze: boolean) => api.post<{ soort: string; tijd: string; gewerkt?: number | null; dubbel?: boolean; pauze?: boolean }>('/tijd/klok', { pauze }),
    onSuccess: r => {
      if (!r.dubbel) zetMelding(r.pauze ? `Pauze gestart om ${r.tijd}` : r.soort === 'in' ? `Ingeklokt om ${r.tijd}` : `Uitgeklokt om ${r.tijd}${r.gewerkt != null ? ` · vandaag ${duur(r.gewerkt)} gewerkt` : ''}`)
      if (navigator.vibrate) navigator.vibrate(30)
      zetFout(undefined); refetch(); qc.invalidateQueries({ queryKey: ['tijd-overzicht'] })
    },
    onError: () => zetFout('Je klokmoment is niet bevestigd. Probeer opnieuw zodra je verbinding hebt.')
  })
  if (!data) return <p className="text-sm text-inkt-muted">Laden…</p>
  const d = data.dag
  const status = data.ingeklokt ? `Aan het werk sinds ${data.sinds}` : data.inPauze ? `Pauze sinds ${data.pauzeSinds}` : data.laatsteUit ? `Uitgeklokt om ${data.laatsteUit}` : 'Niet ingeklokt'
  return (
    <div className="mx-auto max-w-3xl space-y-5">
      {data.onvolledig.map(o => (
        <div key={o} className="flex flex-wrap items-center justify-between gap-3 rounded-card border border-corten-500/40 bg-corten-500/10 px-4 py-3 text-sm font-semibold text-corten-600">
          Op {datumLang(o)} ontbreekt je uitklokmoment.
          <Knop variant="secundair" className="h-8 px-3 text-xs" onClick={() => zetCorrigeer(o)}>Corrigeren</Knop>
        </div>
      ))}
      {(d.afwezig || d.feestdag) && (
        <Melding soort="info">Vandaag: {d.feestdag ?? `${AFWEZIG[d.afwezig!] ?? d.afwezig}${DEEL[d.afwezigDeel ?? 'dag']}${d.afwezigAangevraagd ? ' (aangevraagd)' : ''}`}</Melding>
      )}
      {melding && <Melding soort="ok" onSluit={() => zetMelding(undefined)}>{melding}</Melding>}
      {fout && <Melding soort="fout" onSluit={() => zetFout(undefined)}>{fout}</Melding>}
      <Paneel>
        <div className="flex flex-col items-center gap-3 py-4 text-center">
          <div className="text-sm capitalize text-inkt-muted">{datumLang(data.vandaag)}</div>
          <div className="font-display text-5xl text-inkt">{nu.toLocaleTimeString('nl-BE', { hour: '2-digit', minute: '2-digit' })}</div>
          <div className={clsx('text-sm font-semibold', data.ingeklokt ? 'text-olive-600' : data.inPauze ? 'text-bronze-600' : 'text-inkt-muted')}>{status}</div>
          <button type="button" disabled={klok.isPending} onClick={() => klok.mutate(false)}
            className={clsx('focusring mt-2 h-14 w-full max-w-sm rounded-card text-lg font-semibold text-stone2-50 shadow-sm transition disabled:opacity-60',
              data.ingeklokt ? 'bg-corten-500 hover:bg-corten-600' : 'bg-bronze-500 hover:bg-bronze-600')}>
            {data.ingeklokt ? 'Uitklokken' : data.inPauze ? 'Pauze stoppen' : 'Inklokken'}
          </button>
          {/* Pauze (Jef 9 dec): enkel als je een onbetaalde pauze neemt; doorbetaalde pauze hoef je niet te klokken. */}
          {data.ingeklokt && (
            <button type="button" disabled={klok.isPending} onClick={() => klok.mutate(true)}
              className="focusring h-11 w-full max-w-sm rounded-card border border-bronze-500/50 text-base font-semibold text-bronze-600 hover:bg-bronze-500/10 disabled:opacity-60">
              Pauze
            </button>
          )}
        </div>
      </Paneel>
      <div className="grid grid-cols-2 gap-3 md:grid-cols-4">
        {[
          ['Vandaag gewerkt', duur(d.gewerktMin), ''],
          ['Roostertijd vandaag', d.roosterBegin ? `${duur(d.roosterMin)} · ${d.roosterBegin} tot ${d.roosterEinde}` : duur(d.roosterMin), ''],
          ['Saldo deze week', metTeken(data.saldoWeek), kleur(data.saldoWeek)],
          ['Saldo totaal', metTeken(data.saldoTotaal), kleur(data.saldoTotaal)]
        ].map(([t, w, k]) => (
          <div key={t} className="rounded-card border border-inkt/[.07] bg-vlak-surface px-4 py-3">
            <div className="text-[11px] font-bold uppercase tracking-[0.12em] text-inkt-muted">{t}</div>
            <div className={clsx('mt-1 text-xl font-semibold text-inkt', k)}>{w}</div>
          </div>
        ))}
      </div>
      <Paneel titel="Vandaag" actie={<Knop variant="ghost" className="h-8 px-3 text-xs" onClick={() => zetCorrigeer(data.vandaag)}>Correctie</Knop>}>
        {data.momenten.length === 0 ? <p className="text-sm text-inkt-muted">Nog geen klokmomenten vandaag.</p> : (
          <ul className="space-y-1 text-sm">
            {data.momenten.map(m => (
              <li key={m.id} className="flex items-center gap-3">
                <span className="w-12 font-mono text-inkt">{m.tijd}</span>
                <span className="text-inkt-body">{m.bron === 'pauze' ? 'Pauze' : m.soort === 'in' ? 'Ingeklokt' : 'Uitgeklokt'}</span>
                {m.bron === 'correctie' && <span className="rounded-chip bg-bronze-500/15 px-1.5 text-xs font-semibold text-bronze-600">Gecorrigeerd</span>}
              </li>
            ))}
          </ul>
        )}
        {d.pauzeMin > 0 && <p className="mt-2 text-xs text-inkt-muted">Pauze vandaag: {duur(d.pauzeMin)} (niet meegeteld als werktijd).</p>}
      </Paneel>
      {corrigeer && <CorrectieVenster datum={corrigeer} onSluit={() => zetCorrigeer(null)} />}
    </div>
  )
}

// ---------- Correctie en dagdetail ----------

type DagDetail = {
  dag: DagRegel; momenten: { id: string; soort: string; tijd: string; bron: string; door?: string | null }[]
  geschiedenis: { wat: string; reden: string; op: string; door?: string | null; oud?: string | null; nieuw?: string | null }[]
}
const WAT: Record<string, string> = { in_toevoegen: 'Inklokken toevoegen', uit_toevoegen: 'Uitklokken toevoegen', pauze_toevoegen: 'Pauze toevoegen', wijzigen: 'Tijdstip wijzigen', vervallen: 'Moment laten vervallen' }

function CorrectieVenster({ datum, medewerkerId, onSluit }: { datum: string; medewerkerId?: string; onSluit: () => void }) {
  const qc = useQueryClient()
  const sleutel = ['tijd-dag', datum, medewerkerId ?? 'ik']
  const { data } = useQuery({ queryKey: sleutel, queryFn: () => api.get<DagDetail>(`/tijd/dag?datum=${datum}${medewerkerId ? `&medewerkerId=${medewerkerId}` : ''}`) })
  const [vorm, zetVorm] = useState({ dag: datum, wat: '', momentId: '', tijd: '', totTijd: '', reden: '' })
  useEffect(() => {
    if (!data || vorm.wat) return
    const laatste = data.momenten[data.momenten.length - 1]
    zetVorm(v => ({ ...v, wat: laatste?.soort === 'in' ? 'uit_toevoegen' : 'in_toevoegen' }))
  }, [data]) // eslint-disable-line react-hooks/exhaustive-deps
  const bewaar = useMutation({
    mutationFn: () => api.post('/tijd/correctie', { medewerkerId: medewerkerId ?? null, datum: vorm.dag, wat: vorm.wat,
      momentId: vorm.momentId || null, tijd: vorm.wat === 'vervallen' ? null : vorm.tijd, totTijd: vorm.wat === 'pauze_toevoegen' ? vorm.totTijd : null, reden: vorm.reden }),
    onSuccess: () => { qc.invalidateQueries({ queryKey: ['tijd-mijn'] }); qc.invalidateQueries({ queryKey: ['tijd-overzicht'] }); qc.invalidateQueries({ queryKey: ['tijd-dag'] }); qc.invalidateQueries({ queryKey: ['tijd-team'] }); onSluit() }
  })
  const metMoment = vorm.wat === 'wijzigen' || vorm.wat === 'vervallen'
  return (
    <Modaal open titel={`Correctie · ${datumLang(datum)}`} onSluit={onSluit}>
      <form className="space-y-4" onSubmit={e => { e.preventDefault(); bewaar.mutate() }}>
        {data && data.momenten.length > 0 && (
          <p className="text-sm text-inkt-muted">Nu: {data.momenten.map(m => `${m.soort === 'in' ? 'in' : 'uit'} ${m.tijd}`).join(' · ')}</p>
        )}
        <Selecteer label="Wat wil je corrigeren" data-veld="corr-wat" value={vorm.wat} onChange={e => zetVorm({ ...vorm, wat: e.target.value, momentId: '' })}>
          {Object.entries(WAT).map(([k, t]) => <option key={k} value={k}>{t}</option>)}
        </Selecteer>
        {metMoment && (
          <Selecteer label="Moment" data-veld="corr-moment" value={vorm.momentId} onChange={e => zetVorm({ ...vorm, momentId: e.target.value })}>
            <option value="">Kies</option>
            {(data?.momenten ?? []).map(m => <option key={m.id} value={m.id}>{m.soort === 'in' ? 'In' : 'Uit'} {m.tijd}</option>)}
          </Selecteer>
        )}
        {vorm.wat === 'pauze_toevoegen' ? (
          <div className="grid grid-cols-2 gap-3">
            <Invoer label="Pauze van" type="time" data-veld="corr-tijd" value={vorm.tijd} onChange={e => zetVorm({ ...vorm, tijd: e.target.value })} />
            <Invoer label="Pauze tot" type="time" data-veld="corr-tot" value={vorm.totTijd} onChange={e => zetVorm({ ...vorm, totTijd: e.target.value })} />
          </div>
        ) : vorm.wat !== 'vervallen' && (
          <Invoer label="Tijdstip" type="time" data-veld="corr-tijd" value={vorm.tijd} onChange={e => zetVorm({ ...vorm, tijd: e.target.value })} />
        )}
        <TekstVak label="Reden" data-veld="corr-reden" rows={2} value={vorm.reden} placeholder="Bv. gsm was leeg bij vertrek" onChange={e => zetVorm({ ...vorm, reden: e.target.value })} />
        <p className="text-xs text-inkt-muted">De correctie geldt meteen. Het oorspronkelijke moment blijft bewaard en de beheerder ziet de reden.</p>
        <div className="flex justify-end gap-2">
          <Knop type="button" variant="ghost" onClick={onSluit}>Annuleren</Knop>
          <Knop type="submit" variant="primair" disabled={bewaar.isPending}>Opslaan</Knop>
        </div>
      </form>
    </Modaal>
  )
}

function DagVenster({ datum, medewerkerId, naam, magCorrigeren, onSluit }: { datum: string; medewerkerId?: string; naam?: string; magCorrigeren: boolean; onSluit: () => void }) {
  const { data } = useQuery({ queryKey: ['tijd-dag', datum, medewerkerId ?? 'ik'], queryFn: () => api.get<DagDetail>(`/tijd/dag?datum=${datum}${medewerkerId ? `&medewerkerId=${medewerkerId}` : ''}`) })
  const [corr, zetCorr] = useState(false)
  if (corr) return <CorrectieVenster datum={datum} medewerkerId={medewerkerId} onSluit={() => zetCorr(false)} />
  return (
    <Modaal open titel={`${naam ? naam + ' · ' : ''}${datumLang(datum)}`} onSluit={onSluit}>
      {!data ? <p className="text-sm text-inkt-muted">Laden…</p> : (
        <div className="space-y-4 text-sm">
          <div className="grid grid-cols-4 gap-2">
            {[['Rooster', duur(data.dag.roosterMin)], ['Gewerkt', duur(data.dag.gewerktMin)], ['Pauze', duur(data.dag.pauzeMin)], ['Verschil', metTeken(data.dag.verschilMin)]].map(([t, w]) => (
              <div key={t}><div className="text-[11px] font-bold uppercase tracking-[0.12em] text-inkt-muted">{t}</div><div className="font-semibold text-inkt">{w}</div></div>
            ))}
          </div>
          <div>
            <div className="mb-1 font-semibold text-inkt">Klokmomenten</div>
            {data.momenten.length === 0 ? <p className="text-inkt-muted">Geen.</p> : data.momenten.map(m => (
              <div key={m.id} className="flex gap-3"><span className="w-12 font-mono">{m.tijd}</span>{m.bron === 'pauze' ? 'Pauze' : m.soort === 'in' ? 'In' : 'Uit'}
                {m.bron === 'correctie' && <span className="text-xs font-semibold text-bronze-600">Gecorrigeerd{m.door ? ` door ${m.door}` : ''}</span>}</div>
            ))}
          </div>
          {data.geschiedenis.length > 0 && (
            <div>
              <div className="mb-1 font-semibold text-inkt">Geschiedenis</div>
              <ul className="space-y-1">
                {data.geschiedenis.map((c, i) => (
                  <li key={i} className="text-inkt-body">{WAT[c.wat]}: {c.oud ?? '—'} → {c.nieuw ?? 'vervallen'} · <span className="italic">{c.reden}</span>
                    <span className="text-xs text-inkt-muted"> · {c.door} · {new Date(c.op).toLocaleString('nl-BE', { day: '2-digit', month: 'short', hour: '2-digit', minute: '2-digit' })}</span></li>
                ))}
              </ul>
            </div>
          )}
          <div className="flex justify-end gap-2">
            <Knop type="button" variant="ghost" onClick={onSluit}>Sluiten</Knop>
            {magCorrigeren && <Knop type="button" variant="primair" onClick={() => zetCorr(true)}>Corrigeren</Knop>}
          </div>
        </div>
      )}
    </Modaal>
  )
}

// ---------- Overzicht (week of maand) ----------

function periodeVan(soort: 'week' | 'maand', anker: Date) {
  const d = new Date(anker); d.setHours(12)
  if (soort === 'week') { const van = new Date(d); van.setDate(d.getDate() - ((d.getDay() + 6) % 7)); const tot = new Date(van); tot.setDate(van.getDate() + 6); return { van, tot } }
  return { van: new Date(d.getFullYear(), d.getMonth(), 1, 12), tot: new Date(d.getFullYear(), d.getMonth() + 1, 0, 12) }
}
function Navigatie({ soort, zetSoort, anker, zetAnker, titel }: { soort: 'week' | 'maand'; zetSoort: (s: 'week' | 'maand') => void; anker: Date; zetAnker: (d: Date) => void; titel: string }) {
  const schuif = (n: number) => { const d = new Date(anker); if (soort === 'week') d.setDate(d.getDate() + 7 * n); else d.setMonth(d.getMonth() + n); zetAnker(d) }
  return (
    <div className="mb-3 flex flex-wrap items-center gap-2">
      <div className="inline-flex overflow-hidden rounded-control border border-inkt/15">
        {(['week', 'maand'] as const).map(s => (
          <button key={s} type="button" onClick={() => zetSoort(s)} className={clsx('px-3 py-1 text-sm font-semibold', soort === s ? 'bg-bronze-500 text-stone2-50' : 'text-inkt-muted')}>{s === 'week' ? 'Week' : 'Maand'}</button>
        ))}
      </div>
      <Knop variant="ghost" className="h-8 px-2" onClick={() => schuif(-1)}>‹</Knop>
      <Knop variant="secundair" className="h-8 px-3 text-xs" onClick={() => zetAnker(new Date())}>Vandaag</Knop>
      <Knop variant="ghost" className="h-8 px-2" onClick={() => schuif(1)}>›</Knop>
      <span className="text-sm font-semibold text-inkt">{titel}</span>
    </div>
  )
}

function Overzicht({ medewerkerId, naam, magCorrigeren }: { medewerkerId?: string; naam?: string; magCorrigeren: boolean }) {
  const [soort, zetSoort] = useState<'week' | 'maand'>('week')
  const [anker, zetAnker] = useState(new Date())
  const { van, tot } = periodeVan(soort, anker)
  const { data } = useQuery({
    queryKey: ['tijd-overzicht', iso(van), iso(tot), medewerkerId ?? 'ik'],
    queryFn: () => api.get<{ dagen: DagRegel[]; gewerkt: number; verschil: number; saldoTotaal: number }>(`/tijd/overzicht?van=${iso(van)}&tot=${iso(tot)}${medewerkerId ? `&medewerkerId=${medewerkerId}` : ''}`)
  })
  const [open, zetOpen] = useState<string | null>(null)
  const titel = soort === 'week' ? `${van.toLocaleDateString('nl-BE', { day: 'numeric', month: 'short' })} tot ${tot.toLocaleDateString('nl-BE', { day: 'numeric', month: 'short', year: 'numeric' })}` : van.toLocaleDateString('nl-BE', { month: 'long', year: 'numeric' })
  return (
    <Paneel titel={naam}>
      <Navigatie soort={soort} zetSoort={zetSoort} anker={anker} zetAnker={zetAnker} titel={titel} />
      <div className="overflow-x-auto">
        <table className="w-full text-sm">
          <thead><tr className="border-b border-inkt/15 text-left text-[11px] uppercase tracking-[0.12em] text-inkt-muted">
            {['Dag', 'Rooster', 'In', 'Uit', 'Pauze', 'Gewerkt', 'Verschil', 'Status'].map(h => <th key={h} className="py-2 pr-3 font-semibold">{h}</th>)}
          </tr></thead>
          <tbody>
            {(data?.dagen ?? []).map(d => {
              const s = statusLabel(d)
              return (
                <tr key={d.datum} onClick={() => zetOpen(d.datum)} className="cursor-pointer border-b border-inkt/[.07] hover:bg-bronze-500/[.05]">
                  <td className="py-2 pr-3 capitalize">{datumKort(d.datum)}</td>
                  <td className="py-2 pr-3 font-mono">{d.roosterMin ? duur(d.roosterMin) : '—'}</td>
                  <td className="py-2 pr-3 font-mono">{d.in ?? '—'}</td>
                  <td className="py-2 pr-3 font-mono">{d.uit ?? (d.status === 'onvolledig' ? <span className="text-corten-600">ontbreekt</span> : '—')}</td>
                  <td className="py-2 pr-3 font-mono">{d.pauzeMin ? duur(d.pauzeMin) : ''}</td>
                  <td className="py-2 pr-3 font-mono">{d.gewerktMin ? duur(d.gewerktMin) : '—'}</td>
                  <td className={clsx('py-2 pr-3 font-mono', kleur(d.verschilMin))}>{d.verschilMin ? metTeken(d.verschilMin) : '0:00'}</td>
                  <td className="py-2 pr-3"><span className={clsx('rounded-chip px-2 py-0.5 text-xs font-semibold', s.stijl)}>{s.tekst}</span></td>
                </tr>
              )
            })}
          </tbody>
        </table>
      </div>
      {data && (
        <div className="mt-3 flex flex-wrap justify-end gap-6 text-sm">
          <span>Gewerkt <b className="font-mono">{duur(data.gewerkt)}</b></span>
          <span>Verschil <b className={clsx('font-mono', kleur(data.verschil))}>{metTeken(data.verschil)}</b></span>
          <span>Saldo totaal <b className={clsx('font-mono', kleur(data.saldoTotaal))}>{metTeken(data.saldoTotaal)}</b></span>
        </div>
      )}
      {open && <DagVenster datum={open} medewerkerId={medewerkerId} naam={naam} magCorrigeren={magCorrigeren} onSluit={() => zetOpen(null)} />}
    </Paneel>
  )
}

// ---------- Afwezigheid ----------

type AfwRij = { id: string; type: string; van: string; tot: string; deel: string; notitie?: string; status: string; redenAfwijzing?: string; dagen?: number | null }
const AFW_STATUS: Record<string, string> = { aangevraagd: 'Aangevraagd', goedgekeurd: 'Goedgekeurd', afgewezen: 'Afgewezen', geannuleerd: 'Geannuleerd', gemeld: 'Gemeld' }

function Afwezigheid() {
  const qc = useQueryClient()
  const { data } = useQuery({ queryKey: ['tijd-afwezigheid'], queryFn: () => api.get<{ vakantie: { jaar: number; totaal: number; opgenomen: number; aangevraagd: number; rest: number }; saldoTotaal: number; lijst: AfwRij[] }>('/tijd/afwezigheid') })
  const [open, zetOpen] = useState(false)
  const leeg = { type: 'vakantie', van: iso(new Date()), tot: iso(new Date()), deel: 'dag', notitie: '' }
  const [vorm, zetVorm] = useState(leeg)
  const ververs = () => { qc.invalidateQueries({ queryKey: ['tijd-afwezigheid'] }); qc.invalidateQueries({ queryKey: ['tijd-mijn'] }); qc.invalidateQueries({ queryKey: ['tijd-goedkeuren'] }) }
  const maak = useMutation({ mutationFn: () => api.post('/tijd/afwezigheid', { ...vorm, notitie: vorm.notitie || null }), onSuccess: () => { zetOpen(false); ververs() } })
  const annuleer = useMutation({ mutationFn: (id: string) => api.post(`/tijd/afwezigheid/${id}/annuleren`, {}), onSuccess: ververs })
  const eenDag = vorm.van === vorm.tot
  return (
    <div className="space-y-5">
      {data && (
        <div className="grid grid-cols-2 gap-3 md:grid-cols-4">
          <div className="rounded-card border border-inkt/[.07] bg-vlak-surface px-4 py-3">
            <div className="text-[11px] font-bold uppercase tracking-[0.12em] text-inkt-muted">Vakantie {data.vakantie.jaar}</div>
            <div className="mt-1 text-xl font-semibold text-inkt">{data.vakantie.rest} dagen over</div>
            <div className="text-xs text-inkt-muted">van {data.vakantie.totaal}{data.vakantie.aangevraagd ? ` · ${data.vakantie.aangevraagd} aangevraagd` : ''}</div>
          </div>
          <div className="rounded-card border border-inkt/[.07] bg-vlak-surface px-4 py-3">
            <div className="text-[11px] font-bold uppercase tracking-[0.12em] text-inkt-muted">Saldo (recuperatie)</div>
            <div className={clsx('mt-1 text-xl font-semibold', kleur(data.saldoTotaal))}>{metTeken(data.saldoTotaal)}</div>
          </div>
        </div>
      )}
      <Paneel titel="Mijn afwezigheden" actie={<Knop variant="primair" className="h-8 px-3 text-xs" onClick={() => { zetVorm(leeg); zetOpen(true) }}>+ Afwezigheid</Knop>}>
        {!data?.lijst.length ? <p className="text-sm text-inkt-muted">Nog geen afwezigheden.</p> : (
          <table className="w-full text-sm">
            <thead><tr className="border-b border-inkt/15 text-left text-[11px] uppercase tracking-[0.12em] text-inkt-muted">
              {['Type', 'Van', 'Tot', 'Duur', 'Status', 'Reden', ''].map(h => <th key={h} className="py-2 pr-3 font-semibold">{h}</th>)}
            </tr></thead>
            <tbody>{data.lijst.map(a => (
              <tr key={a.id} className="border-b border-inkt/[.07]">
                <td className="py-2 pr-3">{AFWEZIG[a.type]}{DEEL[a.deel]}</td>
                <td className="py-2 pr-3">{new Date(a.van + 'T12:00').toLocaleDateString('nl-BE')}</td>
                <td className="py-2 pr-3">{new Date(a.tot + 'T12:00').toLocaleDateString('nl-BE')}</td>
                <td className="py-2 pr-3">{a.dagen != null ? `${a.dagen} d` : ''}</td>
                <td className="py-2 pr-3">{AFW_STATUS[a.status]}</td>
                <td className={clsx('py-2 pr-3', a.redenAfwijzing && 'text-corten-600')}>{a.redenAfwijzing ?? '—'}</td>
                <td className="py-2 text-right">{(a.status === 'aangevraagd' || a.status === 'gemeld') &&
                  <Knop variant="ghost" className="h-7 px-2 text-xs" onClick={() => { if (confirm('Deze afwezigheid annuleren?')) annuleer.mutate(a.id) }}>Annuleren</Knop>}</td>
              </tr>
            ))}</tbody>
          </table>
        )}
      </Paneel>
      <Modaal open={open} titel="Afwezigheid" onSluit={() => zetOpen(false)}>
        <form className="space-y-4" onSubmit={e => { e.preventDefault(); maak.mutate() }}>
          <Selecteer label="Type" data-veld="afw-type" value={vorm.type} onChange={e => zetVorm({ ...vorm, type: e.target.value })}>
            <option value="vakantie">Vakantie</option><option value="recuperatie">Recuperatie (van je saldo)</option>
            <option value="ziekte">Ziekte (melding)</option><option value="onbetaald">Onbetaald verlof</option>
          </Selecteer>
          <div className="grid grid-cols-2 gap-3">
            <Invoer label="Van" type="date" data-veld="afw-van" value={vorm.van} onChange={e => zetVorm({ ...vorm, van: e.target.value, tot: vorm.tot < e.target.value ? e.target.value : vorm.tot })} />
            <Invoer label="Tot" type="date" data-veld="afw-tot" value={vorm.tot} onChange={e => zetVorm({ ...vorm, tot: e.target.value })} />
          </div>
          {eenDag && (
            <Selecteer label="Deel van de dag" data-veld="afw-deel" value={vorm.deel} onChange={e => zetVorm({ ...vorm, deel: e.target.value })}>
              <option value="dag">Hele dag</option><option value="vm">Voormiddag</option><option value="nm">Namiddag</option>
            </Selecteer>
          )}
          <TekstVak label="Notitie" optioneel data-veld="afw-notitie" rows={2} value={vorm.notitie} onChange={e => zetVorm({ ...vorm, notitie: e.target.value })}
            placeholder={vorm.type === 'ziekte' ? 'Geen diagnose nodig' : ''} />
          {vorm.type === 'vakantie' && data && <p className="text-xs text-inkt-muted">Je hebt nog {data.vakantie.rest} vakantiedagen. Dagen zonder rooster en feestdagen tellen niet.</p>}
          {vorm.type === 'ziekte' && <p className="text-xs text-inkt-muted">Ziekte is een melding en geldt meteen.</p>}
          <div className="flex justify-end gap-2">
            <Knop type="button" variant="ghost" onClick={() => zetOpen(false)}>Annuleren</Knop>
            <Knop type="submit" variant="primair" disabled={maak.isPending}>{vorm.type === 'ziekte' ? 'Melden' : 'Aanvragen'}</Knop>
          </div>
        </form>
      </Modaal>
    </div>
  )
}

// ---------- Team ----------

type NuRij = { id: string; naam: string; kolom: string; sinds?: string; uit?: string; afwezig?: string; afwezigDeel?: string; roosterBegin?: string }
type TeamRij = { id: string; naam: string; dagen: { datum: string; gewerktMin: number; status: string; afwezig?: string; afwezigAangevraagd: boolean; feestdag?: string; roosterMin: number }[]; gewerkt: number; saldoTotaal: number }

function Team({ beheerder }: { beheerder: boolean }) {
  const { data: nu } = useQuery({ queryKey: ['tijd-team', 'nu'], queryFn: () => api.get<NuRij[]>('/tijd/team/nu'), refetchInterval: 30_000 })
  const [soort, zetSoort] = useState<'week' | 'maand'>('week')
  const [anker, zetAnker] = useState(new Date())
  const { van, tot } = periodeVan(soort, anker)
  const { data } = useQuery({ queryKey: ['tijd-team', iso(van), iso(tot)], queryFn: () => api.get<TeamRij[]>(`/tijd/team/overzicht?van=${iso(van)}&tot=${iso(tot)}`) })
  const [open, zetOpen] = useState<{ id: string; naam: string; datum: string } | null>(null)
  const [zoek, zetZoek] = useState('')
  const [sorteer, zetSorteer] = useState<'naam' | 'saldo'>('naam')
  const kolommen: [string, string][] = [['werk', 'Aan het werk'], ['pauze', 'Pauze'], ['niet_ingeklokt', 'Nog niet ingeklokt'], ['afwezig', 'Afwezig'], ['uitgeklokt', 'Uitgeklokt'], ['vrij', 'Vrij of later']]
  const rijen = useMemo(() => (data ?? []).filter(r => r.naam.toLowerCase().includes(zoek.toLowerCase()))
    .sort((a, b) => sorteer === 'saldo' ? b.saldoTotaal - a.saldoTotaal : a.naam.localeCompare(b.naam)), [data, zoek, sorteer])
  const dagen = data?.[0]?.dagen.map(d => d.datum) ?? []
  return (
    <div className="space-y-5">
      <Paneel titel="Aanwezig nu">
        <div className="grid gap-3 md:grid-cols-3 xl:grid-cols-6">
          {kolommen.map(([k, t]) => {
            const lijst = (nu ?? []).filter(r => k === 'vrij' ? r.kolom === 'vrij' || r.kolom === 'later' : r.kolom === k)
            return (
              <div key={k} className="rounded-card bg-[#F3EEE4] p-3">
                <div className="mb-2 text-xs font-bold uppercase tracking-[0.12em] text-inkt-muted">{t} · {lijst.length}</div>
                <ul className="space-y-1 text-sm">
                  {lijst.map(r => (
                    <li key={r.id}><span className="font-semibold text-inkt">{r.naam}</span>
                      <span className="block text-xs text-inkt-muted">{r.kolom === 'werk' ? `sinds ${r.sinds}` : r.kolom === 'pauze' ? `sinds ${r.uit}` : r.kolom === 'afwezig' ? `${AFWEZIG[r.afwezig ?? ''] ?? ''}${DEEL[r.afwezigDeel ?? 'dag'] ?? ''}`
                        : r.kolom === 'uitgeklokt' ? `om ${r.uit}` : r.roosterBegin ? `rooster vanaf ${r.roosterBegin}` : ''}</span></li>
                  ))}
                </ul>
              </div>
            )
          })}
        </div>
      </Paneel>
      <Paneel titel="Teamoverzicht">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <Navigatie soort={soort} zetSoort={zetSoort} anker={anker} zetAnker={zetAnker}
            titel={soort === 'week' ? `week van ${van.toLocaleDateString('nl-BE', { day: 'numeric', month: 'short' })}` : van.toLocaleDateString('nl-BE', { month: 'long', year: 'numeric' })} />
          <div className="mb-3 w-56"><Invoer placeholder="Zoek op naam" value={zoek} onChange={e => zetZoek(e.target.value)} /></div>
        </div>
        <div className="overflow-x-auto">
          <table className="w-full text-sm">
            <thead><tr className="border-b border-inkt/15 text-left text-[11px] uppercase tracking-[0.12em] text-inkt-muted">
              <th className="cursor-pointer py-2 pr-3 font-semibold" onClick={() => zetSorteer('naam')}>Medewerker</th>
              {dagen.map(d => <th key={d} className="py-2 pr-2 text-center font-semibold capitalize">{datumKort(d)}</th>)}
              <th className="py-2 pr-3 font-semibold">Periode</th>
              <th className="cursor-pointer py-2 pr-3 font-semibold" onClick={() => zetSorteer('saldo')}>Saldo ▾</th>
            </tr></thead>
            <tbody>{rijen.map(r => (
              <tr key={r.id} className="border-b border-inkt/[.07]">
                <td className="whitespace-nowrap py-2 pr-3 font-semibold text-inkt">{r.naam}</td>
                {r.dagen.map(d => (
                  <td key={d.datum} onClick={() => zetOpen({ id: r.id, naam: r.naam, datum: d.datum })}
                    className={clsx('cursor-pointer py-2 pr-2 text-center font-mono text-xs hover:bg-bronze-500/[.06]', d.gewerktMin > 600 && 'font-bold')}>
                    {d.status === 'onvolledig' ? <span className="text-corten-600">!</span>
                      : d.afwezig && !d.gewerktMin ? <span className={clsx('font-sans', d.afwezigAangevraagd ? 'text-inkt-faint' : 'text-inkt-muted')}>{AFWEZIG[d.afwezig]}</span>
                      : d.feestdag && !d.gewerktMin ? <span className="font-sans text-inkt-faint">Feest</span>
                      : d.gewerktMin ? duur(d.gewerktMin) : d.status === 'niet_ingeklokt' ? <span className="text-corten-600">0:00</span> : ''}
                    {d.status === 'gecorrigeerd' && <span className="text-bronze-600"> ✎</span>}
                  </td>
                ))}
                <td className="py-2 pr-3 font-mono">{duur(r.gewerkt)}</td>
                <td className={clsx('py-2 pr-3 font-mono', kleur(r.saldoTotaal))}>{metTeken(r.saldoTotaal)}</td>
              </tr>
            ))}</tbody>
          </table>
        </div>
        <p className="mt-2 text-xs text-inkt-muted">! onvolledig · ✎ gecorrigeerd · vet: meer dan 10 uur gewerkt. Klik op een dag voor het detail.</p>
      </Paneel>
      {open && <DagVenster datum={open.datum} medewerkerId={open.id} naam={open.naam} magCorrigeren={beheerder} onSluit={() => zetOpen(null)} />}
    </div>
  )
}

// ---------- Goedkeuren ----------

type KeurRij = { id: string; naam: string; type: string; van: string; tot: string; deel: string; notitie?: string; dagen: number; restNa?: number | null; eigen: boolean }

function Goedkeuren({ eigenId }: { eigenId?: string }) {
  const qc = useQueryClient()
  const { data } = useQuery({ queryKey: ['tijd-goedkeuren'], queryFn: () => api.get<KeurRij[]>('/tijd/goedkeuren') })
  const [afwijzen, zetAfwijzen] = useState<KeurRij | null>(null)
  const [reden, zetReden] = useState('')
  const [fout, zetFout] = useState<string>()
  const beslis = useMutation({
    mutationFn: (v: { id: string; goedkeuren: boolean; reden?: string }) => api.post(`/tijd/afwezigheid/${v.id}/beslis`, { goedkeuren: v.goedkeuren, reden: v.reden ?? null }),
    onSuccess: () => { zetAfwijzen(null); zetReden(''); qc.invalidateQueries({ queryKey: ['tijd-goedkeuren'] }); qc.invalidateQueries({ queryKey: ['tijd-team'] }) },
    onError: f => zetFout((f as Error).message)
  })
  void eigenId
  return (
    <Paneel titel="Aanvragen">
      {fout && <div className="mb-3"><Melding soort="fout" onSluit={() => zetFout(undefined)}>{fout}</Melding></div>}
      {!data?.length ? <p className="text-sm text-inkt-muted">Niets te keuren.</p> : (
        <table className="w-full text-sm">
          <thead><tr className="border-b border-inkt/15 text-left text-[11px] uppercase tracking-[0.12em] text-inkt-muted">
            {['Medewerker', 'Type', 'Van', 'Tot', 'Duur', 'Vakantie over na', 'Notitie', ''].map(h => <th key={h} className="py-2 pr-3 font-semibold">{h}</th>)}
          </tr></thead>
          <tbody>{data.map(a => (
            <tr key={a.id} className="border-b border-inkt/[.07]">
              <td className="py-2 pr-3 font-semibold">{a.naam}{a.eigen && <span className="ml-1 text-xs text-inkt-muted">(jezelf)</span>}</td>
              <td className="py-2 pr-3">{AFWEZIG[a.type]}{DEEL[a.deel]}</td>
              <td className="py-2 pr-3">{new Date(a.van + 'T12:00').toLocaleDateString('nl-BE')}</td>
              <td className="py-2 pr-3">{new Date(a.tot + 'T12:00').toLocaleDateString('nl-BE')}</td>
              <td className="py-2 pr-3">{a.type === 'vakantie' ? `${a.dagen} d` : ''}</td>
              <td className={clsx('py-2 pr-3', a.restNa != null && a.restNa < 0 && 'text-corten-600')}>{a.restNa ?? ''}</td>
              <td className="py-2 pr-3 text-inkt-muted">{a.notitie ?? '—'}</td>
              <td className="whitespace-nowrap py-2 text-right">
                <Knop variant="primair" className="h-7 px-2 text-xs" disabled={beslis.isPending} onClick={() => beslis.mutate({ id: a.id, goedkeuren: true })}>Goedkeuren</Knop>
                <Knop variant="ghost" className="ml-1 h-7 px-2 text-xs" onClick={() => zetAfwijzen(a)}>Afwijzen</Knop>
              </td>
            </tr>
          ))}</tbody>
        </table>
      )}
      <Modaal open={!!afwijzen} titel="Afwijzen" onSluit={() => zetAfwijzen(null)}>
        <div className="space-y-4">
          <TekstVak label="Reden van afwijzing" optioneel rows={2} value={reden} onChange={e => zetReden(e.target.value)} />
          <div className="flex justify-end gap-2">
            <Knop variant="ghost" onClick={() => zetAfwijzen(null)}>Annuleren</Knop>
            <Knop variant="primair" disabled={beslis.isPending} onClick={() => afwijzen && beslis.mutate({ id: afwijzen.id, goedkeuren: false, reden })}>Afwijzen</Knop>
          </div>
        </div>
      </Modaal>
    </Paneel>
  )
}

// ---------- Instellingen ----------

type Inst = {
  jaar: number
  roosters: { id: string; naam: string; type: string; dagen: ({ begin: string; einde: string; pauze: number } | null)[] }[]
  medewerkers: { id: string; naam: string; tijdStart?: string | null; roosterId?: string | null; geldigVanaf?: string | null; volgendRoosterId?: string | null; volgendVanaf?: string | null; verlofDagen?: number | null }[]
  wettelijk: { datum: string; naam: string }[]
  eigen: { id: string; datum: string; naam: string; soort: string }[]
}
const WEEKDAGEN = ['Maandag', 'Dinsdag', 'Woensdag', 'Donderdag', 'Vrijdag', 'Zaterdag', 'Zondag']
const roosterMin = (d: { begin: string; einde: string; pauze?: number | string } | null) => {
  if (!d?.begin || !d?.einde) return 0
  const [bh, bm] = d.begin.split(':').map(Number), [eh, em] = d.einde.split(':').map(Number)
  return Math.max(0, eh * 60 + em - bh * 60 - bm - (Number(d.pauze) || 0))
}

function Instellingen() {
  const qc = useQueryClient()
  const [jaar, zetJaar] = useState(new Date().getFullYear())
  const { data } = useQuery({ queryKey: ['tijd-instellingen', jaar], queryFn: () => api.get<Inst>(`/tijd/instellingen?jaar=${jaar}`) })
  const ververs = () => qc.invalidateQueries({ queryKey: ['tijd-instellingen'] })
  const [fout, zetFout] = useState<string>()
  const faal = (f: unknown) => zetFout((f as Error).message)
  const [rooster, zetRooster] = useState<{ id?: string; naam: string; type: string; dagen: { begin: string; einde: string; pauze: string }[] } | null>(null)
  const bewaarRooster = useMutation({
    mutationFn: () => {
      const body = { naam: rooster!.naam, type: rooster!.type, dagen: rooster!.dagen.map(d => d.begin && d.einde ? { begin: d.begin, einde: d.einde, pauze: Number(d.pauze) || 0 } : null) }
      return rooster!.id ? api.put(`/tijd/roosters/${rooster!.id}`, body) : api.post('/tijd/roosters', body)
    },
    onSuccess: () => { zetRooster(null); ververs() }, onError: faal
  })
  const wijzigMw = useMutation({ mutationFn: (v: { id: string; body: object }) => api.put(`/tijd/medewerkers/${v.id}`, v.body), onSuccess: ververs, onError: faal })
  const [feest, zetFeest] = useState({ datum: '', naam: '', soort: 'feestdag' })
  const maakFeest = useMutation({ mutationFn: () => api.post('/tijd/feestdagen', feest), onSuccess: () => { zetFeest({ datum: '', naam: '', soort: 'feestdag' }); ververs() }, onError: faal })
  const weg = useMutation({ mutationFn: (id: string) => api.del(`/tijd/feestdagen/${id}`), onSuccess: ververs, onError: faal })
  const [koppel, zetKoppel] = useState<Record<string, { roosterId: string; vanaf: string; start: string; verlof: string }>>({})
  if (!data) return <p className="text-sm text-inkt-muted">Laden…</p>
  const vorm = (m: Inst['medewerkers'][number]) => koppel[m.id] ?? { roosterId: m.roosterId ?? '', vanaf: '', start: m.tijdStart ?? '', verlof: m.verlofDagen != null ? String(m.verlofDagen) : '' }
  return (
    <div className="space-y-5">
      {fout && <Melding soort="fout" onSluit={() => zetFout(undefined)}>{fout}</Melding>}
      <Paneel titel="Roosters" actie={<Knop variant="secundair" className="h-8 px-3 text-xs" onClick={() => zetRooster({ naam: '', type: 'vast', dagen: WEEKDAGEN.map(() => ({ begin: '', einde: '', pauze: '' })) })}>+ Rooster</Knop>}>
        <ul className="space-y-2 text-sm">
          {data.roosters.map(r => (
            <li key={r.id} className="flex items-center justify-between gap-3 rounded-control border border-inkt/[.07] px-3 py-2">
              <div><span className="font-semibold text-inkt">{r.naam}</span> <span className="text-xs text-inkt-muted">{r.type === 'glijdend' ? 'glijdend' : 'vast'} · {duur(r.dagen.reduce((s, d) => s + roosterMin(d), 0))} per week</span>
                <div className="text-xs text-inkt-muted">{r.dagen.map((d, i) => d ? `${WEEKDAGEN[i].slice(0, 2)} ${d.begin}-${d.einde}${d.pauze ? ` (${d.pauze}′ pauze)` : ''}` : null).filter(Boolean).join(' · ')}</div></div>
              <PotloodKnop label="Wijzigen" onClick={() => zetRooster({ id: r.id, naam: r.naam, type: r.type, dagen: r.dagen.map(d => d ? { begin: d.begin, einde: d.einde, pauze: d.pauze ? String(d.pauze) : '' } : { begin: '', einde: '', pauze: '' }) })} />
            </li>
          ))}
        </ul>
      </Paneel>

      <Paneel titel="Medewerkers" actie={
        <Selecteer klein value={String(jaar)} onChange={e => zetJaar(Number(e.target.value))}>
          {[jaar - 1, jaar, jaar + 1].map(j => <option key={j} value={j}>Vakantie {j}</option>)}
        </Selecteer>}>
        <div className="overflow-x-auto">
          <table className="w-full text-sm">
            <thead><tr className="border-b border-inkt/15 text-left text-[11px] uppercase tracking-[0.12em] text-inkt-muted">
              {['Medewerker', 'Rooster', 'Nieuw rooster vanaf', 'Saldo telt vanaf', `Vakantiedagen ${data.jaar}`, ''].map(h => <th key={h} className="py-2 pr-3 font-semibold">{h}</th>)}
            </tr></thead>
            <tbody>{data.medewerkers.map(m => {
              const v = vorm(m)
              const zet = (x: Partial<typeof v>) => zetKoppel({ ...koppel, [m.id]: { ...v, ...x } })
              return (
                <tr key={m.id} className="border-b border-inkt/[.07]">
                  <td className="py-2 pr-3 font-semibold">{m.naam}
                    {m.volgendVanaf && <span className="block text-xs font-normal text-inkt-muted">vanaf {new Date(m.volgendVanaf + 'T12:00').toLocaleDateString('nl-BE')}: {data.roosters.find(r => r.id === m.volgendRoosterId)?.naam}</span>}</td>
                  <td className="py-2 pr-3"><select className="rounded-control border border-inkt/15 bg-white px-2 py-1" value={v.roosterId} onChange={e => zet({ roosterId: e.target.value })}>
                    <option value="">Geen</option>{data.roosters.map(r => <option key={r.id} value={r.id}>{r.naam}</option>)}</select></td>
                  <td className="py-2 pr-3"><input type="date" className="rounded-control border border-inkt/15 bg-white px-2 py-1" value={v.vanaf} onChange={e => zet({ vanaf: e.target.value })} /></td>
                  <td className="py-2 pr-3"><input type="date" className="rounded-control border border-inkt/15 bg-white px-2 py-1" value={v.start} onChange={e => zet({ start: e.target.value })} /></td>
                  <td className="py-2 pr-3"><input inputMode="decimal" className="w-20 rounded-control border border-inkt/15 bg-white px-2 py-1" value={v.verlof} onChange={e => zet({ verlof: e.target.value })} /></td>
                  <td className="py-2 text-right">{koppel[m.id] && (
                    <Knop variant="primair" className="h-7 px-2 text-xs" disabled={wijzigMw.isPending} onClick={() => wijzigMw.mutate({ id: m.id, body: {
                      roosterId: v.roosterId && (v.roosterId !== m.roosterId || v.vanaf) ? v.roosterId : null, geldigVanaf: v.vanaf || null,
                      tijdStart: v.start || null, jaar: v.verlof !== '' ? data.jaar : null, verlofDagen: v.verlof !== '' ? Number(v.verlof.replace(',', '.')) : null } },
                      { onSuccess: () => { const k = { ...koppel }; delete k[m.id]; zetKoppel(k) } })}>Opslaan</Knop>)}</td>
                </tr>
              )
            })}</tbody>
          </table>
        </div>
        <p className="mt-2 text-xs text-inkt-muted">Een ander rooster geldt vanaf de gekozen datum (leeg = vandaag), nooit met terugwerkende kracht. Het saldo telt vanaf de startdatum.</p>
      </Paneel>

      <Paneel titel={`Feestdagen ${data.jaar}`}>
        <div className="grid gap-4 md:grid-cols-2">
          <div>
            <div className="mb-1 text-xs font-bold uppercase tracking-[0.12em] text-inkt-muted">Wettelijk (automatisch)</div>
            <ul className="space-y-0.5 text-sm">{data.wettelijk.map(f => <li key={f.datum}>{new Date(f.datum + 'T12:00').toLocaleDateString('nl-BE', { weekday: 'short', day: 'numeric', month: 'long' })} · {f.naam}</li>)}</ul>
          </div>
          <div>
            <div className="mb-1 text-xs font-bold uppercase tracking-[0.12em] text-inkt-muted">Eigen dagen</div>
            <ul className="mb-3 space-y-1 text-sm">{data.eigen.map(f => (
              <li key={f.id} className="flex items-center justify-between gap-2">{new Date(f.datum + 'T12:00').toLocaleDateString('nl-BE', { weekday: 'short', day: 'numeric', month: 'long' })} · {f.naam}
                <span className="text-xs text-inkt-muted">{f.soort === 'feestdag' ? 'feestdag' : 'collectieve vakantie'}</span><VuilbakKnop onClick={() => weg.mutate(f.id)} /></li>
            ))}</ul>
            <form className="grid grid-cols-2 gap-2" onSubmit={e => { e.preventDefault(); maakFeest.mutate() }}>
              <Invoer type="date" value={feest.datum} onChange={e => zetFeest({ ...feest, datum: e.target.value })} />
              <Invoer placeholder="Naam, bv. brugdag" value={feest.naam} onChange={e => zetFeest({ ...feest, naam: e.target.value })} />
              <Selecteer value={feest.soort} onChange={e => zetFeest({ ...feest, soort: e.target.value })}>
                <option value="feestdag">Feestdag (roostertijd 0)</option><option value="collectieve_vakantie">Collectieve vakantie (van de teller)</option>
              </Selecteer>
              <Knop type="submit" variant="secundair" disabled={!feest.datum || !feest.naam.trim()}>Toevoegen</Knop>
            </form>
          </div>
        </div>
      </Paneel>

      <Modaal open={!!rooster} titel={rooster?.id ? 'Rooster wijzigen' : 'Nieuw rooster'} onSluit={() => zetRooster(null)}>
        {rooster && (
          <form className="space-y-3" onSubmit={e => { e.preventDefault(); bewaarRooster.mutate() }}>
            <div className="grid grid-cols-2 gap-3">
              <Invoer label="Naam" value={rooster.naam} onChange={e => zetRooster({ ...rooster, naam: e.target.value })} />
              <Selecteer label="Type" value={rooster.type} onChange={e => zetRooster({ ...rooster, type: e.target.value })}>
                <option value="vast">Vast</option><option value="glijdend">Glijdend (begin en einde zijn richttijden)</option>
              </Selecteer>
            </div>
            <table className="w-full text-sm"><thead><tr className="text-left text-[11px] uppercase tracking-[0.12em] text-inkt-muted">
              <th></th><th className="pr-2 font-semibold">Begin</th><th className="pr-2 font-semibold">Einde</th><th className="pr-2 font-semibold">Pauze (min)</th><th className="font-semibold">Uren</th></tr></thead>
            <tbody>{WEEKDAGEN.map((w, i) => (
              <tr key={w}>
                <td className="py-1 pr-3">{w}</td>
                <td className="py-1 pr-2"><input type="time" className="rounded-control border border-inkt/15 bg-white px-2 py-1" value={rooster.dagen[i].begin}
                  onChange={e => zetRooster({ ...rooster, dagen: rooster.dagen.map((d, j) => j === i ? { ...d, begin: e.target.value } : d) })} /></td>
                <td className="py-1 pr-2"><input type="time" className="rounded-control border border-inkt/15 bg-white px-2 py-1" value={rooster.dagen[i].einde}
                  onChange={e => zetRooster({ ...rooster, dagen: rooster.dagen.map((d, j) => j === i ? { ...d, einde: e.target.value } : d) })} /></td>
                <td className="py-1 pr-2"><input inputMode="numeric" placeholder="0" title="Onbetaalde pauze in minuten" className="w-16 rounded-control border border-inkt/15 bg-white px-2 py-1" value={rooster.dagen[i].pauze}
                  onChange={e => zetRooster({ ...rooster, dagen: rooster.dagen.map((d, j) => j === i ? { ...d, pauze: e.target.value.replace(/[^0-9]/g, '') } : d) })} /></td>
                <td className="py-1 font-mono text-inkt-muted">{roosterMin(rooster.dagen[i]) ? duur(roosterMin(rooster.dagen[i])) : 'vrij'}</td>
              </tr>
            ))}</tbody></table>
            <p className="text-xs text-inkt-muted">Roostertijd = einde min begin min de onbetaalde pauze (0 = doorbetaalde pauze, bv. buitendienst). Week: {duur(rooster.dagen.reduce((s, d) => s + roosterMin(d), 0))}. Een rooster in gebruik wijzig je niet: maak een nieuw en koppel het met een datum.</p>
            <div className="flex justify-end gap-2">
              <Knop type="button" variant="ghost" onClick={() => zetRooster(null)}>Annuleren</Knop>
              <Knop type="submit" variant="primair" disabled={bewaarRooster.isPending}>Opslaan</Knop>
            </div>
          </form>
        )}
      </Modaal>
    </div>
  )
}
