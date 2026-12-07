import { useEffect, useRef, useState } from 'react'
import { createPortal } from 'react-dom'
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { MessageSquare, Send } from 'lucide-react'
import { clsx } from 'clsx'
import { api } from '../../lib/api'
import { Knop, Melding, Modaal } from '../../ui'

/* Notities per lijn (Tom 7 dec, TS-06 L37, migratie 0076): een ballonnetje achter de lijn
   opent een journaal met tijdstip en auteur. Notities worden enkel bijgeschreven, niet
   gewijzigd. Het venster hangt aan de body (portal), zodat geen paneel het afknipt. */

type Notitie = { id: string; tekst: string; aangemaaktOp: string; auteur: string; vanMij: boolean }

const tijdstip = (iso: string) => new Intl.DateTimeFormat('nl-BE', {
  day: '2-digit', month: 'short', year: 'numeric', hour: '2-digit', minute: '2-digit'
}).format(new Date(iso))

export function NotitieKnop({ regelId, titel, aantal = 0 }: { regelId: string; titel: string; aantal?: number }) {
  const [open, zetOpen] = useState(false)
  return (
    <>
      <button type="button" onClick={e => { e.stopPropagation(); zetOpen(true) }}
        title={aantal ? `${aantal} notitie${aantal === 1 ? '' : 's'}` : 'Notitie toevoegen'}
        aria-label={aantal ? `Notities (${aantal})` : 'Notitie toevoegen'}
        className={clsx('focusring relative flex h-7 w-7 flex-none items-center justify-center rounded-control transition hover:bg-bronze-500/10',
          aantal ? 'text-bronze-600' : 'text-inkt-faint hover:text-bronze-600')}>
        <MessageSquare size={15} strokeWidth={1.8} fill={aantal ? 'currentColor' : 'none'} fillOpacity={aantal ? 0.15 : 0} />
        {aantal > 0 && (
          <span className="absolute -right-0.5 -top-0.5 flex h-3.5 min-w-3.5 items-center justify-center rounded-full bg-bronze-500 px-1 text-[9px] font-bold text-stone2-50">
            {aantal}</span>
        )}
      </button>
      {open && createPortal(
        <div data-notities>
          <NotitieVenster regelId={regelId} titel={titel} onSluit={() => zetOpen(false)} />
        </div>, document.body)}
    </>
  )
}

function NotitieVenster({ regelId, titel, onSluit }: { regelId: string; titel: string; onSluit: () => void }) {
  const qc = useQueryClient()
  const [tekst, zetTekst] = useState('')
  const [fout, zetFout] = useState<string>()
  const lijstRef = useRef<HTMLOListElement>(null)
  const { data: notities } = useQuery({
    queryKey: ['notities', regelId],
    queryFn: () => api.get<Notitie[]>(`/samenstelling/regels/${regelId}/notities`)
  })
  // Altijd de jongste notitie in beeld.
  useEffect(() => { lijstRef.current?.scrollTo({ top: lijstRef.current.scrollHeight }) }, [notities])
  const bewaar = useMutation({
    mutationFn: () => api.post(`/samenstelling/regels/${regelId}/notities`, { tekst }),
    onSuccess: () => {
      zetTekst(''); zetFout(undefined)
      qc.invalidateQueries({ queryKey: ['notities', regelId] })
      qc.invalidateQueries({ queryKey: ['samenstelling'] })
    },
    onError: f => zetFout((f as Error).message)
  })
  const verstuur = () => { if (tekst.trim() && !bewaar.isPending) bewaar.mutate() }

  return (
    <Modaal open titel={titel} breed onSluit={onSluit}>
      <div className="flex flex-col gap-4">
        <ol ref={lijstRef} className="max-h-[55vh] min-h-[200px] space-y-3 overflow-y-auto rounded-card bg-vlak-raised p-4">
          {!notities ? <li className="text-sm text-inkt-muted">Laden…</li>
            : notities.length === 0 ? <li className="py-8 text-center text-sm text-inkt-muted">Nog geen notities bij deze lijn.</li>
            : notities.map(n => (
              <li key={n.id} className={clsx('flex flex-col', n.vanMij ? 'items-end' : 'items-start')}>
                <div className={clsx('max-w-[80%] whitespace-pre-wrap rounded-2xl px-4 py-2.5 text-sm leading-relaxed text-inkt',
                  n.vanMij ? 'rounded-br-md bg-bronze-500/15' : 'rounded-bl-md border border-inkt/10 bg-white')}>
                  {n.tekst}
                </div>
                <span className="mt-1 px-1 text-xs text-inkt-muted">{n.auteur} · {tijdstip(n.aangemaaktOp)}</span>
              </li>
            ))}
        </ol>
        <div>
          <textarea value={tekst} onChange={e => zetTekst(e.target.value)} rows={3} autoFocus
            placeholder="Typ een notitie. Enter verstuurt, Shift+Enter voor een nieuwe regel."
            aria-label="Nieuwe notitie"
            onKeyDown={e => { if (e.key === 'Enter' && !e.shiftKey) { e.preventDefault(); verstuur() } }}
            className="focusring w-full resize-y rounded-control border border-inkt/15 bg-white px-3 py-2 text-sm" />
          {fout && <div className="mt-2"><Melding soort="fout">{fout}</Melding></div>}
          <div className="mt-3 flex justify-end gap-2">
            <Knop type="button" variant="ghost" onClick={onSluit}>Sluiten</Knop>
            <Knop type="button" variant="primair" disabled={!tekst.trim() || bewaar.isPending} onClick={verstuur}>
              <span className="flex items-center gap-1.5"><Send size={14} /> {bewaar.isPending ? 'Bezig…' : 'Toevoegen'}</span>
            </Knop>
          </div>
        </div>
      </div>
    </Modaal>
  )
}
