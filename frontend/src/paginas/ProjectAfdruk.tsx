import { useQuery } from '@tanstack/react-query'
import { useParams, useSearch } from '@tanstack/react-router'
import { api } from '../lib/api'
import { datum, weergaveNaam } from '../lib/formaat'
import type { Klant } from '../lib/types'
import { ARTIKEL_STATUSSEN, OPDRACHT_STATUSSEN, RUBRIEKEN, behandelingTekst, type Projectregel } from './dossier/GlobaalOverzichtTab'

/* Afdrukvoorbeeld van een project (Tom 6 dec, TS-06 L26). Per gekozen subproject en
   werksoort (plaatsing, herstelling, onderhoud) een blok met de opdracht en de
   artikellijnen, met productfiche en status. Strak en zwart op wit, A4 staand. */

type Sub = { id: string; naam: string; locatie?: string | null; werfadres?: string | null }
type Bon = { id: string; type: string; plaatsingNummer?: number | null; subprojectId?: string | null; uitvoeringsdatum?: string | null }
type Kenmerk = { rubriek: string; subprojectId?: string | null; poorttype?: string | null }
type Samenstelling = { subprojecten: Sub[]; regels: (Projectregel & { werksoort?: string; leverancier?: string | null; commentaar?: string | null; notities?: string[] })[]; werkbonnen: Bon[]; kenmerken?: Kenmerk[] }
type ProjectData = {
  project: { id: string; nummer?: number; naam?: string; volgnummer?: number; werfadres: string; status: string; dossierId: string
    gevalideerdOp?: string | null; klant: Klant & { mobiel?: string | null } }
  opdrachtgever?: Klant | null
}

const WERKSOORT_TITEL: Record<string, string> = { plaatsing: 'Plaatsing', herstelling: 'Herstelling', onderhoud: 'Onderhoud' }
const STATUS_PROJECT: Record<string, string> = {
  concept: 'Concept', aangemaakt: 'Aangemaakt', inProductie: 'In productie', externeBehandeling: 'Externe behandeling',
  klaarVoorMontage: 'Klaar voor montage', gemonteerd: 'Gemonteerd', plaatsingPlannen: 'Plaatsing plannen', plaatsingGepland: 'Plaatsing gepland', geplaatst: 'Geplaatst', afgesloten: 'Afgesloten', geannuleerd: 'Geannuleerd'
}

export default function ProjectAfdruk() {
  const { projectId } = useParams({ strict: false }) as { projectId: string }
  const { sel = '' } = useSearch({ strict: false }) as { sel?: string }
  const keuzes = sel.split(',').filter(Boolean).map(k => { const [g, w] = k.split(':'); return { groep: g, werksoort: w } })
  const { data: p } = useQuery({ queryKey: ['dossier', projectId], queryFn: () => api.get<ProjectData>(`/projecten/${projectId}`) })
  const { data: s } = useQuery({ queryKey: ['samenstelling', projectId], queryFn: () => api.get<Samenstelling>(`/samenstelling/projecten/${projectId}`) })
  const { data: dossier } = useQuery({
    queryKey: ['dossier-shell', p?.project.dossierId],
    queryFn: () => api.get<{ dossier: { nummer: number } }>(`/dossiers/${p!.project.dossierId}`),
    enabled: !!p?.project.dossierId
  })
  if (!p || !s) return <div className="p-10 text-sm text-inkt-muted">Afdrukvoorbeeld laden…</div>

  const pr = p.project
  const k = pr.klant
  const og = p.opdrachtgever
  const vandaag = new Intl.DateTimeFormat('nl-BE', { day: '2-digit', month: 'long', year: 'numeric' }).format(new Date())
  const adres = (x: { straat?: string | null; postcode?: string | null; gemeente?: string | null }) =>
    [x.straat, [x.postcode, x.gemeente].filter(Boolean).join(' ')].filter(Boolean).join(', ')

  // Volgorde: Algemeen eerst, dan de subprojecten zoals op het scherm; binnen een groep plaatsing, herstelling, onderhoud.
  const groepen = [{ id: 'alg', naam: 'Volledig project' } as Sub, ...s.subprojecten]
  const blokken = groepen.flatMap(g => ['plaatsing', 'herstelling', 'onderhoud']
    .filter(w => keuzes.some(c => c.groep === g.id && c.werksoort === w))
    .map(w => ({ groep: g, werksoort: w })))

  return (
    <div className="min-h-screen bg-[#EDE8DE] print:bg-white">
      <style>{`
        @page { size: A4 portrait; margin: 14mm 14mm 16mm; }
        @media print { .blad { box-shadow: none !important; margin: 0 !important; padding: 0 !important; width: auto !important; } }
        .afdruk table { border-collapse: collapse; width: 100%; }
        .afdruk th { text-align: left; font-size: 9px; letter-spacing: .12em; text-transform: uppercase; color: #6B6557; font-weight: 700; padding: 5px 6px; border-bottom: 1px solid #1F1D19; }
        .afdruk td { font-size: 11px; padding: 5px 6px; border-bottom: 1px solid #E2DCCF; vertical-align: top; color: #1F1D19; }
        .afdruk .blok { break-inside: avoid-page; }
        .afdruk tr { break-inside: avoid; }
      `}</style>

      <div className="sticky top-0 z-10 flex items-center justify-between border-b border-inkt/10 bg-vlak-surface px-6 py-3 print:hidden">
        <span className="text-sm text-inkt-muted">Afdrukvoorbeeld · {blokken.length} {blokken.length === 1 ? 'onderdeel' : 'onderdelen'}</span>
        <div className="flex gap-2">
          <button type="button" onClick={() => window.close()} className="rounded-control px-3 py-1.5 text-sm font-semibold text-inkt-muted hover:text-inkt">Sluiten</button>
          <button type="button" onClick={() => window.print()} className="rounded-control bg-bronze-500 px-4 py-1.5 text-sm font-semibold text-white hover:bg-bronze-600">Afdrukken of pdf</button>
        </div>
      </div>

      <div className="blad afdruk mx-auto my-8 w-[210mm] bg-white px-[14mm] py-[14mm] text-[#1F1D19] shadow-lg">
        {/* Kop */}
        <header className="flex items-start justify-between border-b-2 border-[#1F1D19] pb-4">
          <div>
            <div className="text-[22px] font-semibold tracking-[0.32em]">POORTLAND</div>
            <div className="mt-0.5 text-[9px] tracking-[0.3em] text-[#6B6557]">POORTEN · AFSLUITINGEN · AUTOMATISATIE</div>
          </div>
          <div className="text-right text-[11px] leading-relaxed">
            <div className="text-[15px] font-semibold">Projectfiche</div>
            <div>Dossier {dossier?.dossier.nummer ?? '—'} · Project {pr.volgnummer ?? ''}{pr.naam && pr.naam !== `Project ${pr.volgnummer}` ? ` · ${pr.naam}` : ''}</div>
            <div className="text-[#6B6557]">Afgedrukt op {vandaag}</div>
          </div>
        </header>

        {/* Partijen */}
        <section className="grid grid-cols-3 gap-6 border-b border-[#E2DCCF] py-4 text-[11px] leading-relaxed">
          <div>
            <div className="mb-1 text-[9px] font-bold uppercase tracking-[0.14em] text-[#6B6557]">Eindklant</div>
            <div className="font-semibold">{weergaveNaam(k)}</div>
            {adres(k) && <div>{adres(k)}</div>}
            {k.telefoon && <div>{k.telefoon}</div>}
            {k.mobiel && <div>{k.mobiel}</div>}
            {k.email && <div>{k.email}</div>}
          </div>
          <div>
            <div className="mb-1 text-[9px] font-bold uppercase tracking-[0.14em] text-[#6B6557]">Adres van plaatsing</div>
            <div className="font-semibold">{pr.werfadres || adres(k) || '—'}</div>
            <div className="mt-2 mb-1 text-[9px] font-bold uppercase tracking-[0.14em] text-[#6B6557]">Status</div>
            <div>{STATUS_PROJECT[pr.status] ?? pr.status}{pr.gevalideerdOp ? ` · gevalideerd op ${datum(pr.gevalideerdOp)}` : ''}</div>
          </div>
          <div>
            <div className="mb-1 text-[9px] font-bold uppercase tracking-[0.14em] text-[#6B6557]">Opdrachtgever</div>
            {og ? (
              <>
                <div className="font-semibold">{weergaveNaam(og)}</div>
                {og.btwNummer && <div>Btw {og.btwNummer}</div>}
                {og.telefoon && <div>{og.telefoon}</div>}
                {og.email && <div>{og.email}</div>}
              </>
            ) : <div className="text-[#6B6557]">Geen, rechtstreeks met de eindklant</div>}
          </div>
        </section>

        {blokken.length === 0 && <p className="py-10 text-center text-sm text-[#6B6557]">Niets gekozen om af te drukken.</p>}

        {blokken.map(({ groep, werksoort }) => {
          const subId = groep.id === 'alg' ? null : groep.id
          const regels = s.regels.filter(r => (r.werksoort ?? 'plaatsing') === werksoort && (r.subprojectId ?? null) === subId)
          const opdracht = regels.filter(r => r.rubriek === 'opdracht')
          const bonnen = s.werkbonnen.filter(b => b.type === werksoort && (b.subprojectId ?? null) === subId)
          const gepland = bonnen.map(b => b.uitvoeringsdatum).filter(Boolean).sort().map(d => datum(d!))
          // Geen hekwerktype meer (Tom 7 dec); oude projecten tonen het nog als het ingevuld was.
          const poorttype = s.kenmerken?.find(x => x.rubriek === 'hekwerk' && (x.subprojectId ?? null) === subId)?.poorttype
          return (
            <section key={`${groep.id}-${werksoort}`} className="pt-6">
              <div className="mb-3 flex items-baseline justify-between border-b border-[#1F1D19] pb-1.5">
                <h2 className="text-[15px] font-semibold">{groep.naam} <span className="font-normal text-[#6B6557]">· {WERKSOORT_TITEL[werksoort]}</span></h2>
                <span className="text-[11px] text-[#6B6557]">{gepland.length ? `Gepland op ${gepland.join(', ')}` : 'Nog niet ingepland'}</span>
              </div>
              {(groep.locatie || groep.werfadres) && <p className="mb-3 text-[11px] text-[#6B6557]">{[groep.locatie, groep.werfadres].filter(Boolean).join(' · ')}</p>}

              {opdracht.length > 0 && (
                <div className="blok mb-4">
                  <h3 className="mb-1 text-[11px] font-bold uppercase tracking-[0.12em]">{werksoort === 'plaatsing' ? 'Opdracht' : WERKSOORT_TITEL[werksoort]}</h3>
                  <table>
                    <thead><tr><th style={{ width: '14%' }}>Status</th><th>Omschrijving</th></tr></thead>
                    <tbody>{opdracht.map(r => (
                      <tr key={r.id}>
                        <td>{OPDRACHT_STATUSSEN.find(x => x.code === r.status)?.label ?? '—'}</td>
                        <td>{r.omschrijving}</td>
                      </tr>
                    ))}</tbody>
                  </table>
                </div>
              )}

              {RUBRIEKEN.filter(rb => rb.sleutel !== 'opdracht').map(rb => {
                const lijst = regels.filter(r => r.rubriek === rb.sleutel)
                if (lijst.length === 0) return null
                return (
                  <div key={rb.sleutel} className="blok mb-4">
                    <h3 className="mb-1 text-[11px] font-bold uppercase tracking-[0.12em]">
                      {rb.titel}{rb.sleutel === 'hekwerk' && poorttype ? <span className="font-normal normal-case tracking-normal text-[#6B6557]"> · type {poorttype}</span> : null}
                    </h3>
                    <table>
                      <thead><tr>
                        <th style={{ width: '11%' }}>Code</th><th style={{ width: '7%', textAlign: 'right' }}>Aantal</th>
                        <th style={{ width: '34%' }}>Omschrijving</th><th>Productfiche</th><th style={{ width: '13%' }}>Status</th>
                      </tr></thead>
                      <tbody>{lijst.map(r => {
                        const fiche = [behandelingTekst(r), r.leverancier ? `Leverancier ${r.leverancier}` : null].filter(Boolean).join(' · ')
                        return (
                          <tr key={r.id}>
                            <td className="font-mono">{r.artikelCode ?? ''}</td>
                            <td style={{ textAlign: 'right' }}>{r.aantal}</td>
                            <td>{r.omschrijving}{[r.commentaar, ...(r.notities ?? [])].filter(Boolean).map((t, i) => <div key={i} className="mt-0.5 italic text-[#6B6557]">{t}</div>)}</td>
                            <td>{fiche || '—'}</td>
                            <td>{ARTIKEL_STATUSSEN.find(x => x.code === r.status)?.label ?? '—'}</td>
                          </tr>
                        )
                      })}</tbody>
                    </table>
                  </div>
                )
              })}

              {regels.length === 0 && <p className="mb-4 text-[11px] text-[#6B6557]">Geen lijnen.</p>}

              {/* Ruimte voor de uitvoerder: opmerkingen en handtekeningen. */}
              <div className="blok mt-2 grid grid-cols-3 gap-4 text-[10px] text-[#6B6557]">
                <div className="col-span-3 h-14 rounded-[4px] border border-[#D6CFBF] p-2">Opmerkingen</div>
                <div className="h-14 rounded-[4px] border border-[#D6CFBF] p-2">Uitgevoerd door</div>
                <div className="h-14 rounded-[4px] border border-[#D6CFBF] p-2">Datum</div>
                <div className="h-14 rounded-[4px] border border-[#D6CFBF] p-2">Handtekening klant</div>
              </div>
            </section>
          )
        })}

        <footer className="mt-8 border-t border-[#E2DCCF] pt-2 text-[9px] text-[#6B6557]">
          Poortland · projectfiche dossier {dossier?.dossier.nummer ?? '—'}, project {pr.volgnummer ?? ''}
        </footer>
      </div>
    </div>
  )
}
