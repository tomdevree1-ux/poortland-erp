import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { useEffect, useState } from 'react'
import { useNavigate } from '@tanstack/react-router'
import { clsx } from 'clsx'
import { api } from './lib/api'

/* Klokken in miniatuur onderaan de zijbalk (Tom 9 dec, TS-18 L04): altijd zichtbaar, op elke pagina.
   Zelfde gegevens en dezelfde knoplogica als Mijn tijd (sleutel tijd-mijn), dus beide blijven gelijk. */

type Stand = { dag?: { gewerktMin: number }; ingeklokt: boolean; inPauze: boolean; pauzeSinds?: string | null; sinds?: string | null; laatsteUit?: string | null }

type Actie = 'in' | 'uit' | 'pauze'
const uurNu = () => new Date().toLocaleTimeString('nl-BE', { hour: '2-digit', minute: '2-digit' })

// Gedeeld door de zijbalk en Mijn tijd (L06): de knop zegt wat hij wil, het scherm toont meteen de nieuwe stand
// en neemt daarna de stand van de server over. Een dubbele klik verandert niets op de server.
export function useKlok(opSucces?: (r: { soort?: string; tijd?: string; gewerkt?: number | null; pauze?: boolean; dubbel?: boolean }) => void) {
  const qc = useQueryClient()
  return useMutation({
    mutationFn: (actie: Actie) => api.post<{ soort?: string; tijd?: string; gewerkt?: number | null; pauze?: boolean; dubbel?: boolean; stand?: unknown }>('/tijd/klok', { actie }),
    onMutate: async actie => {
      await qc.cancelQueries({ queryKey: ['tijd-mijn'] })
      const voor = qc.getQueryData(['tijd-mijn'])
      qc.setQueryData(['tijd-mijn'], (o: Stand | undefined) => o && ({ ...o,
        ingeklokt: actie === 'in', inPauze: actie === 'pauze',
        sinds: actie === 'in' ? uurNu() : null, pauzeSinds: actie === 'pauze' ? uurNu() : null, laatsteUit: actie === 'uit' ? uurNu() : null }))
      return { voor }
    },
    onError: (_f, _a, ctx) => { if (ctx?.voor) qc.setQueryData(['tijd-mijn'], ctx.voor) },
    onSuccess: r => {
      if (r.stand) qc.setQueryData(['tijd-mijn'], r.stand)
      if (navigator.vibrate) navigator.vibrate(30)
      for (const k of ['tijd-overzicht', 'tijd-team', 'tijd-dag']) qc.invalidateQueries({ queryKey: [k] })
      opSucces?.(r)
    }
  })
}

/* Vandaag gewerkt, lopend met seconden (Tom 10 dec, TS-18 L13; vervangt het uur van L08).
   De server geeft de gewerkte minuten tot het moment van ophalen; momenten liggen op de minuut, dus het lopende
   stuk rekenen we exact vanaf het inkloktijdstip. Eigen component: enkel dit stukje tekent elke seconde opnieuw. */
function Gewerkt({ stand, opgehaald }: { stand: Stand; opgehaald: number }) {
  const [nu, zetNu] = useState(Date.now())
  useEffect(() => {
    if (!stand.ingeklokt) return
    const t = setInterval(() => zetNu(Date.now()), 1_000); return () => clearInterval(t)
  }, [stand.ingeklokt])
  let sec = (stand.dag?.gewerktMin ?? 0) * 60
  if (stand.ingeklokt && stand.sinds) {
    const [u, m] = stand.sinds.split(':').map(Number)
    const begin = new Date(opgehaald); begin.setHours(u, m, 0, 0)
    const lopendBijOphalen = Math.max(0, Math.floor((opgehaald - begin.getTime()) / 60_000))
    sec = Math.max(0, (stand.dag?.gewerktMin ?? 0) - lopendBijOphalen) * 60 + Math.max(0, Math.floor((Math.max(nu, opgehaald) - begin.getTime()) / 1000))
  }
  const h = Math.floor(sec / 3600), mm = String(Math.floor(sec / 60) % 60).padStart(2, '0'), ss = String(sec % 60).padStart(2, '0')
  return (
    <div className="mb-1 flex items-baseline gap-2">
      <span className="font-display text-lg tabular-nums leading-tight text-inkt">{h}:{mm}:{ss}</span>
      <span className="text-[11px] text-inkt-muted">gewerkt vandaag</span>
    </div>
  )
}

export default function MiniKlok() {
  const { data, dataUpdatedAt } = useQuery({ queryKey: ['tijd-mijn'], queryFn: () => api.get<Stand>('/tijd/mijn'), refetchInterval: 60_000, retry: false })
  const klok = useKlok()
  const naar = useNavigate()
  if (!data) return null
  const status = data.ingeklokt ? `Aan het werk sinds ${data.sinds}` : data.inPauze ? `Pauze sinds ${data.pauzeSinds}` : data.laatsteUit ? `Uitgeklokt om ${data.laatsteUit}` : 'Niet ingeklokt'
  const knop = 'focusring h-8 flex-1 rounded-control px-2 text-xs font-semibold transition disabled:opacity-60'
  return (
    // Het hele kader opent Tijdsregistratie; de knoppen blijven klokken (Tom 10 dec, TS-18 L10).
    <div role="link" tabIndex={0} title="Tijdsregistratie openen"
      onClick={() => naar({ to: '/tijd' })}
      onKeyDown={e => { if (e.key === 'Enter' && e.target === e.currentTarget) naar({ to: '/tijd' }) }}
      className="focusring cursor-pointer border-t border-inkt/10 px-5 py-3 transition hover:bg-bronze-500/[.06]">
      <Gewerkt stand={data} opgehaald={dataUpdatedAt} />
      <div className="mb-2 flex items-center gap-2 text-xs">
        {/* Status lamp: green while at work, amber on a break, red when clocked out (Tom 11 dec, TS-18 L14). */}
        <span className={clsx('h-2.5 w-2.5 flex-none rounded-full ring-2',
          data.ingeklokt ? 'bg-[#3E9B4F] ring-[#3E9B4F]/25 shadow-[0_0_6px_rgba(62,155,79,.7)]'
            : data.inPauze ? 'bg-bronze-500 ring-bronze-500/25 shadow-[0_0_6px_rgba(166,124,63,.6)]'
            : 'bg-[#C8432F] ring-[#C8432F]/25 shadow-[0_0_6px_rgba(200,67,47,.6)]')} />
        <span className="truncate text-inkt-muted">{status}</span>
      </div>
      <div className="flex gap-1.5">
        {data.ingeklokt ? (
          <>
            <button type="button" disabled={klok.isPending} onClick={e => { e.stopPropagation(); klok.mutate('pauze') }}
              className={clsx(knop, 'border border-bronze-500/50 text-bronze-600 hover:bg-bronze-500/10')}>Pauze</button>
            <button type="button" disabled={klok.isPending} onClick={e => { e.stopPropagation(); klok.mutate('uit') }}
              className={clsx(knop, 'bg-corten-500 text-stone2-50 hover:bg-corten-600')}>Uitklokken</button>
          </>
        ) : (
          <button type="button" disabled={klok.isPending} onClick={e => { e.stopPropagation(); klok.mutate('in') }}
            className={clsx(knop, 'bg-bronze-500 text-stone2-50 hover:bg-bronze-600')}>{data.inPauze ? 'Pauze stoppen' : 'Inklokken'}</button>
        )}
      </div>
      {klok.isError && <div className="mt-1 text-[11px] text-corten-600">Niet bevestigd, probeer opnieuw.</div>}
    </div>
  )
}
