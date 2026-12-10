import { useEffect, useMemo, useState } from 'react'
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { api } from './lib/api'
import { meldVeldFout } from './lib/veldfout'
import { Invoer, Knop, Modaal, Selecteer } from './ui'
import type { ArtikelKeuze } from './ArtikelKiezer'

/* Nieuw artikel vanuit de artikelzoeker (Tom 9 dec, 0104). Eerst de controle op dubbels: tot vijf
   gelijkaardige bestaande artikels met "Dit bedoel ik". Daarna de velden van Artikel. Wie geen
   beheerder is, maakt een artikel dat de beheerder nog nakijkt (Na te kijken in Artikelen).
   Codes van Poortland gaan 1 op 1, zonder eigen voorvoegsel; Code later geeft NIEUW-<nummer>.
   De artikellijst blijft de enige bron: de lijn verwijst naar het artikel. */

type Filters = { categorieen: { c1: string; c2?: string | null }[] }
const RUBRIEK_CATEGORIE: Record<string, string> = {
  hekwerk: 'hek', automatisering: 'auto', accessoires: 'acc', afsluitingen: 'afs'
}

export function magArtikelMaken(rollen: string[]) {
  return rollen.some(r => ['beheerder', 'verkoop', 'planning'].includes(r))
}

export function useMagArtikelMaken() {
  const { data } = useQuery({ queryKey: ['mij'], queryFn: () => api.get<{ rollen: string[] }>('/medewerkers/mij'), staleTime: 5 * 60 * 1000 })
  return magArtikelMaken(data?.rollen ?? [])
}

export default function NieuwArtikel({ open, naam: beginNaam, omschrijving: beginOmschrijving, rubriek, onKlaar, onSluit }: {
  open: boolean; naam: string; omschrijving?: string; rubriek?: string
  onKlaar: (a: ArtikelKeuze) => void; onSluit: () => void
}) {
  const qc = useQueryClient()
  const leeg = () => ({ code: '', naam: beginNaam, omschrijving: beginOmschrijving ?? '', eenheid: 'stuk', basisprijs: '', btwDefault: 'p21',
    categorie1: '', categorie2: '', merk: '', model: '', type: '', stdMaten: '', leverancier: '', leverancierNummer: '' })
  const [vorm, zetVorm] = useState(leeg)
  const [fout, zetFout] = useState<{ tekst: string }>()
  useEffect(() => { if (open) { zetVorm(leeg()); zetFout(undefined) } }, [open]) // eslint-disable-line react-hooks/exhaustive-deps

  const { data: catalogus } = useQuery({ queryKey: ['artikel-keuzelijst'], queryFn: () => api.get<ArtikelKeuze[]>('/artikelen/keuzelijst'), staleTime: 10 * 60_000, enabled: open })
  const { data: filters } = useQuery({ queryKey: ['artikel-filters'], queryFn: () => api.get<Filters>('/artikelen/filters'), enabled: open })
  const cat1Lijst = useMemo(() => [...new Set((filters?.categorieen ?? []).map(c => c.c1))], [filters])
  const cat2Lijst = useMemo(() => [...new Set((filters?.categorieen ?? []).filter(c => !vorm.categorie1 || c.c1 === vorm.categorie1).map(c => c.c2).filter(Boolean) as string[])], [filters, vorm.categorie1])
  // Categorie voorstellen volgens de rubriek waarin je zit.
  useEffect(() => {
    if (!open || vorm.categorie1 || !rubriek) return
    const sleutel = RUBRIEK_CATEGORIE[rubriek]
    const gevonden = sleutel && cat1Lijst.find(c => c.toLowerCase().startsWith(sleutel))
    if (gevonden) zetVorm(v => ({ ...v, categorie1: gevonden }))
  }, [open, rubriek, cat1Lijst]) // eslint-disable-line react-hooks/exhaustive-deps

  // Gelijkaardige artikels: elk woord van de naam of de code telt als treffer, de beste vijf.
  const dubbels = useMemo(() => {
    const woorden = `${vorm.naam} ${vorm.code}`.toLowerCase().split(/\s+/).filter(w => w.length >= 3)
    if (!catalogus || !woorden.length) return []
    return catalogus.map(a => {
      const tekst = `${a.code} ${a.naam} ${a.merk ?? ''}`.toLowerCase()
      return { a, score: woorden.filter(w => tekst.includes(w)).length + (vorm.code && a.code.toLowerCase() === vorm.code.trim().toLowerCase() ? 5 : 0) }
    }).filter(x => x.score > 0).sort((x, y) => y.score - x.score).slice(0, 5).map(x => x.a)
  }, [catalogus, vorm.naam, vorm.code])

  const bewaar = useMutation({
    mutationFn: (codeLater: boolean) => api.post<ArtikelKeuze & { teControleren: boolean }>('/artikelen', {
      code: codeLater ? '' : vorm.code.trim(), naam: vorm.naam.trim(), omschrijving: vorm.omschrijving.trim(),
      eenheid: vorm.eenheid, basisprijs: Number((vorm.basisprijs || '0').replace(',', '.')) || 0, btwDefault: vorm.btwDefault, isActief: true,
      categorie1: vorm.categorie1 || null, categorie2: vorm.categorie2 || null, leverancier: vorm.leverancier || null,
      leverancierNummer: vorm.leverancierNummer || null, merk: vorm.merk || null, model: vorm.model || null,
      type: vorm.type || null, stdMaten: vorm.stdMaten || null, codeLater
    }),
    onSuccess: a => {
      qc.invalidateQueries({ queryKey: ['artikel-keuzelijst'] })
      onKlaar({ id: a.id, code: a.code, naam: a.naam, eenheid: a.eenheid, merk: a.merk, categorie2: a.categorie2,
        basisprijs: a.basisprijs, btwDefault: a.btwDefault, prijsOntbreekt: a.prijsOntbreekt })
    },
    // Een fout bij een veld zet lib/api.ts zelf onder dat veld (met buzz); de rest tonen we bovenaan.
    onError: f => { const m = (f as Error).message; if (m) zetFout({ tekst: m }) }
  })
  const bewaarMet = (codeLater: boolean) => {
    if (!vorm.naam.trim()) return void meldVeldFout('artikel-naam', 'Geef het artikel een naam.')
    if (!codeLater && !vorm.code.trim()) return void meldVeldFout('artikel-code', 'Vul de code van Poortland in of kies Code later.')
    zetFout(undefined); bewaar.mutate(codeLater)
  }
  const tekst = (k: keyof ReturnType<typeof leeg>, label: string, extra?: { verplicht?: boolean; veld?: string; max?: number }) => (
    <Invoer label={label} optioneel={!extra?.verplicht} data-veld={extra?.veld} maxLength={extra?.max ?? 120} value={vorm[k]}
      onChange={e => zetVorm({ ...vorm, [k]: e.target.value })} />
  )

  return (
    <Modaal open={open} titel="Nieuw artikel" extraBreed donkereKop onSluit={onSluit}>
      <form className="space-y-5 px-6 py-5" onSubmit={e => { e.preventDefault(); bewaarMet(false) }}>
        {dubbels.length > 0 && (
          <section className="rounded-card bg-[#F3EEE4] p-4">
            <h3 className="mb-2 text-sm font-semibold text-bronze-600">Bestaat het al? Gelijkaardige artikels</h3>
            <ul className="space-y-1 text-sm">
              {dubbels.map(a => (
                <li key={a.id} className="flex items-center gap-3">
                  <span className="w-20 flex-none font-mono text-xs text-inkt-muted">{a.code}</span>
                  <span className="min-w-0 flex-1 truncate text-inkt">{a.naam}</span>
                  <button type="button" onClick={() => onKlaar(a)} className="text-xs font-semibold text-bronze-600 hover:underline">Dit bedoel ik</button>
                </li>
              ))}
            </ul>
          </section>
        )}
        {fout && <p className="text-sm text-corten-600">{fout.tekst}</p>}
        <div className="grid gap-3 sm:grid-cols-3">
          <div className="sm:col-span-2">{tekst('naam', 'Naam', { verplicht: true, veld: 'artikel-naam', max: 200 })}</div>
          {tekst('code', 'Code van Poortland', { verplicht: true, veld: 'artikel-code', max: 40 })}
        </div>
        {tekst('omschrijving', 'Omschrijving', { max: 300 })}
        <div className="grid gap-3 sm:grid-cols-3">
          <Selecteer label="Eenheid" value={vorm.eenheid} onChange={e => zetVorm({ ...vorm, eenheid: e.target.value })}>
            <option value="stuk">stuk</option>
            <option value="lopende_meter">per meter</option>
            <option value="vierkante_meter">per m²</option>
          </Selecteer>
          <Invoer label="Prijs" optioneel inputMode="decimal" placeholder="Leeg = prijs ontbreekt" data-veld="artikel-prijs"
            value={vorm.basisprijs} onChange={e => zetVorm({ ...vorm, basisprijs: e.target.value })} />
          <Selecteer label="Btw" value={vorm.btwDefault} onChange={e => zetVorm({ ...vorm, btwDefault: e.target.value })}>
            <option value="p21">21 procent</option>
            <option value="p6">6 procent</option>
            <option value="p0">0 procent</option>
          </Selecteer>
        </div>
        <div className="grid gap-3 sm:grid-cols-2">
          <Selecteer label="Categorie 1" value={vorm.categorie1} onChange={e => zetVorm({ ...vorm, categorie1: e.target.value, categorie2: '' })}>
            <option value="">Kies</option>
            {cat1Lijst.map(c => <option key={c} value={c}>{c}</option>)}
          </Selecteer>
          <Selecteer label="Categorie 2" value={vorm.categorie2} onChange={e => zetVorm({ ...vorm, categorie2: e.target.value })}>
            <option value="">Kies</option>
            {cat2Lijst.map(c => <option key={c} value={c}>{c}</option>)}
          </Selecteer>
        </div>
        <div className="grid gap-3 sm:grid-cols-4">
          {tekst('merk', 'Merk')}{tekst('model', 'Model')}{tekst('type', 'Type')}{tekst('stdMaten', 'Standaardmaten')}
        </div>
        <div className="grid gap-3 sm:grid-cols-2">
          {tekst('leverancier', 'Leverancier')}{tekst('leverancierNummer', 'Artikelnummer leverancier')}
        </div>
        <p className="text-xs text-inkt-muted">Het artikel komt in de artikellijst en is meteen bruikbaar. Maakt iemand anders dan de beheerder het aan, of kies je Code later, dan staat het in Artikelen bij Na te kijken.</p>
        <div className="flex flex-wrap justify-end gap-2">
          <Knop type="button" variant="ghost" onClick={onSluit}>Annuleren</Knop>
          <Knop type="button" variant="secundair" disabled={bewaar.isPending} onClick={() => bewaarMet(true)}>Code later</Knop>
          <Knop type="submit" variant="primair" disabled={bewaar.isPending}>{bewaar.isPending ? 'Bezig…' : 'Artikel toevoegen'}</Knop>
        </div>
      </form>
    </Modaal>
  )
}
