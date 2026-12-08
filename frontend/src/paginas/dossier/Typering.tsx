import { Invoer, Selecteer } from '../../ui'
import { DOORZICHTIGHEDEN, LAKKLASSEN, MATERIALEN, POORTMODELLEN, VOORBEHANDELINGEN } from './kenmerken'
import { RalKiezer } from './RalKiezer'

/* Typering van een project of subproject (Tom 7 dec, migratie 0082): model, algemene info
   uit een lijst (met vrije ingave) en de kleur. De kleur komt uit de productfiches van de
   lijnen; wie iets invult, overschrijft die voor dit (sub)project. */

// Product per (sub)project (Tom 8 dec, 0096) en bij een poort het type.
export const PRODUCTEN = [
  { waarde: 'poort', tekst: 'Poort' }, { waarde: 'overkapping', tekst: 'Overkapping' },
  { waarde: 'afspanning', tekst: 'Afspanning' }, { waarde: 'balustrade', tekst: 'Balustrade' },
  { waarde: 'trapleuning', tekst: 'Trapleuning' }, { waarde: 'raambeveiliging', tekst: 'Raambeveiliging' },
  { waarde: 'vrij', tekst: 'Vrije ingave' }
]
// Benamingen VH en de schuifpoorten: voorstel van Claude, te bevestigen door Poortland (Tom 8 dec).
export const POORT_TYPES = [
  { waarde: 'EV', tekst: 'EV · Enkele vleugel' }, { waarde: 'DV', tekst: 'DV · Dubbele vleugel' },
  { waarde: 'VH', tekst: 'VH · Vouwhek' }, { waarde: 'SR', tekst: 'SR · Schuifpoort op rail' },
  { waarde: 'DSR', tekst: 'DSR · Dubbele schuifpoort op rail' }, { waarde: 'SV', tekst: 'SV · Schuifpoort vrijdragend' },
  { waarde: 'DSV', tekst: 'DSV · Dubbele schuifpoort vrijdragend' }
]
// Welke velden een product toont: balustrade, trapleuning en raambeveiliging zonder model;
// trapleuning en raambeveiliging met materiaal als vrije tekst (Tom 8 dec).
export const OVERKAPPING_TYPES = [{ waarde: 'Comfortline Plus', tekst: 'Comfortline Plus' }, { waarde: 'Black', tekst: 'Black' }]
export const typesVoor = (product?: string | null) => product === 'poort' ? POORT_TYPES : product === 'overkapping' ? OVERKAPPING_TYPES : null
// Een overkapping kiest een type in plaats van een model (Tom 8 dec).
export const metModel = (product?: string | null) => !['balustrade', 'trapleuning', 'raambeveiliging', 'overkapping'].includes(product ?? '')
// Bij een overkapping geen materiaal, doorzichtigheid of lakklasse (Tom 8 dec).
export const isOverkapping = (product?: string | null) => product === 'overkapping'
export const vrijMateriaal = (product?: string | null) => product === 'trapleuning' || product === 'raambeveiliging'

export type Typering = {
  model?: string | null; kleur?: string | null; algemeneInfo?: string | null; algemeneInfoVrij?: string | null
  product?: string | null; productType?: string | null; ralCode?: string | null; lakklasse?: string | null
  // Zoals de productfiche, zonder gewicht (0086, Tom 7 dec).
  materiaal?: string | null; breedteMm?: number | null; hoogteMm?: number | null; diepteMm?: number | null; doorzichtigheid?: string | null
}

// Velden voor het opslaan, telkens dezelfde voor project en subproject.
export function typeringBody(t: Typering) {
  return {
    model: metModel(t.product) ? t.model || null : null, kleur: t.kleur || null,
    product: t.product || null, productType: typesVoor(t.product) ? t.productType || null : null,
    algemeneInfoVrij: t.product === 'vrij' ? t.algemeneInfoVrij || null : null,
    ralCode: t.ralCode || null, lakklasse: isOverkapping(t.product) ? null : t.lakklasse || null,
    materiaal: isOverkapping(t.product) ? null : t.materiaal || null, breedteMm: t.breedteMm || null, hoogteMm: t.hoogteMm || null, diepteMm: t.diepteMm || null,
    doorzichtigheid: isOverkapping(t.product) ? null : t.doorzichtigheid || null
  }
}

export const materiaalTekst = (w?: string | null) => MATERIALEN.find(o => o.waarde === w)?.tekst ?? w ?? null
export const lakklasseTekst = (w?: string | null) => LAKKLASSEN.find(o => o.waarde === w)?.tekst ?? w ?? null
export const doorzichtTekst = (w?: string | null) => DOORZICHTIGHEDEN.find(o => o.waarde === w)?.tekst ?? w ?? null
export function matenTekst(t: Typering) {
  // Zonder diepte geen "x ?" achteraan (Tom 8 dec).
  const m = t.diepteMm ? [t.breedteMm, t.hoogteMm, t.diepteMm] : [t.breedteMm, t.hoogteMm]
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

// Product en type als tekst, bv. "Poort · DV" of de vrije ingave.
export function algemeneInfoTekst(t: Typering) {
  if (!t.product) return null
  if (t.product === 'vrij') return t.algemeneInfoVrij || 'Vrije ingave'
  const p = PRODUCTEN.find(o => o.waarde === t.product)?.tekst ?? t.product
  return typesVoor(t.product) && t.productType ? `${p} · ${t.productType}` : p
}

// Kleur: de RAL-code (met lakklasse), anders de vrije kleur of die uit de productfiches.
export function kleurTekst(t: Typering, afgeleid: string | null) {
  if (t.ralCode) return [`RAL ${t.ralCode}`, t.lakklasse ? `Lakklasse ${t.lakklasse}` : null].filter(Boolean).join(' · ')
  return t.kleur || afgeleid
}

// Korte samenvatting voor de boom: model · algemene info · kleur (manueel of afgeleid).
export function typeringTekst(t: Typering, afgeleid: string | null) {
  return [algemeneInfoTekst(t), t.model, kleurTekst(t, afgeleid)].filter(Boolean).join(' · ')
}

export function TyperingVelden({ waarde, zet, afgeleid }: {
  waarde: Typering; zet: (t: Typering) => void; afgeleid: string | null
}) {
  const p = waarde.product
  const types = typesVoor(p)
  // Geen lege plekken in de eerste rij: wat er niet is, laat de volgende velden breder worden.
  const tweede = !!types || p === 'vrij'
  const model = metModel(p)
  const modelSpan = tweede ? '' : 'lg:col-span-2'
  const ok = isOverkapping(p)
  const materiaalSpan = model ? '' : tweede ? 'lg:col-span-2' : 'lg:col-span-3'
  return (
    <div className="space-y-4 rounded-control bg-[#F3EEE4] p-4">
      {/* Eerst het product, bij een poort het type; daarna model en materiaal (Tom 8 dec). */}
      <div className="grid grid-cols-2 gap-4 lg:grid-cols-4">
        <Selecteer label="Product" optioneel value={p ?? ''}
          onChange={e => zet({ ...waarde, product: e.target.value || null, productType: e.target.value === p ? waarde.productType : null })}>
          <option value="">Kies</option>
          {PRODUCTEN.map(o => <option key={o.waarde} value={o.waarde}>{o.tekst}</option>)}
        </Selecteer>
        {types ? (
          <Selecteer label="Type" optioneel className={ok ? 'lg:col-span-3' : ''} value={waarde.productType ?? ''} onChange={e => zet({ ...waarde, productType: e.target.value || null })}>
            <option value="">Kies</option>
            {types.map(o => <option key={o.waarde} value={o.waarde}>{o.tekst}</option>)}
          </Selecteer>
        ) : p === 'vrij' ? (
          <Invoer label="Omschrijving" value={waarde.algemeneInfoVrij ?? ''} maxLength={200} placeholder="Wat wordt het?"
            onChange={e => zet({ ...waarde, algemeneInfoVrij: e.target.value })} />
        ) : null}
        {model ? (
          <Selecteer label="Model" optioneel className={modelSpan} value={waarde.model ?? ''} onChange={e => zet({ ...waarde, model: e.target.value || null })}>
            <option value="">Kies</option>
            {waarde.model && !POORTMODELLEN.includes(waarde.model) && <option value={waarde.model}>{waarde.model}</option>}
            {POORTMODELLEN.map(m => <option key={m} value={m}>{m}</option>)}
          </Selecteer>
        ) : null}
        {ok ? null : vrijMateriaal(p) ? (
          <Invoer label="Materiaal" optioneel className={materiaalSpan} value={waarde.materiaal ?? ''} maxLength={120}
            onChange={e => zet({ ...waarde, materiaal: e.target.value })} />
        ) : (
          <Selecteer label="Materiaal" optioneel className={materiaalSpan} value={waarde.materiaal ?? ''} onChange={e => zet({ ...waarde, materiaal: e.target.value || null })}>
            <option value="">Kies</option>
            {waarde.materiaal && !MATERIALEN.some(o => o.waarde === waarde.materiaal) && <option value={waarde.materiaal}>{waarde.materiaal}</option>}
            {MATERIALEN.map(o => <option key={o.waarde} value={o.waarde}>{o.tekst}</option>)}
          </Selecteer>
        )}
      </div>
      <div className="grid grid-cols-2 gap-4">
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
        {!ok && <Selecteer label="Doorzichtigheid" optioneel value={waarde.doorzichtigheid ?? ''} onChange={e => zet({ ...waarde, doorzichtigheid: e.target.value || null })}>
          <option value="">Kies</option>
          {DOORZICHTIGHEDEN.map(o => <option key={o.waarde} value={o.waarde}>{o.tekst}</option>)}
        </Selecteer>}
        {/* Kleur als RAL-code met lakklasse, zoals in de productfiche (Tom 8 dec). */}
        <div>
          <span className="mb-1.5 block text-sm font-semibold text-inkt">Kleur (RAL) <span className="font-normal text-inkt-muted">· optioneel</span></span>
          <RalKiezer waarde={waarde.ralCode ?? ''} onKies={c => zet({ ...waarde, ralCode: c || null })} />
          {!waarde.ralCode && (afgeleid || waarde.kleur) && (
            <p className="mt-1 text-xs text-inkt-muted">
              {waarde.kleur ? <>Eerder ingegeven: <span className="font-semibold text-inkt-body">{waarde.kleur}</span></>
                : <>Uit de productfiches: <span className="font-semibold text-inkt-body">{afgeleid}</span></>}
            </p>
          )}
        </div>
        {!ok && <Selecteer label="Lakklasse" optioneel value={waarde.lakklasse ?? ''} onChange={e => zet({ ...waarde, lakklasse: e.target.value || null })}>
          <option value="">Kies</option>
          {LAKKLASSEN.map(o => <option key={o.waarde} value={o.waarde}>{o.tekst}</option>)}
        </Selecteer>}
      </div>
    </div>
  )
}
