import { useState } from 'react'
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { useNavigate } from '@tanstack/react-router'
import { clsx } from 'clsx'
import { api } from '../../lib/api'
import { weergaveNaam } from '../../lib/formaat'
import { Melding } from '../../ui'

/* Projectkanban (Tom 6 dec): elk project als kaart in de kolom van zijn status.
   Slepen naar een andere kolom wijzigt de status; welke overgang welke rol mag,
   bewaakt de databank (0005). Een geweigerde overgang springt terug met de reden. */

type ProjectKaart = {
  id: string; nummer?: number; naam?: string; volgnummer: number; werfadres: string; status: string
  dossierNummer?: number
  klant: { naam: string; voornaam?: string; bedrijfsnaam?: string; gemeente?: string }
}

const KOLOMMEN: { status: string; titel: string; tint: string }[] = [
  { status: 'aangemaakt', titel: 'Aangemaakt', tint: 'border-t-inkt/25' },
  { status: 'inProductie', titel: 'In productie', tint: 'border-t-bronze-500' },
  { status: 'externeBehandeling', titel: 'Externe behandeling', tint: 'border-t-bronze-500' },
  { status: 'klaarVoorMontage', titel: 'Klaar voor montage', tint: 'border-t-bronze-600' },
  { status: 'gemonteerd', titel: 'Gemonteerd', tint: 'border-t-olive-500' },
  { status: 'afgesloten', titel: 'Afgesloten', tint: 'border-t-olive-600' }
]
// Afgesloten groeit eindeloos: toon enkel de recentste.
const MAX_AFGESLOTEN = 15

export default function ProjectKanban() {
  const qc = useQueryClient()
  const navigeer = useNavigate()
  const [fout, zetFout] = useState<string>()
  const [sleep, zetSleep] = useState<string | null>(null)
  const [boven, zetBoven] = useState<string | null>(null)
  const [zoek, zetZoek] = useState('')
  const sleutel = ['projecten-kanban']
  const { data: projecten } = useQuery({ queryKey: sleutel, queryFn: () => api.get<ProjectKaart[]>('/projecten') })

  const verplaats = useMutation({
    mutationFn: (v: { id: string; status: string }) => api.post(`/projecten/${v.id}/status`, { status: v.status }),
    onMutate: async v => {
      zetFout(undefined)
      await qc.cancelQueries({ queryKey: sleutel })
      const vorig = qc.getQueryData<ProjectKaart[]>(sleutel)
      qc.setQueryData<ProjectKaart[]>(sleutel, oud => oud?.map(p => p.id === v.id ? { ...p, status: v.status } : p))
      return { vorig }
    },
    onError: (f, _v, ctx) => { if (ctx?.vorig) qc.setQueryData(sleutel, ctx.vorig); zetFout((f as Error).message) },
    onSettled: () => { qc.invalidateQueries({ queryKey: sleutel }); qc.invalidateQueries({ queryKey: ['projecten'] }) }
  })

  const z = zoek.trim().toLowerCase()
  const zichtbaar = (projecten ?? []).filter(p => !z || [p.naam, p.werfadres, weergaveNaam(p.klant), p.klant.gemeente, String(p.dossierNummer ?? '')]
    .some(t => t?.toLowerCase().includes(z)))
  const geannuleerd = zichtbaar.filter(p => p.status === 'geannuleerd').length

  return (
    <div className="space-y-3">
      {fout && <Melding soort="fout">{fout}</Melding>}
      <div className="flex items-center justify-between gap-4">
        <input value={zoek} onChange={e => zetZoek(e.target.value)} placeholder="Zoek op klant, project of gemeente"
          className="focusring h-10 w-80 rounded-control border border-inkt/15 bg-vlak-surface px-3 text-sm" />
        {geannuleerd > 0 && <span className="text-xs text-inkt-muted">{geannuleerd} geannuleerd, niet getoond</span>}
      </div>
      <div className="grid grid-cols-6 gap-3">
        {KOLOMMEN.map(k => {
          const alle = zichtbaar.filter(p => p.status === k.status)
          const kaarten = k.status === 'afgesloten' ? alle.slice(0, MAX_AFGESLOTEN) : alle
          return (
            <section key={k.status}
              onDragOver={e => { if (sleep) { e.preventDefault(); zetBoven(k.status) } }}
              onDragLeave={() => zetBoven(b => b === k.status ? null : b)}
              onDrop={e => {
                e.preventDefault(); zetBoven(null)
                const p = (projecten ?? []).find(x => x.id === sleep)
                if (p && p.status !== k.status) verplaats.mutate({ id: p.id, status: k.status })
                zetSleep(null)
              }}
              className={clsx('flex min-h-[60vh] flex-col rounded-card border border-t-4 border-inkt/10 bg-vlak-surface/60 transition',
                k.tint, boven === k.status && 'bg-bronze-500/[.08] ring-2 ring-bronze-500/40')}>
              <header className="flex items-center justify-between px-3 py-2.5">
                <h3 className="text-xs font-bold uppercase tracking-[0.1em] text-inkt-muted">{k.titel}</h3>
                <span className="cijfers rounded-chip bg-inkt/[.06] px-2 py-0.5 text-xs font-semibold text-inkt-body">{alle.length}</span>
              </header>
              <div className="flex-1 space-y-2 px-2 pb-2">
                {kaarten.map(p => (
                  <button key={p.id} type="button" draggable
                    onDragStart={e => { zetSleep(p.id); e.dataTransfer.effectAllowed = 'move' }}
                    onDragEnd={() => { zetSleep(null); zetBoven(null) }}
                    onClick={() => navigeer({ to: '/dossiers/$projectId', params: { projectId: p.id } })}
                    className={clsx('focusring block w-full cursor-grab rounded-control border border-inkt/10 bg-vlak-surface px-3 py-2 text-left shadow-sm transition hover:border-bronze-500 active:cursor-grabbing',
                      sleep === p.id && 'opacity-40')}>
                    <div className="truncate text-sm font-semibold text-inkt">{weergaveNaam(p.klant)}</div>
                    <div className="truncate text-xs text-inkt-body">
                      {p.dossierNummer ? `${p.dossierNummer} · ` : ''}{p.naam || `Project ${p.volgnummer}`}
                    </div>
                    {(p.klant.gemeente || p.werfadres) && (
                      <div className="mt-0.5 truncate text-xs text-inkt-muted">{p.werfadres || p.klant.gemeente}</div>
                    )}
                  </button>
                ))}
                {alle.length > kaarten.length && (
                  <p className="px-1 text-xs text-inkt-muted">+{alle.length - kaarten.length} oudere</p>
                )}
              </div>
            </section>
          )
        })}
      </div>
    </div>
  )
}
