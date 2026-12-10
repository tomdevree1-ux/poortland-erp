import { useEffect, useRef, useState } from 'react'
import { clsx } from 'clsx'
import { api } from './lib/api'
import { Invoer } from './ui'
import type { InputHTMLAttributes } from 'react'

/* Btw nummer via VIES en gemeente uit de postcode (Tom 10 dec, TS-04 L19).
   Beide velden gedragen zich als een gewone Invoer; de opzoeking gebeurt op de achtergrond
   via /api/v1/opzoeken. Een storing bij VIES of PDOK blokkeert nooit het formulier. */

export type BtwResultaat = {
  status: 'geldig' | 'ongeldig' | 'ongeldig_formaat' | 'niet_bereikbaar'
  land?: string | null; nummer?: string | null; weergave?: string | null; naam?: string | null
  straat?: string | null; postcode?: string | null; gemeente?: string | null
}

/** Vul de lege velden aan met wat VIES teruggaf; met overschrijf ook de ingevulde. */
export function vulAan<T extends { bedrijfsnaam?: string; straat?: string; postcode?: string; gemeente?: string }>(
  vorm: T, r: BtwResultaat, overschrijf = false): T {
  const zet = (huidig: string | undefined, nieuw?: string | null) => (nieuw && (overschrijf || !huidig?.trim()) ? nieuw : huidig)
  // Het adres hoort bij elkaar: enkel overnemen als het hele adres leeg is (of bij overschrijven).
  const adresLeeg = !vorm.straat?.trim() && !vorm.postcode?.trim() && !vorm.gemeente?.trim()
  return {
    ...vorm,
    ...('bedrijfsnaam' in vorm ? { bedrijfsnaam: zet(vorm.bedrijfsnaam, r.naam) } : {}),
    ...(adresLeeg || overschrijf ? {
      ...('straat' in vorm ? { straat: zet(vorm.straat, r.straat) } : {}),
      ...('postcode' in vorm ? { postcode: zet(vorm.postcode, r.postcode) } : {}),
      ...('gemeente' in vorm ? { gemeente: zet(vorm.gemeente, r.gemeente) } : {})
    } : {})
  }
}

const sleutelBtw = (v: string) => v.toUpperCase().replace(/[^0-9A-Z]/g, '')

/** VIES controle op de achtergrond; roept onGeldig bij een gekend nummer. */
/** bewaard: het nummer zoals het al opgeslagen is. Dat wordt niet opnieuw in VIES gecontroleerd
    bij het openen van een formulier, enkel als je het wijzigt (Tom 10 dec, TS-04 L29). */
export function useBtwControle(tekst: string, onGeldig?: (r: BtwResultaat) => void, actief = true, bewaard?: string | null) {
  const [r, zetR] = useState<BtwResultaat | null>(null)
  const [bezig, zetBezig] = useState(false)
  const laatst = useRef('')
  const terug = useRef(onGeldig)
  terug.current = onGeldig
  useEffect(() => {
    if (!actief) return
    const s = sleutelBtw(tekst)
    const cijfers = s.replace(/^[A-Z]{2}/, '')
    if (cijfers.length < 9) { zetR(null); laatst.current = ''; return }
    if (bewaard && s === sleutelBtw(bewaard)) { zetR(null); laatst.current = s; return }
    if (s === laatst.current) return
    const t = setTimeout(async () => {
      laatst.current = s
      zetBezig(true)
      try {
        const res = await api.get<BtwResultaat>(`/opzoeken/btw?nummer=${encodeURIComponent(s)}`)
        if (laatst.current !== s) return
        zetR(res)
        if (res.status === 'geldig') terug.current?.(res)
      } catch { zetR({ status: 'niet_bereikbaar' }) }
      finally { zetBezig(false) }
    }, 450)
    return () => clearTimeout(t)
  }, [tekst, actief, bewaard])
  return { r, bezig }
}

export function BtwInvoer({ value, onGevonden, label = 'Btw nummer', ...rest }:
  InputHTMLAttributes<HTMLInputElement> & { label?: string; optioneel?: boolean
    onGevonden?: (r: BtwResultaat, overschrijf: boolean) => void }) {
  const tekst = typeof value === 'string' ? value : ''
  // Het nummer waarmee het formulier opent is al bewaard: niet opnieuw controleren (TS-04 L29).
  const bijOpenen = useRef(tekst)
  const { r, bezig } = useBtwControle(tekst, res => onGevonden?.(res, false), true, bijOpenen.current)

  const fout = r?.status === 'ongeldig' ? 'Dit btw nummer is niet gekend in VIES. Kijk het nummer na.'
    : r?.status === 'ongeldig_formaat' ? 'Dit is geen geldig btw nummer, bijvoorbeeld BE 0123.456.789.' : undefined
  return (
    <div>
      <Invoer label={label} placeholder="BE 0123.456.789" autoComplete="off" value={value} fout={fout} {...rest} />
      {!fout && (bezig || r) && (
        <p className={clsx('mt-1 flex items-start gap-1.5 text-xs', r?.status === 'geldig' ? 'text-olive-600' : 'text-inkt-muted')}>
          {bezig ? 'VIES controleren…'
            : r?.status === 'geldig' ? <>
              <span aria-hidden="true" className="font-bold">✓</span>
              <span className="min-w-0 flex-1"><span className="font-semibold">Gekend in VIES</span>{r.naam ? ` · ${r.naam}` : ''}
                {[r.straat, [r.postcode, r.gemeente].filter(Boolean).join(' ')].filter(Boolean).length > 0 &&
                  <span className="block text-inkt-muted">{[r.straat, [r.postcode, r.gemeente].filter(Boolean).join(' ')].filter(Boolean).join(', ')}</span>}
              </span>
              {onGevonden && (r.naam || r.straat) && (
                <button type="button" onClick={() => onGevonden(r, true)}
                  className="focusring flex-none rounded-control px-1.5 font-semibold text-bronze-600 hover:bg-bronze-500/10">Overnemen</button>)}
            </>
            : 'VIES is nu niet bereikbaar. Het nummer is niet gecontroleerd.'}
        </p>
      )}
    </div>
  )
}

type PostcodeResultaat = { land: string; postcode: string; gemeenten: string[]; straat?: string | null }
const vormPostcode = (v: string) => {
  const s = v.trim().toUpperCase()
  if (/^\d{4}$/.test(s)) return s
  if (/^\d{4}\s?[A-Z]{2}$/.test(s)) return s.replace(/\s/g, '')
  return null
}

/** Postcode met de gemeente (België en Nederland). De gemeente wordt enkel ingevuld als ze leeg is
    of eerder automatisch ingevuld werd; meerdere gemeenten verschijnen als keuze onder het veld. */
export function usePostcodeGemeente(tekst: string, o: { gemeente?: string | null; onGemeente: (g: string) => void
  straat?: string | null; onStraat?: (s: string) => void; land?: string | null; actief?: boolean }) {
  const [opties, zetOpties] = useState<string[]>([])
  const auto = useRef<string | null>(null)
  const huidig = useRef(o)
  huidig.current = o
  const actief = o.actief ?? true, land = o.land
  useEffect(() => {
    if (!actief) return
    const code = vormPostcode(tekst)
    if (!code || (land && land !== 'BE' && land !== 'NL')) { zetOpties([]); return }
    let weg = false
    const t = setTimeout(async () => {
      try {
        const r = await api.get<PostcodeResultaat>(`/opzoeken/postcode?code=${encodeURIComponent(code)}${land ? `&land=${land}` : ''}`)
        if (weg || !r.gemeenten.length) return
        zetOpties(r.gemeenten)
        const h = huidig.current
        const g = (h.gemeente ?? '').trim()
        if (!g || g === auto.current) { auto.current = r.gemeenten[0]; h.onGemeente(r.gemeenten[0]) }
        if (r.straat && h.onStraat && !(h.straat ?? '').trim()) h.onStraat(r.straat)
      } catch { if (!weg) zetOpties([]) }
    }, 300)
    return () => { weg = true; clearTimeout(t) }
  }, [tekst, land, actief])
  const kies = (g: string) => { auto.current = g; huidig.current.onGemeente(g) }
  return { opties, kies }
}

/** Postcode met de gemeente (België en Nederland). De gemeente wordt enkel ingevuld als ze leeg is
    of eerder automatisch ingevuld werd; meerdere gemeenten verschijnen als keuze onder het veld. */
export function PostcodeInvoer({ value, gemeente, onGemeente, straat, onStraat, land, label = 'Postcode', ...rest }:
  InputHTMLAttributes<HTMLInputElement> & { label?: string; optioneel?: boolean; gemeente?: string | null
    onGemeente: (g: string) => void; straat?: string | null; onStraat?: (s: string) => void; land?: string | null }) {
  const tekst = typeof value === 'string' ? value : ''
  const { opties, kies } = usePostcodeGemeente(tekst, { gemeente, onGemeente, straat, onStraat, land })
  return (
    <div>
      <Invoer label={label} autoComplete="postal-code" value={value} {...rest} />
      {opties.length > 1 && (
        <div className="mt-1 flex flex-wrap items-center gap-1 text-xs">
          <span className="text-inkt-muted">Gemeente:</span>
          {opties.map(o => {
            const gekozen = (gemeente ?? '').toLowerCase() === o.toLowerCase()
            return (
              <button key={o} type="button" onClick={() => kies(o)}
                className={clsx('focusring rounded-full px-2 py-0.5 font-semibold transition',
                  gekozen ? 'bg-bronze-500 text-stone2-50' : 'bg-bronze-500/10 text-bronze-600 hover:bg-bronze-500/20')}>{o}</button>
            )
          })}
        </div>
      )}
    </div>
  )
}
