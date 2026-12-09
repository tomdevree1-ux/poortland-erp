import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { clsx } from 'clsx'
import { api } from './lib/api'

/* Klokken in miniatuur onderaan de zijbalk (Tom 9 dec, TS-18 L04): altijd zichtbaar, op elke pagina.
   Zelfde gegevens en dezelfde knoplogica als Mijn tijd (sleutel tijd-mijn), dus beide blijven gelijk. */

type Stand = { ingeklokt: boolean; inPauze: boolean; pauzeSinds?: string | null; sinds?: string | null; laatsteUit?: string | null }

export default function MiniKlok() {
  const qc = useQueryClient()
  const { data } = useQuery({ queryKey: ['tijd-mijn'], queryFn: () => api.get<Stand>('/tijd/mijn'), refetchInterval: 60_000, retry: false })
  const klok = useMutation({
    mutationFn: (pauze: boolean) => api.post('/tijd/klok', { pauze }),
    onSuccess: () => {
      if (navigator.vibrate) navigator.vibrate(30)
      for (const k of ['tijd-mijn', 'tijd-overzicht', 'tijd-team', 'tijd-dag']) qc.invalidateQueries({ queryKey: [k] })
    }
  })
  if (!data) return null
  const status = data.ingeklokt ? `Aan het werk sinds ${data.sinds}` : data.inPauze ? `Pauze sinds ${data.pauzeSinds}` : data.laatsteUit ? `Uitgeklokt om ${data.laatsteUit}` : 'Niet ingeklokt'
  const knop = 'focusring h-8 flex-1 rounded-control px-2 text-xs font-semibold transition disabled:opacity-60'
  return (
    <div className="border-t border-inkt/10 px-5 py-3">
      <div className="mb-2 flex items-center gap-2 text-xs">
        <span className={clsx('h-2 w-2 flex-none rounded-full', data.ingeklokt ? 'bg-olive-500' : data.inPauze ? 'bg-bronze-500' : 'bg-inkt/25')} />
        <span className="truncate text-inkt-muted">{status}</span>
      </div>
      <div className="flex gap-1.5">
        {data.ingeklokt ? (
          <>
            <button type="button" disabled={klok.isPending} onClick={() => klok.mutate(true)}
              className={clsx(knop, 'border border-bronze-500/50 text-bronze-600 hover:bg-bronze-500/10')}>Pauze</button>
            <button type="button" disabled={klok.isPending} onClick={() => klok.mutate(false)}
              className={clsx(knop, 'bg-corten-500 text-stone2-50 hover:bg-corten-600')}>Uitklokken</button>
          </>
        ) : (
          <button type="button" disabled={klok.isPending} onClick={() => klok.mutate(false)}
            className={clsx(knop, 'bg-bronze-500 text-stone2-50 hover:bg-bronze-600')}>{data.inPauze ? 'Pauze stoppen' : 'Inklokken'}</button>
        )}
      </div>
      {klok.isError && <div className="mt-1 text-[11px] text-corten-600">Niet bevestigd, probeer opnieuw.</div>}
    </div>
  )
}
