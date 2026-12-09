import { forwardRef, useEffect, useImperativeHandle, useRef, useState, type ReactNode } from 'react'
import { useQuery, useQueryClient } from '@tanstack/react-query'
import { Plus, Trash2 } from 'lucide-react'
import { api } from '../../lib/api'
import type { Offerte } from '../../lib/types'
import { Invoer, Knop, meldVeldFout, Modaal, Paneel } from '../../ui'
import {
  TyperingVelden, typeringBody, typeringTekst, materiaalTekst, matenTekst, doorzichtTekst, type Typering
} from '../dossier/Typering'

/* Projectgegevens op de offerte (Tom 8 dec, TS-05 L19, migratie 0094).
   Hangt de offerte aan een lead, dan bestaat het project nog niet: hoofdproject en
   subprojecten worden op de offerte zelf bewaard en vullen het project in zodra er een
   dossier van komt (handmatig of bij akkoord). Hangt de offerte al aan een project, dan
   toont en bewerkt dit blok het project zelf: één bron van waarheid.
   Elk (sub)project kan weg (Tom 8 dec). Haal je het hoofdproject weg, dan kies je welk
   subproject het hoofdproject wordt. In een dossier gebeurt het verwijderen pas bij Opslaan. */

type Item = Typering & { id?: string; sleutel?: string | null; hoofd: boolean; naam: string }
// Groep voor de offertelijnen: null is het hoofdproject, anders de sleutel van het subproject (0095).
export type Groep = { sleutel: string | null; naam: string }
type Bron = Typering & { naam?: string | null; locatie?: string | null; werfadres?: string | null; soort?: string | null; type?: string | null }
type Samenstelling = { typering?: Bron; subprojecten: (Bron & { id: string; naam: string })[] }

export type VoorstelHandle = {
  // Body voor de offerte (lead): het voorstel als lijst, of undefined als het via het project gaat.
  body: () => unknown[] | undefined
  // Controle voor Opslaan: zet een melding onder elk subproject zonder naam. False als er iets ontbreekt.
  controleer: () => boolean
  // Project: wijzigingen naar het project schrijven (na Opslaan van de offerte).
  bewaarProject: () => Promise<void>
}

const typVan = (b?: Bron | null): Typering => ({
  model: b?.model ?? null, kleur: b?.kleur ?? null, algemeneInfo: b?.algemeneInfo ?? null, algemeneInfoVrij: b?.algemeneInfoVrij ?? null,
  product: b?.product ?? null, productType: b?.productType ?? null, ralCode: b?.ralCode ?? null, lakklasse: b?.lakklasse ?? null,
  materiaal: b?.materiaal ?? null, breedteMm: b?.breedteMm ?? null, hoogteMm: b?.hoogteMm ?? null, diepteMm: b?.diepteMm ?? null,
  doorzichtigheid: b?.doorzichtigheid ?? null, aanvulling: b?.aanvulling ?? null, glansgraad: b?.glansgraad ?? null
})

function uitOfferte(o: Offerte): Item[] {
  let lijst: Item[] = []
  try {
    const ruw = (o as Offerte & { projectvoorstel?: string | null }).projectvoorstel
    lijst = ruw ? (JSON.parse(ruw) as Item[]).map(i => ({ ...i, naam: i.naam ?? '', sleutel: i.hoofd ? null : i.sleutel ?? null })) : []
  } catch { lijst = [] }
  if (!lijst.some(i => i.hoofd)) lijst = [{ hoofd: true, naam: '' }, ...lijst]
  return lijst.sort((a, b) => Number(b.hoofd) - Number(a.hoofd))
}

function uitProject(s: Samenstelling): Item[] {
  return [
    { hoofd: true, naam: s.typering?.naam ?? '', ...typVan(s.typering) },
    ...s.subprojecten.map(sp => ({ id: sp.id, sleutel: sp.id, hoofd: false, naam: sp.naam, ...typVan(sp) }))
  ]
}

function samenvatting(i: Item) {
  return [typeringTekst(i, null), materiaalTekst(i.materiaal), matenTekst(i), i.aanvulling, doorzichtTekst(i.doorzichtigheid)]
    .filter(Boolean).join(' · ')
}

// Zonder kader: de offerte zet project en offertelijnen samen in één blok (Tom 8 dec).
function Kader({ titel, zonderKader, children }: { titel: string; zonderKader?: boolean; children: React.ReactNode }) {
  return zonderKader
    ? <section>{children}</section>
    : <Paneel titel={titel}>{children}</Paneel>
}

const ProjectvoorstelPaneel = forwardRef<VoorstelHandle, { offerte: Offerte; bewerkbaar: boolean; onGroepen?: (g: Groep[]) => void; zonderKader?: boolean
  // Per (sub)project de offertelijnen onder zijn gegevens, in dezelfde kaart (Tom 8 dec).
  lijnen?: (g: Groep) => ReactNode
  // Een (sub)project gaat weg: de editor verwijdert de lijnen van groep weg en zet de lijnen van
  // het nieuwe hoofdproject (vroeger subproject nieuwHoofd) op het hoofdproject.
  onGroepWeg?: (weg: string | null, nieuwHoofd?: string | null) => void
  aantalLijnen?: (sleutel: string | null) => number }>(function ProjectvoorstelPaneel({ offerte, bewerkbaar, onGroepen, zonderKader, lijnen, onGroepWeg, aantalLijnen }, ref) {
  const qc = useQueryClient()
  // Een offerte met eigen projecten (0097) bewerkt haar voorstel, ook al hangt ze aan een dossier.
  const projectId = offerte.eigenProjecten ? null : offerte.projectId ?? null
  const { data: samenstelling } = useQuery({
    queryKey: ['samenstelling', projectId],
    queryFn: () => api.get<Samenstelling>(`/samenstelling/projecten/${projectId}`),
    enabled: !!projectId
  })
  const bron = projectId ? (samenstelling ? uitProject(samenstelling) : null) : uitOfferte(offerte)
  const bronSleutel = JSON.stringify(bron)
  const [items, zetItems] = useState<Item[]>(bron ?? [])
  // Bestaande subprojecten van het dossier die bij Opslaan weg moeten.
  const [weg, zetWeg] = useState<string[]>([])
  const [vraag, zetVraag] = useState<{ k: number; kies?: number } | null>(null)
  const geladen = useRef(!!bron)
  // Buiten de bewerkmodus volgt het blok altijd de bron. Een nieuwe offerte in een dossier opent
  // meteen in bewerkmodus terwijl het project nog laadt: dan het project overnemen zodra het er
  // is, anders ontbrak het hoofdproject en bleven enkel nieuwe subprojecten over (Tom 8 dec).
  useEffect(() => {
    if (!bron) return
    if (!bewerkbaar || !geladen.current) { zetItems(bron); zetWeg([]); geladen.current = true }
  }, [bronSleutel, bewerkbaar]) // eslint-disable-line react-hooks/exhaustive-deps
  // De offertelijnen groeperen per (sub)project: geef de groepen door aan de editor.
  const groepSleutel = JSON.stringify(items.map(i => [i.sleutel ?? null, i.naam]))
  useEffect(() => {
    onGroepen?.(items.map((i, k) => ({
      sleutel: i.hoofd ? null : i.sleutel ?? null,
      naam: i.hoofd ? (i.naam.trim() || 'Hoofdproject') : (i.naam.trim() || `Subproject ${k}`)
    })).filter((g, k) => k === 0 || g.sleutel !== null))
  }, [groepSleutel]) // eslint-disable-line react-hooks/exhaustive-deps

  useImperativeHandle(ref, () => ({
    controleer: () => {
      let goed = true
      items.forEach((i, k) => {
        if (!i.hoofd && !i.naam.trim()) { if (goed) meldVeldFout(`voorstel-${k}-naam`, 'Geef dit subproject een naam, bijvoorbeeld poort oprit.'); goed = false }
      })
      return goed
    },
    body: () => projectId ? undefined : items.map(i => ({ hoofd: i.hoofd, naam: i.naam.trim() || null, sleutel: i.hoofd ? null : i.sleutel ?? null, ...typeringBody(i) })),
    bewaarProject: async () => {
      if (!projectId || !samenstelling) return
      const oud = uitProject(samenstelling)
      const zelfde = (a?: Item, b?: Item) => !!a && !!b && JSON.stringify({ n: a.naam, ...typeringBody(a) }) === JSON.stringify({ n: b.naam, ...typeringBody(b) })
      const hoofd = items.find(i => i.hoofd)
      const t = samenstelling.typering
      if (hoofd && !zelfde(hoofd, oud.find(i => i.hoofd)))
        await api.patch(`/samenstelling/projecten/${projectId}/typering`, {
          naam: hoofd.naam.trim() || t?.naam || null, locatie: t?.locatie ?? null, werfadres: t?.werfadres ?? null, soort: t?.soort ?? null, type: t?.type ?? null,
          ...typeringBody(hoofd)
        })
      for (const sub of items.filter(i => !i.hoofd)) {
        if (!sub.naam.trim()) continue
        const vorig = samenstelling.subprojecten.find(s => s.id === sub.id)
        if (vorig) {
          if (zelfde(sub, oud.find(i => i.id === sub.id))) continue
          await api.patch(`/samenstelling/subprojecten/${sub.id}`, {
            naam: sub.naam.trim(), locatie: vorig.locatie ?? null, werfadres: vorig.werfadres ?? null, soort: vorig.soort ?? 'poort', type: vorig.type ?? null,
            vleugels: null, ...typeringBody(sub)
          })
        } else {
          await api.post(`/samenstelling/projecten/${projectId}/subprojecten`, {
            id: sub.sleutel ?? null, naam: sub.naam.trim(), locatie: null, werfadres: null, soort: sub.product === 'overkapping' ? 'overkapping' : 'poort', type: null, vleugels: null, ...typeringBody(sub)
          })
        }
      }
      // Weggehaalde subprojecten pas nu verwijderen, na het overzetten van hun gegevens (Tom 8 dec).
      for (const id of weg) await api.del(`/samenstelling/subprojecten/${id}`)
      zetWeg([])
      qc.invalidateQueries({ queryKey: ['samenstelling', projectId] })
    }
  }), [items, projectId, samenstelling, weg]) // eslint-disable-line react-hooks/exhaustive-deps

  const zet = (i: number, deel: Partial<Item>) => zetItems(lijst => lijst.map((x, j) => j === i ? { ...x, ...deel } : x))
  const titel = projectId ? 'Project' : 'Project (voorstel)'
  const groepVan = (i: Item, k: number): Groep => ({
    sleutel: i.hoofd ? null : i.sleutel ?? null,
    naam: i.hoofd ? (i.naam.trim() || 'Hoofdproject') : (i.naam.trim() || `Subproject ${k}`)
  })

  if (!bewerkbaar) {
    return (
      <Kader titel={titel} zonderKader={zonderKader}>
        <div className="space-y-4">
          {items.map((i, k) => {
            const g = groepVan(i, k)
            const inhoud = lijnen?.(g)
            if (!i.hoofd && !inhoud && !samenvatting(i)) return null
            return (
              <div key={i.id ?? i.sleutel ?? k} className="rounded-card border border-inkt/10 p-4">
                <div className="flex flex-wrap items-baseline justify-between gap-2">
                  <h4 className="text-sm font-semibold text-inkt">{i.hoofd ? (i.naam ? `Hoofdproject · ${i.naam}` : 'Hoofdproject') : i.naam}</h4>
                  <span className="text-sm text-inkt-body">{samenvatting(i) || (i.hoofd ? 'Nog geen projectgegevens.' : '')}</span>
                </div>
                {inhoud}
              </div>
            )
          })}
        </div>
        {!projectId && (
          <p className="mt-3 text-xs text-inkt-muted">{offerte.projectId ? 'Gaat de klant akkoord, dan komen deze projecten in het dossier erbij.' : 'Wordt er een dossier van deze offerte gemaakt, dan vult dit het project in.'}</p>
        )}
      </Kader>
    )
  }

  // Bewerken pas als het project geladen is: geen subprojecten toevoegen zonder hoofdproject.
  if (!geladen.current) return null
  return (
    <Kader titel={titel} zonderKader={zonderKader}>
      <div className="space-y-4">
        {items.map((i, k) => (
          <div key={i.id ?? i.sleutel ?? `n${k}`} className="space-y-2 rounded-card border border-inkt/10 p-4">
            <div className="flex items-end gap-3">
              {/* Ook het hoofdproject krijgt een naam, zoals in het dossier (Tom 8 dec). */}
              <Invoer label={i.hoofd ? 'Hoofdproject' : 'Subproject'} data-veld={`voorstel-${k}-naam`}
                placeholder={i.hoofd ? 'bv. Poort vooraan' : 'bv. Poort oprit'} value={i.naam} maxLength={120} className="flex-1"
                onChange={e => zet(k, { naam: e.target.value })} />
              {(!i.hoofd || items.length > 1) && (
                <button type="button" aria-label={i.hoofd ? 'Hoofdproject weghalen' : 'Subproject weghalen'} title={i.hoofd ? 'Hoofdproject weghalen' : 'Subproject weghalen'}
                  onClick={() => zetVraag({ k, kies: i.hoofd ? 1 : undefined })}
                  className="focusring mb-1 flex h-8 w-8 items-center justify-center rounded-control text-inkt-muted hover:text-corten-600">
                  <Trash2 size={16} />
                </button>
              )}
            </div>
            <TyperingVelden waarde={i} zet={t => zet(k, t)} afgeleid={null} />
            {lijnen?.(groepVan(i, k))}
          </div>
        ))}
        <button type="button" onClick={() => zetItems(lijst => [...lijst, { hoofd: false, naam: '', sleutel: crypto.randomUUID() }])}
          className="focusring flex w-full items-center justify-center gap-2 rounded-card border-2 border-dashed border-bronze-500/50 bg-bronze-500/5 py-4 text-base font-semibold text-bronze-600 hover:border-bronze-500 hover:bg-bronze-500/10">
          <Plus size={18} /> Subproject toevoegen
        </button>
        {projectId && <p className="text-xs text-inkt-muted">Dit past het project zelf aan, ook in het dossier.</p>}
      </div>
      {vraag && items[vraag.k] && (() => {
        const doel = items[vraag.k]
        const subs = items.map((x, j) => ({ x, j })).filter(o => !o.x.hoofd)
        const gekozen = vraag.kies ?? subs[0]?.j
        const naamVan = (x: Item, j: number) => x.naam.trim() || (x.hoofd ? 'Hoofdproject' : `Subproject ${j}`)
        const n = aantalLijnen?.(doel.hoofd ? null : doel.sleutel ?? null) ?? 0
        const lijnTekst = n ? ` Ook ${n === 1 ? 'de lijn' : `de ${n} lijnen`} van dit project ${n === 1 ? 'gaat' : 'gaan'} weg.` : ''
        const bevestig = () => {
          if (doel.hoofd) {
            const nieuw = items[gekozen]
            if (nieuw.id) zetWeg(w => [...w, nieuw.id!])
            onGroepWeg?.(null, nieuw.sleutel ?? null)
            zetItems(lijst => [{ ...nieuw, hoofd: true, id: undefined, sleutel: null },
              ...lijst.filter((_, j) => j !== vraag.k && j !== gekozen)])
          } else {
            if (doel.id) zetWeg(w => [...w, doel.id!])
            onGroepWeg?.(doel.sleutel ?? null)
            zetItems(lijst => lijst.filter((_, j) => j !== vraag.k))
          }
          zetVraag(null)
        }
        return (
          <Modaal open titel={doel.hoofd ? 'Hoofdproject weghalen' : 'Subproject weghalen'} onSluit={() => zetVraag(null)}>
            {doel.hoofd ? (
              subs.length > 1 ? (
                <div className="space-y-3">
                  <p className="text-sm text-inkt-body">Welk subproject wordt het hoofdproject?{lijnTekst}</p>
                  <div className="space-y-2">
                    {subs.map(o => (
                      <label key={o.j} className={`flex cursor-pointer items-center gap-3 rounded-control border px-3 py-2.5 text-sm ${gekozen === o.j ? 'border-bronze-500 bg-bronze-500/10 font-semibold text-inkt' : 'border-inkt/15 text-inkt-body'}`}>
                        <input type="radio" name="nieuw-hoofd" className="accent-bronze-600" checked={gekozen === o.j}
                          onChange={() => zetVraag({ ...vraag, kies: o.j })} />
                        {naamVan(o.x, o.j)}
                      </label>
                    ))}
                  </div>
                </div>
              ) : <p className="text-sm text-inkt-body"><span className="font-semibold">{naamVan(subs[0].x, subs[0].j)}</span> wordt het hoofdproject.{lijnTekst}</p>
            ) : <p className="text-sm text-inkt-body"><span className="font-semibold">{naamVan(doel, vraag.k)}</span> weghalen?{lijnTekst}</p>}
            {projectId && <p className="mt-3 text-xs text-inkt-muted">Dit gebeurt in het dossier zodra je de offerte opslaat. Annuleren zet alles terug.</p>}
            <div className="mt-6 flex justify-end gap-2">
              <Knop variant="ghost" onClick={() => zetVraag(null)}>Annuleren</Knop>
              <Knop variant="primair" onClick={bevestig}>Weghalen</Knop>
            </div>
          </Modaal>
        )
      })()}
    </Kader>
  )
})

export default ProjectvoorstelPaneel
