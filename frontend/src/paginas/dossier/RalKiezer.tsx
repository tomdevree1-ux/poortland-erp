import { useEffect, useRef, useState } from 'react'
import { useQuery } from '@tanstack/react-query'
import { clsx } from 'clsx'
import { api } from '../../lib/api'
import { Zwevend } from '../../ui'
import { RAL_KLEUREN, type RalKleur } from './ral'

/* RAL-kiezer (Tom 6 dec): alle RAL Classic kleuren met staal en naam. Typ een code of
   naam en klik aan. De vaakst gekozen codes (over alle dossiers) staan bovenaan. */
export function RalKiezer({ waarde, onKies }: { waarde: string; onKies: (code: string) => void }) {
  const [term, zetTerm] = useState('')
  const [open, zetOpen] = useState(false)
  const veld = useRef<HTMLDivElement>(null)
  const paneel = useRef<HTMLDivElement>(null)
  const { data: populair } = useQuery({
    queryKey: ['ral-populair'], queryFn: () => api.get<{ code: string; aantal: number }[]>('/samenstelling/ral-populair'),
    staleTime: 5 * 60_000
  })
  useEffect(() => {
    if (!open) return
    const buiten = (e: MouseEvent) => {
      const d = e.target as Node
      if (veld.current?.contains(d) || paneel.current?.contains(d)) return
      zetOpen(false)
    }
    document.addEventListener('mousedown', buiten)
    return () => document.removeEventListener('mousedown', buiten)
  }, [open])
  const gekozen = RAL_KLEUREN.find(k => k.code === waarde)
  const t = term.trim().toLowerCase().replace(/^ral\s*/, '')
  const populairCodes = (populair ?? []).map(p => p.code)
  const treffers = RAL_KLEUREN.filter(k => !t || k.code.startsWith(t) || k.naam.toLowerCase().includes(t) || k.en.toLowerCase().includes(t))
  const bovenaan = populairCodes.map(c => treffers.find(k => k.code === c)).filter((k): k is RalKleur => !!k)
  const rest = treffers.filter(k => !populairCodes.includes(k.code))
  const kies = (k: RalKleur) => { onKies(k.code); zetTerm(''); zetOpen(false) }
  const rij = (k: RalKleur) => (
    <button key={k.code} type="button" onClick={() => kies(k)}
      className={clsx('flex w-full items-center gap-3 px-3 py-1.5 text-left text-sm hover:bg-bronze-500/10', k.code === waarde && 'font-semibold text-bronze-600')}>
      <span className="h-5 w-8 flex-none rounded-[4px] border border-inkt/15" style={{ background: k.hex }} />
      <span className="cijfers w-20 flex-none">RAL {k.code}</span>
      <span className="whitespace-nowrap text-inkt-muted">{k.naam}</span>
    </button>
  )
  return (
    <div ref={veld} className="relative">
      <div className="flex h-10 items-center gap-2 rounded-control border border-inkt/15 bg-vlak-surface px-3">
        {gekozen && !open && <span className="h-5 w-8 flex-none rounded-[4px] border border-inkt/15" style={{ background: gekozen.hex }} />}
        <input value={open ? term : (waarde ? `RAL ${waarde}${gekozen ? ` · ${gekozen.naam}` : ''}` : '')}
          onFocus={() => { zetOpen(true); zetTerm('') }} onChange={e => { zetTerm(e.target.value); zetOpen(true) }}
          onKeyDown={e => { if (e.key === 'Enter') { e.preventDefault(); const k = bovenaan[0] ?? rest[0]; if (k) kies(k) } if (e.key === 'Escape') zetOpen(false) }}
          placeholder="Zoek op code of naam" className="h-full w-full bg-transparent text-[15px] text-inkt outline-none placeholder:text-inkt-faint" />
        {waarde && <button type="button" aria-label="RAL-code wissen" onClick={() => onKies('')} className="text-inkt-muted hover:text-inkt">×</button>}
      </div>
      <Zwevend anker={veld} open={open} paneel={paneel} maxHoogte={360} minBreedte={420}>
        {bovenaan.length > 0 && <>
          <div className="px-3 pb-1 pt-2 text-[11px] font-bold uppercase tracking-[0.1em] text-bronze-600">Vaak gekozen</div>
          {bovenaan.map(rij)}
          <div className="mx-3 my-1 border-t border-inkt/10" />
        </>}
        {rest.map(rij)}
        {treffers.length === 0 && <p className="px-3 py-2 text-sm text-inkt-muted">Geen RAL-kleur gevonden.</p>}
      </Zwevend>
    </div>
  )
}
