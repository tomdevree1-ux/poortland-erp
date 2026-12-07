import { Invoer, Selecteer } from '../../ui'
import { VOORBEHANDELINGEN } from './kenmerken'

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
        <Invoer label="Model" optioneel value={waarde.model ?? ''} maxLength={120} placeholder="Dubbele poort achteraan"
          onChange={e => zet({ ...waarde, model: e.target.value })} />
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
          placeholder={afgeleid ?? 'Nog geen kleur in de productfiches'}
          onChange={e => zet({ ...waarde, kleur: e.target.value })} />
        <p className="mt-1 text-xs text-inkt-muted">
          {afgeleid ? <>Uit de productfiches: <span className="font-semibold text-inkt-body">{afgeleid}</span>. Vul iets in om dat te overschrijven.</>
            : 'Leeg = de kleur uit de productfiches van de lijnen.'}
        </p>
      </div>
    </div>
  )
}
