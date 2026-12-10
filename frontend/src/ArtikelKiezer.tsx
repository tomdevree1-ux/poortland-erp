import { useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react'
import { createPortal } from 'react-dom'
import { useQuery } from '@tanstack/react-query'
import { Search, X } from 'lucide-react'
import { api } from './lib/api'
import { VeldLabel } from './ui'

/* Zoekveld dat een artikel uit de catalogus oplevert. De catalogus (± 900
   artikelen) wordt één keer licht opgehaald en in de browser gefilterd, zodat
   elke toetsaanslag meteen treffers geeft (Tom 6 dec: zoeken moet sneller).
   Elk woord moet voorkomen in code, naam, merk of categorie. De lijst hangt
   via een portaal boven de pagina, zodat een kader ze niet afknipt. */

export type ArtikelKeuze = {
  id: string; code: string; naam: string
  eenheid: 'stuk' | 'lopende_meter' | 'vierkante_meter'
  merk?: string; categorie2?: string
  // Voor offerte- en ramingslijnen (TS-05 L29): prijs en btw uit de artikellijst.
  basisprijs?: number; btwDefault?: 'p0' | 'p6' | 'p21'; prijsOntbreekt?: boolean
}
const MAX_TREFFERS = 40

export const eenheidKort: Record<ArtikelKeuze['eenheid'], string> = {
  stuk: 'stuk', lopende_meter: 'm', vierkante_meter: 'm2'
}

export default function ArtikelKiezer({ waarde, onKies, label = 'Artikel', onVrij, onNieuw }: {
  waarde: ArtikelKeuze | null
  onKies: (a: ArtikelKeuze | null) => void
  label?: string
  // Niets gevonden (Tom 9 dec): de zoekterm als vrije tekst gebruiken, of een nieuw artikel maken.
  onVrij?: (tekst: string) => void
  onNieuw?: (tekst: string) => void
}) {
  const [term, zetTerm] = useState('')
  const [open, zetOpen] = useState(false)
  const [actief, zetActief] = useState(0)
  const wortel = useRef<HTMLDivElement>(null)
  const veld = useRef<HTMLDivElement>(null)
  const lijst = useRef<HTMLDivElement>(null)
  const [plek, zetPlek] = useState<{ links: number; boven?: number; onderkant?: number; breedte: number; hoogte: number } | null>(null)

  // Klik naast de lijst sluit ze, net als bij de andere keuzevelden.
  useEffect(() => {
    if (!open) return
    const buiten = (e: MouseEvent) => {
      const doel = e.target as Node
      if (wortel.current?.contains(doel) || lijst.current?.contains(doel)) return
      zetOpen(false)
    }
    document.addEventListener('mousedown', buiten)
    return () => document.removeEventListener('mousedown', buiten)
  }, [open])

  const { data: catalogus, isLoading } = useQuery({
    queryKey: ['artikel-keuzelijst'],
    queryFn: () => api.get<ArtikelKeuze[]>('/artikelen/keuzelijst'),
    staleTime: 10 * 60_000
  })
  const zoekterm = term.trim().toLowerCase()
  const treffers = useMemo(() => {
    if (!catalogus || zoekterm.length < 1) return [] as ArtikelKeuze[]
    const woorden = zoekterm.split(/\s+/)
    const uit: ArtikelKeuze[] = []
    let totaal = 0
    for (const a of catalogus) {
      const tekst = `${a.code} ${a.naam} ${a.merk ?? ''} ${a.categorie2 ?? ''}`.toLowerCase()
      if (woorden.every(w => tekst.includes(w))) { totaal++; if (uit.length < MAX_TREFFERS) uit.push(a) }
    }
    // Een code die exact begint met de zoekterm eerst.
    uit.sort((x, y) => Number(!x.code.toLowerCase().startsWith(zoekterm)) - Number(!y.code.toLowerCase().startsWith(zoekterm)))
    return Object.assign(uit, { totaal })
  }, [catalogus, zoekterm])
  const totaal = (treffers as ArtikelKeuze[] & { totaal?: number }).totaal ?? treffers.length
  // Extra keuzes onder de treffers: vrije tekst enkel zonder treffers, nieuw artikel altijd.
  const ruw = term.trim()
  const extra: { sleutel: string; tekst: string; doe: () => void }[] = [
    ...(onVrij && !treffers.length ? [{ sleutel: 'vrij', tekst: `Gebruik als vrije tekst: ${ruw}`, doe: () => { onVrij(ruw); zetOpen(false); zetTerm('') } }] : []),
    ...(onNieuw ? [{ sleutel: 'nieuw', tekst: `Nieuw artikel toevoegen: ${ruw}`, doe: () => { onNieuw(ruw); zetOpen(false); zetTerm('') } }] : [])
  ]
  useEffect(() => { zetActief(0) }, [zoekterm])

  // De lijst onder het veld plaatsen, of erboven als er onderaan te weinig plaats is.
  const toon = open && zoekterm.length >= 1
  useLayoutEffect(() => {
    if (!toon) return
    const meet = () => {
      const r = veld.current?.getBoundingClientRect()
      if (!r) return
      const onder = window.innerHeight - r.bottom - 12
      const boven = r.top - 12
      // Standaard onder het veld; enkel naar boven als er onder minder dan 200 px is en boven meer.
      // Naar boven hangt de lijst met haar onderkant aan het veld, zodat er geen gat is (Tom 10 dec, TS-05 L40).
      const naarBoven = onder < 200 && boven > onder
      const hoogte = Math.min(448, naarBoven ? boven : onder)
      // Lijst breder dan het zoekveld, zodat lange artikelnamen leesbaar zijn (Tom 8 dec).
      zetPlek({ links: r.left, breedte: Math.max(r.width, Math.min(760, window.innerWidth - r.left - 16)), hoogte,
        boven: naarBoven ? undefined : r.bottom + 4, onderkant: naarBoven ? window.innerHeight - r.top + 4 : undefined })
    }
    meet()
    window.addEventListener('scroll', meet, true)
    window.addEventListener('resize', meet)
    return () => { window.removeEventListener('scroll', meet, true); window.removeEventListener('resize', meet) }
  }, [toon])

  const kies = (a: ArtikelKeuze) => { onKies(a); zetOpen(false); zetTerm('') }

  if (waarde) {
    return (
      <div>
        <VeldLabel>{label}</VeldLabel>
        <div className="flex items-center gap-2 rounded-control border border-inkt/15 bg-vlak-surface px-3 py-2">
          <span className="font-mono text-xs text-inkt-muted">{waarde.code}</span>
          <span className="truncate text-sm text-inkt">{waarde.naam}</span>
          <button type="button" aria-label="Artikel loslaten" className="focusring ml-auto text-inkt-muted"
            onClick={() => { onKies(null); zetTerm('') }}>
            <X size={15} />
          </button>
        </div>
      </div>
    )
  }

  return (
    <div ref={wortel} className="relative">
      {label && <VeldLabel optioneel>{label}</VeldLabel>}
      <div ref={veld} className="relative">
        <Search size={15} className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-inkt-faint" />
        <input
          value={term}
          onChange={e => { zetTerm(e.target.value); zetOpen(true) }}
          onFocus={() => zetOpen(true)}
          onKeyDown={e => {
            const aantal = treffers.length + extra.length
            if (!toon || !aantal) return
            if (e.key === 'ArrowDown') { e.preventDefault(); zetActief(i => Math.min(i + 1, aantal - 1)) }
            if (e.key === 'ArrowUp') { e.preventDefault(); zetActief(i => Math.max(i - 1, 0)) }
            if (e.key === 'Enter') { e.preventDefault(); if (actief < treffers.length) kies(treffers[actief]); else extra[actief - treffers.length]?.doe() }
            if (e.key === 'Escape') zetOpen(false)
          }}
          placeholder="Zoek op naam, code of merk"
          className="focusring h-10 w-full rounded-control border border-inkt/15 bg-vlak-surface pl-9 pr-3 text-[15px] text-inkt placeholder:text-inkt-faint"
        />
      </div>
      {toon && plek && createPortal(
        <div ref={lijst} style={{ position: 'fixed', left: plek.links, top: plek.boven, bottom: plek.onderkant, width: plek.breedte, maxHeight: plek.hoogte }}
          className="z-50 overflow-y-auto rounded-control border border-inkt/15 bg-stone2-50 shadow-lg">
          {isLoading && <p className="px-3 py-2 text-sm text-inkt-muted">Catalogus laden…</p>}
          {!isLoading && !treffers.length && !extra.length && (
            <p className="px-3 py-2 text-sm text-inkt-muted">Niets gevonden. Typ gewoon een omschrijving.</p>
          )}
          {!isLoading && !treffers.length && extra.length > 0 && (
            <p className="px-3 py-2 text-sm text-inkt-muted">Geen artikel gevonden voor "{ruw}".</p>
          )}
          {treffers.map((a, i) => (
            <button key={a.id} type="button" onMouseEnter={() => zetActief(i)}
              className={`focusring flex w-full items-baseline gap-2 border-b border-inkt/[.06] px-3 py-2 text-left last:border-0 ${i === actief ? 'bg-vlak-surface' : ''}`}
              onMouseDown={e => e.preventDefault()}
              onClick={() => kies(a)}>
              <span className="font-mono text-xs text-inkt-muted">{a.code}</span>
              <span className="truncate text-sm text-inkt">{a.naam}</span>
              <span className="ml-auto whitespace-nowrap text-xs text-inkt-faint">
                {a.merk ?? a.categorie2 ?? ''}
              </span>
            </button>
          ))}
          {extra.map((x, j) => (
            <button key={x.sleutel} type="button" onMouseEnter={() => zetActief(treffers.length + j)}
              className={`focusring flex w-full items-center gap-2 border-t border-inkt/[.06] px-3 py-2 text-left text-sm font-semibold text-bronze-600 ${treffers.length + j === actief ? 'bg-vlak-surface' : ''}`}
              onMouseDown={e => e.preventDefault()} onClick={x.doe}>
              {x.sleutel === 'nieuw' ? '+ ' : ''}{x.tekst}
            </button>
          ))}
          {totaal > treffers.length && (
            <p className="px-3 py-1.5 text-xs text-inkt-faint">
              {totaal} treffers, de eerste {treffers.length} getoond. Verfijn je zoekterm.
            </p>
          )}
        </div>,
        document.body
      )}
    </div>
  )
}
