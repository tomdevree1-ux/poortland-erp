import { Pencil } from 'lucide-react'
import { useEffect, useState } from 'react'
import { useMutation, useQueryClient, type QueryClient } from '@tanstack/react-query'
import { useNavigate } from '@tanstack/react-router'
import { clsx } from 'clsx'
import { api } from '../lib/api'
import { persoon as volledigeNaam } from '../lib/formaat'
import { Invoer, Knop, Modaal, Paneel, PotloodKnop, Selecteer, Selectievak, Td, Th, VuilbakKnop } from '../ui'
import { BtwInvoer, vulAan } from '../Opzoeken'

// Gedeeld paneel voor contactpersonen, gebruikt op de klantfiche en de leadfiche
// (feedback 2026-08-06). Zelfde venster en velden op beide plaatsen; het basisPad
// bepaalt tegen welke fiche de API-aanroepen lopen. Een contactpersoon heeft een
// eigen klanttype (particulier of bedrijf) en kan aangeduid worden als ontvanger
// van de offerte: precies één persoon, of de hoofdcontact als niemand aangeduid is (TS-04 L20).

export interface ContactpersoonRij {
  id: string; naam: string; voornaam?: string; functie?: string; email?: string; telefoon?: string
  type?: string; bedrijfsnaam?: string; btwNummer?: string; ontvangtOfferte?: boolean
  taal?: string; opmerking?: string
  // Eigen klantfiche (Maak klant, 0101).
  eigenKlantId?: string | null
}

/* Wie ontvangt de offerte meteen tonen in de gegevens die al geladen zijn (lead of klant),
   zodat het vinkje in de kop en in de tabel zonder wachten wisselt (TS-04 L24). */
type MetPersonen = { contactpersonen?: ContactpersoonRij[] }
export function toonOntvangerMeteen(qc: QueryClient, basisPad: string, id: string | null) {
  const zet = (lijst?: ContactpersoonRij[]) => lijst?.map(c => ({ ...c, ontvangtOfferte: c.id === id }))
  const [, soort, sleutel] = basisPad.split('/')
  if (soort === 'leads') qc.setQueryData<MetPersonen>(['lead', sleutel], o => o && { ...o, contactpersonen: zet(o.contactpersonen) })
  if (soort === 'klanten') qc.setQueryData<{ klant?: MetPersonen }>(['klant', sleutel], o => o?.klant ? { ...o, klant: { ...o.klant, contactpersonen: zet(o.klant.contactpersonen) } } : o)
}

export const functiePresets = ['Tuinman', 'Architect', 'Elektricien', 'Concierge', 'Aannemer', 'Werfleider']

export function ContactpersonenPaneel({ basisPad, personen, onVervers, onFout, kop, alleenLezen, alleenVenster, openTeller, onAangemaakt }: {
  basisPad: string; personen: ContactpersoonRij[]; onVervers: () => void; onFout: (m: string) => void
  kop?: boolean
  // Read only, e.g. on a job in Werkbonnen: no window, no + Contactpersoon (Tom 10 dec, TS-09 L11).
  alleenLezen?: boolean
  // Only the add window, opened from outside each time openTeller goes up; onAangemaakt gets the new id (TS-06 L91).
  alleenVenster?: boolean; openTeller?: number; onAangemaakt?: (id: string) => void
}) {
  const [open, zetOpen] = useState(false)
  const qc = useQueryClient()
  // Ook de uitklapbare contactkop (klant-kop) volgt meteen (TS-06 L81).
  const klaar = () => { onVervers(); void qc.invalidateQueries({ queryKey: ['klant-kop'] }) }
  const [bewerkId, zetBewerkId] = useState<string>()
  const leeg = { type: 'particulier', naam: '', voornaam: '', functie: '', functieAnders: '',
    email: '', telefoon: '', bedrijfsnaam: '', btwNummer: '', ontvangtOfferte: false, taal: '', opmerking: '' }
  const [vorm, zetVorm] = useState(leeg)

  function openNieuw() { zetBewerkId(undefined); zetVorm(leeg); zetOpen(true) }
  useEffect(() => { if (openTeller) openNieuw() }, [openTeller]) // eslint-disable-line react-hooks/exhaustive-deps
  function openBewerk(p: ContactpersoonRij) {
    zetBewerkId(p.id)
    const preset = functiePresets.includes(p.functie ?? '') ? p.functie! : (p.functie ? 'Andere' : '')
    zetVorm({
      type: p.type ?? 'particulier', naam: p.naam, voornaam: p.voornaam ?? '', functie: preset,
      functieAnders: preset === 'Andere' ? (p.functie ?? '') : '',
      email: p.email ?? '', telefoon: p.telefoon ?? '',
      bedrijfsnaam: p.bedrijfsnaam ?? '', btwNummer: p.btwNummer ?? '',
      ontvangtOfferte: p.ontvangtOfferte ?? false, taal: p.taal ?? '', opmerking: p.opmerking ?? ''
    })
    zetOpen(true)
  }

  const bewaar = useMutation({
    mutationFn: () => {
      const body = {
        naam: vorm.naam, voornaam: vorm.voornaam || null,
        functie: (vorm.functie === 'Andere' ? vorm.functieAnders : vorm.functie) || null,
        email: vorm.email || null, telefoon: vorm.telefoon || null,
        type: vorm.type,
        bedrijfsnaam: vorm.type === 'bedrijf' ? (vorm.bedrijfsnaam || null) : null,
        btwNummer: vorm.type === 'bedrijf' ? (vorm.btwNummer || null) : null,
        ontvangtOfferte: vorm.ontvangtOfferte,
        taal: vorm.taal || null, opmerking: vorm.opmerking || null
      }
      return bewerkId
        ? api.patch(`${basisPad}/contactpersonen/${bewerkId}`, body)
        : api.post<{ id: string }>(`${basisPad}/contactpersonen`, body)
    },
    onSuccess: r => { klaar(); zetOpen(false); if (!bewerkId && r && (r as { id?: string }).id) onAangemaakt?.((r as { id: string }).id) },
    onError: f => onFout((f as Error).message)
  })
  const navigeer = useNavigate()
  // Maak klant (Tom 8 dec): eigen klantfiche, de persoon blijft contactpersoon.
  const maakKlant = useMutation({
    mutationFn: (id: string) => api.post<{ klantId: string }>(`${basisPad}/contactpersonen/${id}/maak-klant`, {}),
    onSuccess: r => { onVervers(); navigeer({ to: '/klanten/$klantId', params: { klantId: r.klantId } }) },
    onError: f => onFout((f as Error).message)
  })
  // Precies één ontvanger (TS-04 L20): null = de hoofdcontact.
  const zetOntvanger = useMutation({
    mutationFn: (contactpersoonId: string | null) => api.put(`${basisPad}/offerte-ontvanger`, { contactpersoonId }),
    // Meteen tonen, niet wachten op de server (Tom 10 dec, TS-04 L24); bij een fout herlaadt alles.
    onMutate: id => toonOntvangerMeteen(qc, basisPad, id),
    onSuccess: () => void qc.invalidateQueries({ queryKey: ['klant-kop'] }),
    onError: f => { onFout((f as Error).message); onVervers() }
  })
  const verwijder = useMutation({
    mutationFn: (id: string) => api.del(`${basisPad}/contactpersonen/${id}`),
    onSuccess: klaar, onError: f => onFout((f as Error).message)
  })

  const venster = (
    <>
      <Modaal open={open} titel={bewerkId ? 'Contactpersoon bewerken' : 'Contactpersoon toevoegen'}
        onSluit={() => zetOpen(false)}>
        <form className="space-y-4" onSubmit={e => { e.preventDefault(); bewaar.mutate() }}>
          <div className="flex gap-1 rounded-control border border-inkt/10 p-1">
            {(['particulier', 'bedrijf'] as const).map(t => (
              <button key={t} type="button" onClick={() => zetVorm({ ...vorm, type: t })}
                className={clsx('focusring flex-1 rounded-[6px] px-3 py-1.5 text-sm font-semibold transition',
                  vorm.type === t ? 'bg-bronze-500 text-forest-950' : 'text-inkt-muted hover:text-inkt')}>
                {t === 'particulier' ? 'Particulier' : 'Bedrijf'}
              </button>
            ))}
          </div>
          {vorm.type === 'bedrijf' && (
            <div className="grid grid-cols-2 gap-4">
              <Invoer label="Bedrijfsnaam" value={vorm.bedrijfsnaam} onChange={e => zetVorm({ ...vorm, bedrijfsnaam: e.target.value })} required />
              <BtwInvoer value={vorm.btwNummer} onChange={e => zetVorm({ ...vorm, btwNummer: e.target.value })} onGevonden={(r, o) => zetVorm(v => v && vulAan(v, r, o))} required />
            </div>
          )}
          <div className="grid grid-cols-2 gap-4">
            <Invoer label="Voornaam" value={vorm.voornaam} onChange={e => zetVorm({ ...vorm, voornaam: e.target.value })} required />
            <Invoer label="Naam" value={vorm.naam} onChange={e => zetVorm({ ...vorm, naam: e.target.value })} required />
          </div>
          <div className="grid grid-cols-2 gap-4">
            <Selecteer label="Functie" optioneel value={vorm.functie} onChange={e => zetVorm({ ...vorm, functie: e.target.value })}>
              <option value="">Geen functie</option>
              {functiePresets.map(f => <option key={f} value={f}>{f}</option>)}
              <option value="Andere">Andere…</option>
            </Selecteer>
            {vorm.functie === 'Andere' && (
              <Invoer label="Welke functie" value={vorm.functieAnders}
                onChange={e => zetVorm({ ...vorm, functieAnders: e.target.value })} required />
            )}
          </div>
          <div className="grid grid-cols-2 gap-4">
            <Invoer label="Mobiel" value={vorm.telefoon} onChange={e => zetVorm({ ...vorm, telefoon: e.target.value })} required />
            <Invoer label="Email" type="email" value={vorm.email} onChange={e => zetVorm({ ...vorm, email: e.target.value })} required />
          </div>
          {/* Taal en opmerking per contactpersoon (Poortland, migratie 0064). */}
          <div className="grid grid-cols-2 gap-4">
            <Selecteer label="Taal" optioneel value={vorm.taal} onChange={e => zetVorm({ ...vorm, taal: e.target.value })}>
              <option value="">Geen</option>
              <option value="nl">Nederlands</option>
              <option value="fr">Frans</option>
              <option value="en">Engels</option>
            </Selecteer>
            <Invoer label="Opmerking" optioneel value={vorm.opmerking} onChange={e => zetVorm({ ...vorm, opmerking: e.target.value })} />
          </div>
          <div className="rounded-control bg-vlak-raised p-3">
            <Selectievak checked={vorm.ontvangtOfferte} onChange={v => zetVorm({ ...vorm, ontvangtOfferte: v })}>
              Deze persoon ontvangt de offerte
            </Selectievak>
          </div>
          <div className="flex justify-end gap-2">
            <Knop type="button" variant="ghost" onClick={() => zetOpen(false)}>Annuleren</Knop>
            <Knop variant="primair" disabled={bewaar.isPending}>{bewaar.isPending ? 'Bezig…' : 'Bewaren'}</Knop>
          </div>
        </form>
      </Modaal>
    </>
  )
  // In de groene kop (TS-06 L82): enkel de knop + Contactpersoon en het venster.
  // De lijnen in de kop openen het venster om te bewerken (Tom 10 dec, TS-06 L83).
  if (alleenVenster) return venster
  if (kop && alleenLezen) return (
    personen.length === 0
      ? <p className="text-sm text-[#CFC6AD]">Geen contactpersonen</p>
      : <ul className="space-y-0.5 text-sm text-[#E7DFC9]">
        {personen.map(p => (
          <li key={p.id} className="flex flex-wrap items-center gap-x-2 gap-y-0.5 py-1">
            <span className="font-semibold">{[p.voornaam, p.naam].filter(Boolean).join(' ')}</span>
            {p.functie && <span className="text-[#CFC6AD]">{p.functie}</span>}
            {p.telefoon && <a href={`tel:${p.telefoon.replace(/[^\d+]/g, '')}`} className="hover:text-white hover:underline">{p.telefoon}</a>}
            {p.email && <span>{p.email}</span>}
          </li>
        ))}
      </ul>
  )
  if (kop) return (
    <>
      {personen.length === 0
        ? <p className="text-sm text-[#CFC6AD]">Geen contactpersonen</p>
        : <ul className="-mx-2 space-y-0.5 text-sm text-[#E7DFC9]">
          {personen.map(p => (
            <li key={p.id}>
              <button type="button" onClick={() => openBewerk(p)} title="Contactpersoon bewerken"
                className="group flex w-full flex-wrap items-center gap-x-2 gap-y-0.5 rounded-control px-2 py-1 text-left transition hover:bg-white/[.06]">
                <span className="font-semibold">{[p.voornaam, p.naam].filter(Boolean).join(' ')}</span>
                {p.functie && <span className="text-[#CFC6AD]">{p.functie}</span>}
                {p.telefoon && <span>{p.telefoon}</span>}
                {p.email ? <span>{p.email}</span> : <span className="text-[#E8A48A]">geen e-mail</span>}
                {p.ontvangtOfferte && <span className="rounded-chip bg-[#C9D3A4]/20 px-1.5 py-0.5 text-[11px] font-semibold text-[#C9D3A4]">Ontvangt offerte</span>}
                <Pencil size={13} aria-hidden="true" className="ml-auto text-[#CFC6AD] opacity-0 transition group-hover:opacity-100" />
              </button>
            </li>
          ))}
        </ul>}
      <button type="button" onClick={openNieuw}
        className="mt-2 rounded-control border border-dashed border-white/40 px-3 py-1 text-xs font-semibold text-[#E4D6B6] transition hover:border-white/70 hover:text-white">+ Contactpersoon</button>
      {venster}
    </>
  )
  return (
    <Paneel titel="Contactpersonen" actie={
      <Knop variant="secundair" className="h-8 px-3 text-xs" onClick={openNieuw}>Toevoegen</Knop>}>
      {personen.length === 0 ? (
        <p className="text-sm text-inkt-muted">
          Nog geen contactpersonen.
        </p>
      ) : (
        /* Alle personen onder elkaar in één oogopslag (Tom 10 dec, TS-04 L20): naam, functie,
           telefoon, e-mail en wie de offerte ontvangt. Het vinkje werkt als een keuzerondje. */
        <div className="overflow-x-auto">
          <table className="w-full border-separate border-spacing-0">
            <thead><tr><Th>Naam</Th><Th>Functie</Th><Th>Telefoon</Th><Th>E-mail</Th><Th>Opmerking</Th><Th midden>Ontvangt offerte</Th><Th /></tr></thead>
            <tbody>
              {personen.map(p => (
                <tr key={p.id}>
                  <Td>
                    <span className="font-semibold text-inkt">{volledigeNaam(p.voornaam, p.naam)}</span>
                    {p.type === 'bedrijf' && <span className="ml-2 rounded-chip bg-inkt/[.08] px-1.5 py-0.5 text-xs font-semibold text-inkt-muted">{p.bedrijfsnaam || 'Bedrijf'}</span>}
                  </Td>
                  <Td>{p.functie ? <span className="rounded-chip bg-bronze-500/15 px-1.5 py-0.5 text-xs font-semibold text-bronze-600">{p.functie}</span> : <span className="text-inkt-faint">—</span>}</Td>
                  <Td>{p.telefoon ? <a className="hover:text-bronze-600 hover:underline" href={`tel:${p.telefoon.replace(/\s/g, '')}`}>{p.telefoon}</a> : <span className="text-inkt-faint">—</span>}</Td>
                  <Td>{p.email ? <a className="hover:text-bronze-600 hover:underline" href={`mailto:${p.email}`}>{p.email}</a> : <span className="text-inkt-faint">—</span>}</Td>
                  {/* Opmerking in een eigen kolom; Ontvangt offerte schuift naast de acties (Tom 10 dec, TS-04 L31). */}
                  <Td className="max-w-72"><span className="line-clamp-2 text-sm text-inkt-muted" title={p.opmerking ?? undefined}>{p.opmerking || <span className="text-inkt-faint">—</span>}</span></Td>
                  <Td className="w-px whitespace-nowrap text-center">
                    <span className="inline-flex justify-center">
                      <Selectievak checked={!!p.ontvangtOfferte} onChange={aan => zetOntvanger.mutate(aan ? p.id : null)}>
                        <span className="sr-only">{volledigeNaam(p.voornaam, p.naam)} ontvangt de offerte</span>
                      </Selectievak>
                    </span>
                  </Td>
                  <Td className="whitespace-nowrap text-right">
                    <span className="inline-flex items-center gap-2">
                      {p.eigenKlantId ? (
                        <button type="button" className="focusring text-xs font-semibold text-bronze-600 hover:underline"
                          onClick={() => navigeer({ to: '/klanten/$klantId', params: { klantId: p.eigenKlantId! } })}>Klantfiche ↗</button>
                      ) : (
                        <Knop variant="secundair" className="h-7 px-2.5 text-xs" disabled={maakKlant.isPending}
                          onClick={() => maakKlant.mutate(p.id)}>Maak klant</Knop>
                      )}
                      <PotloodKnop label="Bewerken" onClick={() => openBewerk(p)} />
                      <VuilbakKnop onClick={() => verwijder.mutate(p.id)} />
                    </span>
                  </Td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}

      {venster}
    </Paneel>
  )
}
