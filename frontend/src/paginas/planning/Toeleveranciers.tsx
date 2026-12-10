import { useState } from 'react'
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { api } from '../../lib/api'
import { Invoer, Knop, Melding, Modaal, PotloodKnop, Selecteer, Selectievak } from '../../ui'
import { BtwInvoer } from '../../Opzoeken'

/* Toeleveranciers (Tom 8 dec, 0103): verzinkerijen voor de voorbehandeling en lakkerijen voor
   het lakwerk. Per lijn te kiezen in de productfiche; Jef beheert de lijst in de planning
   (knop Toeleveranciers) of via Beheren naast het veld in de productfiche. */

export type Toeleverancier = {
  id: string; soort: 'verzinkerij' | 'lakkerij'; naam: string; adres?: string | null
  telefoon?: string | null; email?: string | null; btwNummer?: string | null; isActief: boolean
}

export function useToeleveranciers() {
  return useQuery({ queryKey: ['toeleveranciers'], queryFn: () => api.get<Toeleverancier[]>('/toeleveranciers'), staleTime: 60_000 })
}

// Keuzelijst per soort. Een vroeger vrij ingegeven naam blijft zichtbaar als eigen optie.
export function ToeleverancierKeuze({ soort, waarde, onKies, onBeheer }: {
  soort: Toeleverancier['soort']; waarde: string; onKies: (naam: string) => void; onBeheer: () => void
}) {
  const { data } = useToeleveranciers()
  const lijst = (data ?? []).filter(t => t.soort === soort && (t.isActief || t.naam === waarde))
  const onbekend = waarde && !lijst.some(t => t.naam === waarde)
  return (
    <div className="space-y-1">
      <Selecteer value={waarde} onChange={e => onKies(e.target.value)}>
        <option value="">Kies</option>
        {onbekend && <option value={waarde}>{waarde}</option>}
        {lijst.map(t => <option key={t.id} value={t.naam}>{t.naam}</option>)}
      </Selecteer>
      <button type="button" onClick={onBeheer} className="text-xs font-semibold text-bronze-600 hover:underline">
        {soort === 'verzinkerij' ? 'Verzinkerijen beheren' : 'Lakkerijen beheren'}</button>
    </div>
  )
}

type Vorm = { id?: string; soort: Toeleverancier['soort']; naam: string; adres: string; telefoon: string; email: string; btwNummer: string; isActief: boolean }
const leeg = (soort: Toeleverancier['soort']): Vorm => ({ soort, naam: '', adres: '', telefoon: '', email: '', btwNummer: '', isActief: true })

export function ToeleveranciersBeheer({ open, onSluit, soort: begin }: { open: boolean; onSluit: () => void; soort?: Toeleverancier['soort'] }) {
  const qc = useQueryClient()
  const { data } = useToeleveranciers()
  const [vorm, zetVorm] = useState<Vorm | null>(null)
  const [fout, zetFout] = useState<string>()
  const bewaar = useMutation({
    mutationFn: (v: Vorm) => {
      const body = { soort: v.soort, naam: v.naam, adres: v.adres || null, telefoon: v.telefoon || null, email: v.email || null, btwNummer: v.btwNummer || null, isActief: v.isActief }
      return v.id ? api.put(`/toeleveranciers/${v.id}`, body) : api.post('/toeleveranciers', body)
    },
    onSuccess: () => { zetVorm(null); zetFout(undefined); qc.invalidateQueries({ queryKey: ['toeleveranciers'] }) },
    onError: f => zetFout((f as Error).message)
  })
  const groepen: { soort: Toeleverancier['soort']; titel: string }[] = [
    { soort: 'verzinkerij', titel: 'Verzinkerijen' }, { soort: 'lakkerij', titel: 'Lakkerijen' }
  ]
  const sluit = () => { zetVorm(null); zetFout(undefined); onSluit() }
  return (
    <Modaal open={open} titel="Toeleveranciers" breed onSluit={sluit}>
      <div className="space-y-5">
        {fout && <Melding soort="fout" onSluit={() => zetFout(undefined)}>{fout}</Melding>}
        {(begin ? [...groepen].sort(a => (a.soort === begin ? -1 : 1)) : groepen).map(g => (
          <section key={g.soort}>
            <div className="mb-2 flex items-center justify-between">
              <h3 className="text-sm font-semibold text-inkt">{g.titel}</h3>
              <Knop type="button" variant="secundair" className="h-8 px-3 text-xs" onClick={() => zetVorm(leeg(g.soort))}>Toevoegen</Knop>
            </div>
            <ul className="space-y-1.5 text-sm">
              {(data ?? []).filter(t => t.soort === g.soort).map(t => (
                <li key={t.id} className="flex items-start justify-between gap-3 rounded-control border border-inkt/[.07] bg-vlak-surface px-3 py-2">
                  <div className="min-w-0">
                    <div className="font-semibold text-inkt">{t.naam}{!t.isActief && <span className="ml-2 text-xs font-normal text-inkt-faint">niet actief</span>}</div>
                    <div className="text-inkt-muted">{[t.adres, t.telefoon, t.email, t.btwNummer].filter(Boolean).join(' · ') || '—'}</div>
                  </div>
                  <PotloodKnop label="Wijzigen" onClick={() => zetVorm({ id: t.id, soort: t.soort, naam: t.naam, adres: t.adres ?? '', telefoon: t.telefoon ?? '',
                    email: t.email ?? '', btwNummer: t.btwNummer ?? '', isActief: t.isActief })} />
                </li>
              ))}
            </ul>
            {vorm && vorm.soort === g.soort && (
              <form className="mt-3 grid grid-cols-2 gap-3 rounded-card bg-[#F3EEE4] p-4" onSubmit={e => { e.preventDefault(); bewaar.mutate(vorm) }}>
                <Invoer label="Naam" required maxLength={120} value={vorm.naam} onChange={e => zetVorm({ ...vorm, naam: e.target.value })} />
                <Invoer label="Adres" optioneel maxLength={200} value={vorm.adres} onChange={e => zetVorm({ ...vorm, adres: e.target.value })} />
                <Invoer label="Telefoon" optioneel maxLength={40} value={vorm.telefoon} onChange={e => zetVorm({ ...vorm, telefoon: e.target.value })} />
                <Invoer label="E-mail" optioneel type="email" maxLength={200} value={vorm.email} onChange={e => zetVorm({ ...vorm, email: e.target.value })} />
                <BtwInvoer optioneel maxLength={30} value={vorm.btwNummer} onChange={e => zetVorm({ ...vorm, btwNummer: e.target.value })} onGevonden={(r, o) => zetVorm(v => v && {
                  ...v, naam: r.naam && (o || !v.naam.trim()) ? r.naam : v.naam,
                  adres: r.straat && (o || !v.adres.trim()) ? [r.straat, [r.postcode, r.gemeente].filter(Boolean).join(' ')].filter(Boolean).join(', ') : v.adres })} />
                <div className="flex items-end pb-2">
                  <Selectievak checked={vorm.isActief} onChange={v => zetVorm({ ...vorm, isActief: v })}>Actief</Selectievak>
                </div>
                <div className="col-span-2 flex justify-end gap-2">
                  <Knop type="button" variant="ghost" onClick={() => zetVorm(null)}>Annuleren</Knop>
                  <Knop type="submit" variant="primair" disabled={bewaar.isPending}>Opslaan</Knop>
                </div>
              </form>
            )}
          </section>
        ))}
      </div>
    </Modaal>
  )
}
