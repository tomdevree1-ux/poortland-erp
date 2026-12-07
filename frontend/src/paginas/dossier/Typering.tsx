import { Invoer, Selecteer } from '../../ui'
import { DOORZICHTIGHEDEN, MATERIALEN, POORTMODELLEN, VOORBEHANDELINGEN } from './kenmerken'

/* Typering van een project of subproject (Tom 7 dec, migratie 0082): model, algemene info
   uit een lijst (met vrije ingave) en de kleur. De kleur komt uit de productfiches van de
   lijnen; wie iets invult, overschrijft die voor dit (sub)project. */

export const ALGEMENE_INFO = [
  { waarde: 'EV', tekst: 'EV' }, { waarde: 'DV', tekst: 'DV' }, { waarde: 'VH', tekst: 'VH' },
  { waarde: 'SR', tekst: 'SR' }, { waarde: 'DSR', tekst: 'DSR' }, { waarde: 'SV', tekst: 'SV' },
  { waarde: 'DSV', tekst: 'DSV' }, { waarde: 'AFSP', tekst: 'AFSP (afspanning)' },
  { waarde: 'balustrade', tekst: 'Balustrade' }, { waarde: 'trapleuning', tekst: 'Trapleuning' },
  { waarde: 'raambeveiliging', tekst: 'Raambeveiliging' }, { waarde: 'vrij', tekst: 'Vrije ingave' }
]

export type Typering = {
  model?: string | null; kleur?: string | null; algemeneInfo?: string | null; algemeneInfoVrij?: string | null
  // Zoals de productfiche, zonder gewicht (0086, Tom 7 dec).
  materiaal?: string | null; breedteMm?: number | null; hoogteMm?: number | null; diepteMm?: number | null; doorzichtigheid?: string | null
}

// Velden voor het opslaan, telkens dezelfde voor project en subproject.
export function typeringBody(t: Typering) {
  return {
    model: t.model || null, kleur: t.kleur || null, algemeneInfo: t.algemeneInfo || null, algemeneInfoVrij: t.algemeneInfoVrij || null,
    materiaal: t.materiaal || null, breedteMm: t.breedteMm || null, hoogteMm: t.hoogteMm || null, diepteMm: t.diepteMm || null,
    doorzichtigheid: t.doorzichtigheid || null
  }
}

export const materiaalTekst = (w?: string | null) => MATERIALEN.find(o => o.waarde === w)?.tekst ?? w ?? null
export const doorzichtTekst = (w?: string | null) => DOORZICHTIGHEDEN.find(o => o.waarde === w)?.tekst ?? w ?? null
export function matenTekst(t: Typering) {
  const m = [t.breedteMm, t.hoogteMm, t.diepteMm]
  return m.some(Boolean) ? `${m.map(x => x ?? '?').join(' x ')} mm` : null
}

type Kleurbron = { voorbehandeling?: string | null; ralCode?: string | null; lakklasse?: string | null }

// De kleuren uit de productfiches, elke combinatie één keer, bv. "Galvaniseren · RAL 7016 · Lakklasse B".
export function afgeleideKleur(regels: Kleurbron[]): string | null {
  const combinaties = new Set<string>()
  for (const r of regels) {
    const tekst = [
      VOORBEHANDELINGEN.find(o => o.waarde === r.voorbehandeling)?.tekst,
      r.ralCode ? `RAL ${r.ralCode}` : null,
      r.lakklasse ? `Lakklasse ${r.lakklasse}` : null
    ].filter(Boolean).join(' · ')
    if (tekst) combinaties.add(tekst)
  }
  return combinaties.size ? [...combinaties].join(' / ') : null
}

export function algemeneInfoTekst(t: Typering) {
  if (!t.algemeneInfo) return null
  if (t.algemeneInfo === 'vrij') return t.algemeneInfoVrij || null
  return ALGEMENE_INFO.find(o => o.waarde === t.algemeneInfo)?.tekst ?? t.algemeneInfo
}

// Korte samenvatting voor de boom: model · algemene info · kleur (manueel of afgeleid).
export function typeringTekst(t: Typering, afgeleid: string | null) {
  return [t.model, algemeneInfoTekst(t), t.kleur || afgeleid].filter(Boolean).join(' · ')
}

export function TyperingVelden({ waarde, zet, afgeleid }: {
  waarde: Typering; zet: (t: Typering) => void; afgeleid: string | null
}) {
  return (
    <div className="space-y-4 rounded-control bg-[#F3EEE4] p-4">
      <div className="grid grid-cols-2 gap-4">
        <Selecteer label="Model" optioneel value={waarde.model ?? ''} onChange={e => zet({ ...waarde, model: e.target.value || null })}>
          <option value="">Kies</option>
          {waarde.model && !POORTMODELLEN.includes(waarde.model) && <option value={waarde.model}>{waarde.model}</option>}
          {POORTMODELLEN.map(m => <option key={m} value={m}>{m}</option>)}
        </Selecteer>
        <Selecteer label="Materiaal" optioneel value={waarde.materiaal ?? ''} onChange={e => zet({ ...waarde, materiaal: e.target.value || null })}>
          <option value="">Kies</option>
          {MATERIALEN.map(o => <option key={o.waarde} value={o.waarde}>{o.tekst}</option>)}
        </Selecteer>
        <div>
          <span className="mb-1.5 block text-sm font-semibold text-inkt">B x H x D (mm) <span className="font-normal text-inkt-muted">· optioneel</span></span>
          <div className="flex items-center gap-2">
            {(['breedteMm', 'hoogteMm', 'diepteMm'] as const).map((k, i) => (
              <input key={k} inputMode="numeric" aria-label={['Breedte', 'Hoogte', 'Diepte'][i]} placeholder={'BHD'[i]}
                value={waarde[k]?.toString() ?? ''}
                onChange={e => { const v = e.target.value.replace(/\D/g, '').slice(0, 6); zet({ ...waarde, [k]: v ? Number(v) : null }) }}
                className="focusring h-10 w-full min-w-0 rounded-control border border-inkt/15 bg-white px-2 text-center text-sm" />
            ))}
          </div>
        </div>
        <Selecteer label="Doorzichtigheid" optioneel value={waarde.doorzichtigheid ?? ''} onChange={e => zet({ ...waarde, doorzichtigheid: e.target.value || null })}>
          <option value="">Kies</option>
          {DOORZICHTIGHEDEN.map(o => <option key={o.waarde} value={o.waarde}>{o.tekst}</option>)}
        </Selecteer>
        <Selecteer label="Algemene info" optioneel value={waarde.algemeneInfo ?? ''}
          onChange={e => zet({ ...waarde, algemeneInfo: e.target.value || null })}>
          <option value="">Kies</option>
          {ALGEMENE_INFO.map(o => <option key={o.waarde} value={o.waarde}>{o.tekst}</option>)}
        </Selecteer>
      </div>
      {waarde.algemeneInfo === 'vrij' && (
        <Invoer label="Vrije ingave" value={waarde.algemeneInfoVrij ?? ''} maxLength={200} placeholder="Omschrijf het werk"
          onChange={e => zet({ ...waarde, algemeneInfoVrij: e.target.value })} />
      )}
      <div>
        <Invoer label="Kleur" optioneel value={waarde.kleur ?? ''} maxLength={200}
          placeholder={afgeleid ?? undefined}
          onChange={e => zet({ ...waarde, kleur: e.target.value })} />
        {/* Enkel uitleg als er een kleur uit de productfiches is; geen voorbeeldtekst (Tom 7 dec). */}
        {afgeleid && (
          <p className="mt-1 text-xs text-inkt-muted">
            Uit de productfiches: <span className="font-semibold text-inkt-body">{afgeleid}</span>. Vul iets in om dat te overschrijven.
          </p>
        )}
      </div>
    </div>
  )
}
