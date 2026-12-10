import { useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react'
import { createPortal } from 'react-dom'
import { useQuery } from '@tanstack/react-query'
import { clsx } from 'clsx'
import { X } from 'lucide-react'
import { api } from './lib/api'
import type { ArtikelKeuze } from './ArtikelKiezer'

/* Omschrijving van een offerte- of ramingslijn die tegelijk de artikelzoeker is (Tom 10 dec,
   TS-05 L29). Je typt gewoon: verschijnt het artikel, dan kies je het en komen naam, eenheid,
   prijs en btw uit de artikellijst (de enige bron). Geen treffer: je houdt de vrije tekst
   (eenmalige lijn) of je maakt meteen een blijvend artikel via de wizard Nieuw artikel.
   Een gekoppeld artikel staat als code vooraan; het kruisje maakt de lijn weer vrij. */

const MAX = 40

export default function ArtikelOmschrijving({ tekst, artikelCode, disabled, fout, veld, onTekst, onKies, onLos, onNieuw }: {
  tekst: string
  artikelCode?: string | null
  disabled?: boolean
  fout?: boolean
  veld?: string
  onTekst: (t: string) => void
  onKies: (a: ArtikelKeuze) => void
  onLos: () => void
  onNieuw?: (t: string) => void
}) {
  const [open, zetOpen] = useState(false)
  const [actief, zetActief] = useState(0)
  const wortel = useRef<HTMLDivElement>(null)
  const lijst = useRef<HTMLDivElement>(null)
  const [plek, zetPlek] = useState<{ links: number; boven?: number; onderkant?: number; breedte: number; hoogte: number } | null>(null)
  const { data: catalogus, isLoading } = useQuery({
    queryKey: ['artikel-keuzelijst'], queryFn: () => api.get<ArtikelKeuze[]>('/artikelen/keuzelijst'),
    staleTime: 10 * 60_000, enabled: !disabled
  })
  const term = tekst.trim().toLowerCase()
  // Zoeken enkel zolang de lijn geen artikel heeft; daarna is de tekst gewoon de omschrijving.
  const zoekt = open && !artikelCode && term.length >= 2 && !disabled
  const treffers = useMemo(() => {
    if (!zoekt || !catalogus) return [] as ArtikelKeuze[]
    const woorden = term.split(/\s+/)
    const uit: ArtikelKeuze[] = []
    for (const a of catalogus) {
      const t = `${a.code} ${a.naam} ${a.merk ?? ''} ${a.categorie2 ?? ''}`.toLowerCase()
      if (woorden.every(w => t.includes(w))) { uit.push(a); if (uit.length >= MAX) break }
    }
    return uit.sort((x, y) => Number(!x.code.toLowerCase().startsWith(term)) - Number(!y.code.toLowerCase().startsWith(term)))
  }, [zoekt, catalogus, term])
  const ruw = tekst.trim()
  const extra = [
    { sleutel: 'vrij', tekst: "Gebruik als vrije tekst", doe: () => zetOpen(false) },
    ...(onNieuw ? [{ sleutel: 'nieuw', tekst: "+ Nieuw artikel toevoegen", doe: () => { zetOpen(false); onNieuw(ruw) } }] : [])
  ]
  useEffect(() => { zetActief(0) }, [term])
  useEffect(() => {
    if (!open) return
    const buiten = (e: MouseEvent) => {
      const d = e.target as Node
      if (wortel.current?.contains(d) || lijst.current?.contains(d)) return
      zetOpen(false)
    }
    document.addEventListener('mousedown', buiten)
    return () => document.removeEventListener('mousedown', buiten)
  }, [open])
  useLayoutEffect(() => {
    if (!zoekt) return
    const meet = () => {
      const r = wortel.current?.getBoundingClientRect()
      if (!r) return
      const onder = window.innerHeight - r.bottom - 12, boven = r.top - 12
      // Standaard onder het veld; enkel naar boven als er onder minder dan 200 px is en boven meer.
      // Naar boven hangt de lijst met haar onderkant aan het veld, zodat er geen gat is (Tom 10 dec, TS-05 L40).
      const naarBoven = onder < 200 && boven > onder
      const hoogte = Math.min(400, naarBoven ? boven : onder)
      zetPlek({ links: r.left, breedte: Math.max(r.width, Math.min(720, window.innerWidth - r.left - 16)), hoogte,
        boven: naarBoven ? undefined : r.bottom + 4, onderkant: naarBoven ? window.innerHeight - r.top + 4 : undefined })
    }
    meet()
    window.addEventListener('scroll', meet, true); window.addEventListener('resize', meet)
    return () => { window.removeEventListener('scroll', meet, true); window.removeEventListener('resize', meet) }
  }, [zoekt])
  const kies = (a: ArtikelKeuze) => { zetOpen(false); onKies(a) }
  const aantal = treffers.length + extra.length

  return (
    <div ref={wortel} className={clsx('flex h-9 w-full items-center rounded-control border bg-white text-sm',
      disabled ? 'border-transparent bg-transparent' : fout ? 'border-corten-500 bg-corten-500/[.04]' : 'border-inkt/15')}>
      {artikelCode && (
        <span className="ml-1.5 inline-flex shrink-0 items-center gap-1 rounded-chip bg-bronze-500/15 px-1.5 py-0.5 font-mono text-[11px] font-semibold text-bronze-600"
          title="Gekoppeld aan de artikellijst">
          {artikelCode}
          {!disabled && <button type="button" aria-label="Artikel loskoppelen" title="Artikel loskoppelen (vrije tekst)" onClick={onLos}
            className="focusring text-bronze-600 hover:text-corten-600"><X size={12} /></button>}
        </span>
      )}
      <input disabled={disabled} value={tekst} data-veld={veld} aria-invalid={fout || undefined}
        placeholder="Zoek een artikel of typ een omschrijving"
        className="focusring h-full min-w-0 flex-1 rounded-control bg-transparent px-2 outline-none placeholder:text-inkt-faint"
        onFocus={() => zetOpen(true)}
        onChange={e => { onTekst(e.target.value); zetOpen(true) }}
        onKeyDown={e => {
          if (!zoekt || !aantal) return
          if (e.key === 'ArrowDown') { e.preventDefault(); zetActief(i => Math.min(i + 1, aantal - 1)) }
          if (e.key === 'ArrowUp') { e.preventDefault(); zetActief(i => Math.max(i - 1, 0)) }
          if (e.key === 'Enter') { e.preventDefault(); if (actief < treffers.length) kies(treffers[actief]); else extra[actief - treffers.length]?.doe() }
          if (e.key === 'Escape') zetOpen(false)
        }} />
      {zoekt && plek && createPortal(
        <div ref={lijst} style={{ position: 'fixed', left: plek.links, top: plek.boven, bottom: plek.onderkant, width: plek.breedte, maxHeight: plek.hoogte }}
          className="z-[60] overflow-y-auto rounded-control border border-inkt/15 bg-stone2-50 shadow-lg">
          {isLoading && <p className="px-3 py-2 text-sm text-inkt-muted">Catalogus laden…</p>}
          {!isLoading && !treffers.length && <p className="px-3 py-2 text-sm text-inkt-muted">Geen artikel gevonden voor "{ruw}".</p>}
          {treffers.map((a, i) => (
            <button key={a.id} type="button" onMouseEnter={() => zetActief(i)} onMouseDown={e => e.preventDefault()} onClick={() => kies(a)}
              className={clsx('focusring flex w-full items-baseline gap-2 border-b border-inkt/[.06] px-3 py-2 text-left', i === actief && 'bg-vlak-surface')}>
              <span className="font-mono text-xs text-inkt-muted">{a.code}</span>
              <span className="truncate text-sm text-inkt">{a.naam}</span>
              <span className="ml-auto whitespace-nowrap text-xs text-inkt-faint">
                {a.prijsOntbreekt ? 'prijs ontbreekt' : a.basisprijs != null ? `€ ${a.basisprijs.toLocaleString('nl-BE', { minimumFractionDigits: 2 })}` : ''}
              </span>
            </button>
          ))}
          {/* Twee duidelijke knoppen onderaan (Tom 10 dec, TS-05 L41): vrije tekst of een nieuw artikel. */}
          {extra.length > 0 && (
            <div className="sticky bottom-0 flex flex-wrap gap-2 border-t border-inkt/10 bg-stone2-50 p-2">
              {extra.map((x, j) => (
                <button key={x.sleutel} type="button" onMouseEnter={() => zetActief(treffers.length + j)} onMouseDown={e => e.preventDefault()} onClick={x.doe}
                  className={clsx('focusring inline-flex h-9 max-w-full items-center gap-1.5 truncate rounded-control px-3 text-sm font-semibold transition',
                    x.sleutel === 'nieuw' ? 'bg-bronze-500 text-stone2-50 hover:bg-bronze-600' : 'border border-inkt/15 bg-vlak-surface text-inkt hover:border-bronze-500',
                    treffers.length + j === actief && 'ring-2 ring-bronze-500/40')}>
                  {x.tekst}
                </button>
              ))}
            </div>
          )}
        </div>,
        document.body
      )}
    </div>
  )
}
