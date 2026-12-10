import { useState } from 'react'
import { clsx } from 'clsx'
import { ChevronDown } from 'lucide-react'

/* Everything the portal sent to the client (Tom 10 dec, TS-04 L33): one line per mail with
   subject, date and time and status; a click shows who got it and the full text. Used on the
   lead and in the Communicatie tab of the dossier. */
export type CommunicatieRij = {
  id: string; onderwerp: string; verzondenOp: string; status: string | number
  inhoud?: string | null; kanaal?: string | null
}

// Automatic appointment mails carry a technical prefix used to avoid sending twice.
const schoon = (o: string) => o.replace(/^afspraak(bevestiging|reminder):[0-9a-f-]+\s*/i, '')
const tijdstip = (iso: string) => new Date(iso).toLocaleString('nl-BE',
  { day: '2-digit', month: 'short', year: 'numeric', hour: '2-digit', minute: '2-digit' })
const statusTekst = (s: string | number) => {
  const v = String(s).toLowerCase()
  return v === 'mislukt' || v === '2' ? 'Mislukt' : v === 'gelogd' || v === '0' ? 'Gelogd' : 'Verzonden'
}

export default function CommunicatieLijst({ items, leeg }: { items: CommunicatieRij[]; leeg: string }) {
  const [open, zetOpen] = useState<string | null>(null)
  if (items.length === 0) return <p className="text-sm text-inkt-muted">{leeg}</p>
  return (
    <ul className="divide-y divide-inkt/[.06] text-sm">
      {items.map(c => {
        const isOpen = open === c.id
        const st = statusTekst(c.status)
        return (
          <li key={c.id}>
            <button type="button" onClick={() => zetOpen(isOpen ? null : c.id)} aria-expanded={isOpen}
              className="focusring flex w-full items-center gap-3 rounded-control px-1 py-2 text-left hover:bg-bronze-500/[.05]">
              <span className="min-w-0 flex-1 truncate font-medium text-inkt">{schoon(c.onderwerp)}</span>
              <span className={clsx('rounded-chip px-1.5 text-[11px] font-semibold',
                st === 'Mislukt' ? 'bg-corten-500/10 text-corten-600' : st === 'Gelogd' ? 'bg-inkt/[.06] text-inkt-muted' : 'bg-bronze-500/10 text-bronze-600')}>{st}</span>
              <span className="whitespace-nowrap text-inkt-muted">{tijdstip(c.verzondenOp)}</span>
              {c.inhoud && <ChevronDown size={15} className={clsx('flex-none text-inkt-muted transition', isOpen && 'rotate-180')} />}
            </button>
            {isOpen && c.inhoud && (
              <pre className="mb-2 whitespace-pre-wrap rounded-control bg-vlak-sunken px-3 py-2 font-sans text-[13px] leading-relaxed text-inkt-body">{c.inhoud}</pre>
            )}
          </li>
        )
      })}
    </ul>
  )
}
