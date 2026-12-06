import { useState } from 'react'
import { keepPreviousData, useQuery } from '@tanstack/react-query'
import { useNavigate } from '@tanstack/react-router'
import { api } from '../lib/api'
import { useZoekterm } from '../lib/zoek'
import { euro, leeg, weergaveNaam } from '../lib/formaat'
import type { ProjectRij } from '../lib/types'
import { Badge, Invoer, LegeStaat, PaginaKop, Th, Td, rijKlik } from '../ui'

// Eén rij per dossier (Tom 6 dec): een klant heeft één dossier, de projecten
// staan erin. De volgorde van de server (nieuwste of beste zoektreffer eerst) blijft.
function perDossier(projecten: ProjectRij[]) {
  const groepen = new Map<string, ProjectRij[]>()
  for (const p of projecten) {
    const sleutel = p.dossierId ?? p.klant.id
    groepen.set(sleutel, [...(groepen.get(sleutel) ?? []), p])
  }
  return [...groepen.entries()].map(([sleutel, lijst]) => ({
    sleutel, projecten: [...lijst].sort((x, y) => (x.volgnummer ?? 0) - (y.volgnummer ?? 0))
  }))
}

export default function Dossiers() {
  const navigeer = useNavigate()
  const { invoer, zetInvoer, term } = useZoekterm()
  const { data: projecten, isFetching } = useQuery({
    queryKey: ['projecten', term],
    queryFn: () => api.get<ProjectRij[]>(`/projecten?${new URLSearchParams(term ? { zoek: term } : {})}`),
    placeholderData: keepPreviousData
  })
  return (
    <>
      <PaginaKop eyebrow="Operations · overzicht" titel="Dossiers" />
      <div className="mb-4 flex gap-3">
        <Invoer placeholder="Zoek dossier, nummer, klant of adres…" value={invoer} onChange={e => zetInvoer(e.target.value)} className="flex-1" />
        {isFetching && term && <span className="self-center text-xs text-inkt-faint">zoeken…</span>}
      </div>
      {projecten && projecten.length === 0 ? (
        term
          ? <p className="mt-4 text-sm text-inkt-muted">Geen resultaten voor "{term}".</p>
          : <LegeStaat titel="Nog geen dossiers" tekst="Maak een dossier vanaf een lead, of laat een offerte tekenen, en het eerste dossier verschijnt hier." />
      ) : (
        <table className="w-full border-separate border-spacing-0">
          <thead><tr>
            <Th>Nr</Th><Th>Klant</Th><Th>Adres</Th><Th>Telefoon</Th><Th>Status</Th><Th rechts>Waarde</Th>
          </tr></thead>
          <tbody>
            {perDossier(projecten ?? []).map(({ sleutel, projecten: lijst }) => {
              const eerste = lijst[0]
              const open = (id: string) => navigeer({ to: '/dossiers/$projectId', params: { projectId: id } })
              const waarde = lijst.reduce((som, p) => som + (p.offerteWaarde ?? 0), 0)
              const adres = lijst.map(p => p.werfadres).find(a => a?.trim())
              return (
                <tr key={sleutel} className={rijKlik} onClick={() => open(eerste.id)}>
                  <Td className="cijfers font-semibold text-bronze-600">{eerste.dossierNummer ?? '—'}</Td>
                  <Td>
                    <div className="font-semibold">{weergaveNaam(eerste.klant)}</div>
                    {lijst.length > 1 && (
                      <div className="mt-1 flex flex-wrap gap-1.5">
                        {lijst.map(p => (
                          <button key={p.id} type="button"
                            onClick={e => { e.stopPropagation(); open(p.id) }}
                            className="focusring rounded-chip border border-inkt/15 px-2 py-0.5 text-xs text-inkt-muted hover:border-bronze-500 hover:text-bronze-600">
                            {p.naam || `Project ${p.volgnummer ?? ''}`}</button>
                        ))}
                      </div>
                    )}
                  </Td>
                  <Td className="text-inkt-muted">{leeg(adres)}</Td>
                  <Td className="whitespace-nowrap text-inkt-muted">{leeg(eerste.klant.telefoon)}</Td>
                  <Td><Badge status={eerste.status} /></Td>
                  <Td rechts>{lijst.some(p => p.offerteWaarde != null) ? euro(waarde) : euro(undefined)}</Td>
                </tr>
              )
            })}
          </tbody>
        </table>
      )}
    </>
  )
}
