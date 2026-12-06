import { useEffect, useState } from 'react'
import { createPortal } from 'react-dom'
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { useNavigate } from '@tanstack/react-router'
import { clsx } from 'clsx'
import { api } from '../../lib/api'
import { weergaveNaam } from '../../lib/formaat'
import { Melding } from '../../ui'
import { ARTIKEL_STATUSSEN, type Projectregel } from '../dossier/GlobaalOverzichtTab'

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
  const [paneel, zetPaneel] = useState<{ project: ProjectKaart; rect: DOMRect } | null>(null)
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
                    onClick={e => zetPaneel(v => v?.project.id === p.id ? null : { project: p, rect: e.currentTarget.getBoundingClientRect() })}
                    className={clsx('focusring block w-full cursor-grab rounded-control border border-inkt/10 bg-vlak-surface px-3 py-2 text-left shadow-sm transition hover:border-bronze-500 active:cursor-grabbing',
                      sleep === p.id && 'opacity-40', paneel?.project.id === p.id && 'border-bronze-500 ring-2 ring-bronze-500/30')}>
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
      {paneel && <ArtikelPaneel project={paneel.project} rect={paneel.rect} onSluit={() => zetPaneel(null)}
        onOpen={() => navigeer({ to: '/dossiers/$projectId', params: { projectId: paneel.project.id } })} />}
    </div>
  )
}

/* Uitschuifpaneel (Tom 6 dec): een smalle strook schuift naar rechts uit de kaart en
   vouwt dan vanuit het midden open, de ene helft naar boven en de andere naar beneden.
   Toont alle artikellijnen met hun status als één platte lijst; Opdracht niet. */
const BREEDTE = 380
const HOOGTE = 460
function ArtikelPaneel({ project, rect, onSluit, onOpen }: {
  project: ProjectKaart; rect: DOMRect; onSluit: () => void; onOpen: () => void
}) {
  const { data } = useQuery({
    queryKey: ['samenstelling', project.id],
    queryFn: () => api.get<{ regels: Projectregel[] }>(`/samenstelling/projecten/${project.id}`)
  })
  useEffect(() => {
    const toets = (e: KeyboardEvent) => { if (e.key === 'Escape') onSluit() }
    const buiten = (e: MouseEvent) => {
      const doel = e.target as HTMLElement
      if (!doel.closest('[data-artikelpaneel]') && !doel.closest('[draggable]')) onSluit()
    }
    document.addEventListener('keydown', toets)
    document.addEventListener('mousedown', buiten)
    window.addEventListener('scroll', onSluit, true)
    return () => {
      document.removeEventListener('keydown', toets)
      document.removeEventListener('mousedown', buiten)
      window.removeEventListener('scroll', onSluit, true)
    }
  }, [onSluit])

  // Rechts van de kaart; is daar geen plaats, dan links ervan (en schuift het naar links uit).
  const naarLinks = rect.right + 8 + BREEDTE > window.innerWidth - 8
  const links = naarLinks ? rect.left - 8 - BREEDTE : rect.right + 8
  const hoogte = Math.min(HOOGTE, window.innerHeight - 16)
  const top = Math.max(8, Math.min(rect.top + rect.height / 2 - hoogte / 2, window.innerHeight - hoogte - 8))
  // Het midden van de strook ligt op het midden van de kaart, ook als het paneel verschoven is.
  const midden = rect.top + rect.height / 2 - top

  const artikelen = (data?.regels ?? []).filter(r => r.rubriek !== 'opdracht')
  const strook = 22
  const animatie = naarLinks ? 'artikelpaneel-links' : 'artikelpaneel-rechts'
  return createPortal(
    <div data-artikelpaneel style={{
      position: 'fixed', left: links, top, width: BREEDTE, height: hoogte, zIndex: 60,
      animation: `${animatie} 620ms cubic-bezier(.2,.7,.2,1) both`,
      ['--m-boven' as string]: `${Math.max(0, midden - strook)}px`,
      ['--m-onder' as string]: `${Math.max(0, hoogte - midden - strook)}px`
    }} className="flex flex-col overflow-hidden rounded-card border border-bronze-500/40 bg-vlak-surface shadow-xl">
      <style>{`
        @keyframes artikelpaneel-rechts {
          0% { clip-path: inset(var(--m-boven) 100% var(--m-onder) 0 round 10px) }
          45% { clip-path: inset(var(--m-boven) 0 var(--m-onder) 0 round 10px) }
          100% { clip-path: inset(0 0 0 0 round 10px) }
        }
        @keyframes artikelpaneel-links {
          0% { clip-path: inset(var(--m-boven) 0 var(--m-onder) 100% round 10px) }
          45% { clip-path: inset(var(--m-boven) 0 var(--m-onder) 0 round 10px) }
          100% { clip-path: inset(0 0 0 0 round 10px) }
        }
        @keyframes artikelpaneel-inhoud { 0%, 60% { opacity: 0 } 100% { opacity: 1 } }
      `}</style>
      <div className="flex flex-1 flex-col overflow-hidden" style={{ animation: 'artikelpaneel-inhoud 620ms ease both' }}>
        <header className="border-b border-inkt/[.07] px-4 py-3">
          <div className="truncate text-sm font-semibold text-inkt">{weergaveNaam(project.klant)}</div>
          <div className="truncate text-xs text-inkt-muted">
            {project.dossierNummer ? `${project.dossierNummer} · ` : ''}{project.naam || `Project ${project.volgnummer}`} · {artikelen.length} artikel{artikelen.length === 1 ? '' : 'en'}
          </div>
        </header>
        <ul className="flex-1 divide-y divide-inkt/[.06] overflow-y-auto">
          {!data && <li className="px-4 py-3 text-sm text-inkt-muted">Laden…</li>}
          {data && artikelen.length === 0 && <li className="px-4 py-3 text-sm text-inkt-muted">Nog geen artikelen.</li>}
          {artikelen.map(r => {
            const st = ARTIKEL_STATUSSEN.find(x => x.code === r.status)
            return (
              <li key={r.id} className="flex items-center gap-3 px-4 py-2">
                {st
                  ? <span title={st.label} className="w-12 flex-none rounded-chip px-1.5 py-0.5 text-center text-[11px] font-bold" style={{ background: st.bg, color: st.text }}>{st.code}</span>
                  : <span title="Nog geen status" className="w-12 flex-none rounded-chip border border-dashed border-corten-500/60 px-1.5 py-0.5 text-center text-[11px] font-bold text-corten-600">Kies</span>}
                <span className="w-16 flex-none truncate font-mono text-xs text-inkt-muted">{r.artikelCode ?? ''}</span>
                <span className="flex-1 truncate text-sm text-inkt-body" title={r.omschrijving}>{r.omschrijving}</span>
                <span className="cijfers flex-none text-xs text-inkt-muted">{r.aantal}×</span>
              </li>
            )
          })}
        </ul>
        <footer className="border-t border-inkt/[.07] px-4 py-2.5 text-right">
          <button type="button" onClick={onOpen}
            className="focusring rounded-control bg-bronze-500 px-3 py-1.5 text-sm font-semibold text-forest-950 hover:bg-bronze-600">Open dossier</button>
        </footer>
      </div>
    </div>,
    document.body
  )
}
