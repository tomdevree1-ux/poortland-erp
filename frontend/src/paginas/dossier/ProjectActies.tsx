import { useRef, useState } from 'react'
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { MoreHorizontal } from 'lucide-react'
import { clsx } from 'clsx'
import { api } from '../../lib/api'
import { Knop, Melding, Modaal, Selectievak, Zwevend } from '../../ui'

/* Project valideren, ontgrendelen en afdrukken (Tom 6 dec, TS-06 L26).
   Een project start als Concept. Valideren zet het op Aangemaakt, vergrendelt de
   inhoud en zet de bonnen (LSB) klaar. Ontgrendelen zet de inhoud weer open; daarna
   valideer je opnieuw. Afdrukken opent een wizard met vinkjes per subproject. */

type ProjectRef = { id: string; naam: string }

export function ValideerVenster({ project, onSluit, onKlaar }: {
  project: ProjectRef | null; onSluit: () => void; onKlaar?: () => void
}) {
  const qc = useQueryClient()
  const [fout, zetFout] = useState<string>()
  const doe = useMutation({
    mutationFn: () => api.post<{ nieuweBonnen: number; nieuweLijnen: number }>(`/projecten/${project!.id}/valideren`, {}),
    onSuccess: () => { qc.invalidateQueries(); onKlaar?.(); onSluit() },
    onError: f => zetFout((f as Error).message)
  })
  return (
    <Modaal open={!!project} titel="Project valideren" onSluit={() => { zetFout(undefined); onSluit() }}>
      {fout && <div className="mb-3"><Melding soort="fout">{fout}</Melding></div>}
      <p className="text-sm leading-relaxed text-inkt-body">
        Ben je zeker dat je <span className="font-semibold text-inkt">{project?.naam}</span> wil valideren?
      </p>
      <ul className="mt-3 space-y-1 text-sm text-inkt-muted">
        <li>• Het project gaat van Concept naar Aangemaakt.</li>
        <li>• Subprojecten, lijnen, productfiches, naam, werfadres en opdrachtgever worden vergrendeld.</li>
        <li>• De bonnen (LSB) voor plaatsing, herstelling en onderhoud worden klaargezet.</li>
      </ul>
      <div className="mt-5 flex justify-end gap-2">
        <Knop variant="ghost" onClick={onSluit}>Annuleren</Knop>
        <Knop variant="primair" disabled={doe.isPending} onClick={() => doe.mutate()}>{doe.isPending ? 'Bezig…' : 'Bevestigen'}</Knop>
      </div>
    </Modaal>
  )
}

export function OntgrendelVenster({ project, onSluit }: { project: ProjectRef | null; onSluit: () => void }) {
  const qc = useQueryClient()
  const [fout, zetFout] = useState<string>()
  const doe = useMutation({
    mutationFn: () => api.post(`/projecten/${project!.id}/ontgrendelen`, {}),
    onSuccess: () => { qc.invalidateQueries(); onSluit() },
    onError: f => zetFout((f as Error).message)
  })
  return (
    <Modaal open={!!project} titel="Project ontgrendelen" onSluit={() => { zetFout(undefined); onSluit() }}>
      {fout && <div className="mb-3"><Melding soort="fout">{fout}</Melding></div>}
      <p className="text-sm leading-relaxed text-inkt-body">
        Wil je <span className="font-semibold text-inkt">{project?.naam}</span> ontgrendelen om iets te wijzigen?
        Valideer het daarna opnieuw, zodat de bonnen bijgewerkt worden.
      </p>
      <div className="mt-5 flex justify-end gap-2">
        <Knop variant="ghost" onClick={onSluit}>Annuleren</Knop>
        <Knop variant="primair" disabled={doe.isPending} onClick={() => doe.mutate()}>{doe.isPending ? 'Bezig…' : 'Ontgrendelen'}</Knop>
      </div>
    </Modaal>
  )
}

// De drie puntjes naast een project: Valideren of Ontgrendelen, en Afdrukken.
// Verwijderen enkel voor de beheerder (Tom 7 Dec), met een bevestiging; onVerwijderd kiest waarheen.
export function ProjectMenu({ project, vergrendeld, magVerwijderen, onVerwijderd }: {
  project: ProjectRef; vergrendeld: boolean; magVerwijderen?: boolean; onVerwijderd?: () => void
}) {
  const [open, zetOpen] = useState(false)
  const [venster, zetVenster] = useState<null | 'valideer' | 'ontgrendel' | 'afdruk' | 'verwijder'>(null)
  const anker = useRef<HTMLButtonElement>(null)
  const item = 'flex w-full items-center px-3 py-2 text-left text-sm text-inkt-body hover:bg-bronze-500/10'
  return (
    <>
      <button ref={anker} type="button" aria-label="Acties voor dit project" title="Acties" onClick={() => zetOpen(!open)}
        onBlur={e => { if (!(e.relatedTarget as Element | null)?.closest?.('[data-zwevend]')) zetOpen(false) }}
        className="focusring flex h-8 w-8 flex-none items-center justify-center rounded-control text-inkt-muted hover:bg-inkt/[.06] hover:text-inkt">
        <MoreHorizontal size={16} />
      </button>
      <Zwevend anker={anker} open={open} uitlijning="rechts" breedte={180}>
        {/* Geen Valideren meer in dit menu (Tom 7 dec): herstelling en onderhoud worden aangemaakt
            met Aanmaken; de plaatsing valideer je in de planning. Ontgrendelen blijft. */}
        {vergrendeld && <button type="button" className={item} onClick={() => { zetOpen(false); zetVenster('ontgrendel') }}>Ontgrendelen</button>}
        <button type="button" className={item} onClick={() => { zetOpen(false); zetVenster('afdruk') }}>Afdrukken</button>
        {magVerwijderen && <button type="button" className={clsx(item, 'border-t border-inkt/[.07] text-corten-600 hover:bg-corten-500/10')}
          onClick={() => { zetOpen(false); zetVenster('verwijder') }}>Verwijderen</button>}
      </Zwevend>
      <VerwijderVenster project={venster === 'verwijder' ? project : null} onSluit={() => zetVenster(null)}
        onVerwijderd={() => { zetVenster(null); onVerwijderd?.() }} />
      <ValideerVenster project={venster === 'valideer' ? project : null} onSluit={() => zetVenster(null)} />
      <OntgrendelVenster project={venster === 'ontgrendel' ? project : null} onSluit={() => zetVenster(null)} />
      <AfdrukWizard project={venster === 'afdruk' ? project : null} onSluit={() => zetVenster(null)} />
    </>
  )
}

function VerwijderVenster({ project, onSluit, onVerwijderd }: { project: ProjectRef | null; onSluit: () => void; onVerwijderd: () => void }) {
  const qc = useQueryClient()
  const [fout, zetFout] = useState<string>()
  const doe = useMutation({
    mutationFn: () => api.del(`/projecten/${project!.id}`),
    onSuccess: () => { zetFout(undefined); qc.invalidateQueries(); onVerwijderd() },
    onError: f => zetFout((f as Error).message)
  })
  return (
    <Modaal open={!!project} titel="Project verwijderen" onSluit={() => { zetFout(undefined); onSluit() }}>
      <p className="text-sm text-inkt-body">
        Ben je zeker dat je <span className="font-semibold text-inkt">{project?.naam}</span> wil verwijderen? Het project
        verdwijnt uit het dossier, met zijn subprojecten en lijnen. Een project met een order, een getekende bon of een
        factuurvoorstel kan niet verwijderd worden.
      </p>
      {fout && <div className="mt-3"><Melding soort="fout">{fout}</Melding></div>}
      <div className="mt-5 flex justify-end gap-2">
        <Knop variant="ghost" onClick={onSluit}>Annuleren</Knop>
        <Knop variant="destructief" disabled={doe.isPending} onClick={() => doe.mutate()}>{doe.isPending ? 'Bezig…' : 'Verwijderen'}</Knop>
      </div>
    </Modaal>
  )
}

const WERKSOORTEN = [
  { sleutel: 'plaatsing', titel: 'Plaatsing' },
  { sleutel: 'herstelling', titel: 'Herstelling' },
  { sleutel: 'onderhoud', titel: 'Onderhoud' }
] as const

// Wizard: per subproject (en Algemeen voor lijnen zonder subproject) vink je aan of je
// de plaatsing, de herstelling en het onderhoud wil afdrukken. Enkel wat lijnen heeft.
export function AfdrukWizard({ project, onSluit }: { project: ProjectRef | null; onSluit: () => void }) {
  const { data } = useQuery({
    queryKey: ['samenstelling', project?.id],
    queryFn: () => api.get<{ subprojecten: { id: string; naam: string }[]; regels: { subprojectId?: string | null; werksoort?: string }[] }>(`/samenstelling/projecten/${project!.id}`),
    enabled: !!project
  })
  const [gekozen, zetGekozen] = useState<Set<string>>(new Set())
  const groepen = [
    { id: 'alg', naam: 'Volledig project' }, // Tom 7 dec: label Volledig project
    ...(data?.subprojecten ?? [])
  ].map(g => ({
    ...g,
    soorten: WERKSOORTEN.filter(w => (data?.regels ?? []).some(r =>
      (r.werksoort ?? 'plaatsing') === w.sleutel && ((r.subprojectId ?? null) === (g.id === 'alg' ? null : g.id))))
  })).filter(g => g.soorten.length > 0)
  const sleutel = (g: string, w: string) => `${g}:${w}`
  const zet = (k: string, aan: boolean) => { const n = new Set(gekozen); if (aan) n.add(k); else n.delete(k); zetGekozen(n) }
  const alles = groepen.flatMap(g => g.soorten.map(w => sleutel(g.id, w.sleutel)))
  const open = () => {
    window.open(`/afdruk/${project!.id}?sel=${encodeURIComponent([...gekozen].join(','))}`, '_blank')
    onSluit()
  }
  return (
    <Modaal open={!!project} titel="Project afdrukken" onSluit={() => { zetGekozen(new Set()); onSluit() }}>
      {!data ? <p className="text-sm text-inkt-muted">Laden…</p>
        : groepen.length === 0 ? <p className="text-sm text-inkt-muted">Dit project heeft nog geen lijnen om af te drukken.</p>
        : (
          <div className="space-y-4">
            <div className="flex justify-end">
              <button type="button" className="text-xs font-semibold text-bronze-600 hover:underline"
                onClick={() => zetGekozen(gekozen.size === alles.length ? new Set() : new Set(alles))}>
                {gekozen.size === alles.length ? 'Niets aanvinken' : 'Alles aanvinken'}</button>
            </div>
            {groepen.map(g => (
              <section key={g.id} className="rounded-card border border-inkt/10 p-4">
                <Selectievak checked={g.soorten.every(w => gekozen.has(sleutel(g.id, w.sleutel)))}
                  onChange={aan => { const n = new Set(gekozen); g.soorten.forEach(w => aan ? n.add(sleutel(g.id, w.sleutel)) : n.delete(sleutel(g.id, w.sleutel))); zetGekozen(n) }}>
                  <span className="font-semibold text-inkt">{g.naam}</span>
                </Selectievak>
                <div className="mt-2 flex flex-wrap gap-x-6 gap-y-2 pl-7">
                  {g.soorten.map(w => (
                    <Selectievak key={w.sleutel} checked={gekozen.has(sleutel(g.id, w.sleutel))} onChange={aan => zet(sleutel(g.id, w.sleutel), aan)}>
                      {w.titel}
                    </Selectievak>
                  ))}
                </div>
              </section>
            ))}
          </div>
        )}
      <div className="mt-5 flex justify-end gap-2">
        <Knop variant="ghost" onClick={onSluit}>Annuleren</Knop>
        <Knop variant="primair" disabled={gekozen.size === 0} onClick={open}>Afdrukvoorbeeld</Knop>
      </div>
    </Modaal>
  )
}
