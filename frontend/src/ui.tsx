import { Children, isValidElement, useEffect, useId, useLayoutEffect, useRef, useState } from 'react'
import { createPortal } from 'react-dom'
import { CalendarDays, ChevronLeft, ChevronRight, Clock, Loader2, Pencil, Plus, Trash2, X } from 'lucide-react'
import { clsx } from 'clsx'
import { buzz } from './lib/veldfout'
export { buzz, meldVeldFout } from './lib/veldfout'
import type { ReactNode, ButtonHTMLAttributes, InputHTMLAttributes, SelectHTMLAttributes, TextareaHTMLAttributes } from 'react'

/* Componenten volgens de huisstijlgids bladen 04 tot 07.
   Eén bronzen hoofdactie per zone, labels boven velden, rustige meldingen. */

type KnopVariant = 'primair' | 'secundair' | 'neutraal' | 'ghost' | 'destructief'
export function Knop({ variant = 'secundair', className, ...rest }:
  ButtonHTMLAttributes<HTMLButtonElement> & { variant?: KnopVariant }) {
  const stijl: Record<KnopVariant, string> = {
    primair: 'bg-bronze-500 text-stone2-50 hover:bg-bronze-400 active:bg-bronze-600 border border-transparent',
    secundair: 'border border-bronze-500 text-bronze-600 hover:bg-bronze-500/10',
    neutraal: 'bg-vlak-raised text-inkt-body hover:bg-vlak-sunken border border-transparent',
    ghost: 'text-inkt-muted hover:text-inkt border border-transparent',
    destructief: 'bg-corten-600 text-stone2-50 hover:bg-corten-500 border border-transparent'
  }
  return (
    <button
      className={clsx(
        'focusring inline-flex h-10 items-center justify-center gap-2 rounded-control px-4 text-sm font-semibold transition disabled:cursor-not-allowed disabled:opacity-40',
        stijl[variant], className)}
      {...rest}
    />
  )
}

/* Segmentschakelaar: de weergaven staan naast elkaar in één kader, zodat in
   één oogopslag zichtbaar is welke aan staat en wat de andere keuze is. */
export function Schakelaar<T extends string>({ waarde, onKies, opties, label = 'Weergave', alleenIcoon }:
  { waarde: T; onKies: (v: T) => void; opties: { waarde: T; label: string; icoon?: ReactNode }[]; label?: string; alleenIcoon?: boolean }) {
  return (
    <div role="group" aria-label={label}
      className="inline-flex h-10 shrink-0 items-center gap-1 rounded-control border border-inkt/15 bg-vlak-sunken p-1">
      {opties.map(o => {
        const actief = o.waarde === waarde
        return (
          <button key={o.waarde} type="button" aria-pressed={actief} onClick={() => onKies(o.waarde)}
            // Enkel icoon (Tom 8 dec): de naam verschijnt bij hover en voor schermlezers.
            title={alleenIcoon ? o.label : undefined} aria-label={alleenIcoon ? o.label : undefined}
            className={clsx('focusring inline-flex h-8 items-center gap-1.5 rounded-control text-sm font-semibold transition',
              alleenIcoon && o.icoon ? 'w-8 justify-center' : 'px-3',
              actief
                ? 'bg-vlak-canvas text-forest-900 shadow-sm ring-1 ring-bronze-500/40'
                : 'text-inkt-muted hover:text-inkt')}>
            {o.icoon}{alleenIcoon && o.icoon ? null : o.label}
          </button>
        )
      })}
    </div>
  )
}

export function VeldLabel({ children, optioneel, htmlFor }: { children: ReactNode; optioneel?: boolean; htmlFor?: string }) {
  return (
    <label htmlFor={htmlFor} className="mb-1.5 block text-[12.5px] font-semibold tracking-normal text-stone2-700">
      {children}
      {optioneel && <span className="ml-1 font-normal normal-case tracking-normal text-inkt-faint">· optioneel</span>}
    </label>
  )
}

/* Veldcontrole in de huisstijl (Tom 6 dec): nooit de ballon van de browser, wel een
   rode rand en een korte zin onder het veld. Het eerste foute veld krijgt de focus. */
/* Telefoonnummer van elk land (Tom 10 dec, TS-04 L25): cijfers met spaties, punten, schuine strepen,
   haakjes of streepjes, eventueel voorafgegaan door + of ++ (+32, ++32 of 0032). 8 tot 17 cijfers. */
export const TELEFOON_PATROON = String.raw`(?=(?:\D*\d){8,17}\D*$)\+{0,2}[\d \(\)\.\/\-]+`
const TELEFOON = /^\+{0,2}[\d ()./-]+$/
export const geldigTelefoon = (t: string) => !t.trim() || (TELEFOON.test(t.trim()) && (t.match(/\d/g)?.length ?? 0) >= 8 && (t.match(/\d/g)?.length ?? 0) <= 17)
export const TELEFOON_FOUT = 'Geef een geldig telefoonnummer, bijvoorbeeld +32 15 43 21 11 of 0496 12 34 56.'
function meldingVan(el: HTMLInputElement | HTMLTextAreaElement): string {
  const v = el.validity
  if (v.patternMismatch && el.type === 'tel') return TELEFOON_FOUT
  if (v.valueMissing) return 'Dit veld is verplicht.'
  if (v.typeMismatch && el.type === 'email') return 'Geef een geldig e-mailadres, bijvoorbeeld naam@voorbeeld.be.'
  if (v.typeMismatch || v.patternMismatch) return 'Dit formaat klopt niet.'
  const min = (el as HTMLInputElement).min, max = (el as HTMLInputElement).max
  if (v.rangeUnderflow) return `Kies minstens ${min}.`
  if (v.rangeOverflow) return `Kies hoogstens ${max}.`
  if (v.tooShort) return `Gebruik minstens ${el.minLength} tekens.`
  return el.validationMessage
}
function useVeldControle<T extends HTMLInputElement | HTMLTextAreaElement>(
  onInvalid?: React.FormEventHandler<T>, onInput?: React.FormEventHandler<T>
) {
  const [melding, zetMelding] = useState<string>()
  return {
    melding,
    props: {
      onInvalid: (e: React.FormEvent<T>) => {
        e.preventDefault()
        const el = e.currentTarget
        zetMelding(meldingVan(el))
        buzz(el)
        if (el.form?.querySelector(':invalid') === el) { el.focus(); el.scrollIntoView({ block: 'center', behavior: 'smooth' }) }
        onInvalid?.(e)
      },
      onInput: (e: React.FormEvent<T>) => {
        // Een melding van de server of een eigen controle verdwijnt zodra je het veld aanpast.
        if (e.currentTarget.validity.customError) e.currentTarget.setCustomValidity('')
        if (melding && e.currentTarget.validity.valid) zetMelding(undefined)
        onInput?.(e)
      }
    }
  }
}

/* Datumkiezer in de huisstijl (Tom 8 dec): vervangt de kalender van de browser, die zich
   niet laat opmaken. Zelfde waarde als een datumveld (jjjj-mm-dd) en een onChange met
   e.target.value, zodat elke Invoer type="date" hem zonder aanpassing gebruikt. */
const MAANDEN = ['januari', 'februari', 'maart', 'april', 'mei', 'juni', 'juli', 'augustus', 'september', 'oktober', 'november', 'december']
const isoDag = (d: Date) => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`
const uitIso = (v?: string | null) => {
  const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(v ?? '')
  return m ? new Date(Number(m[1]), Number(m[2]) - 1, Number(m[3])) : null
}
export function DatumVeld({ label, optioneel, value, onChange, disabled, required, min, max, className, id, title, fout, accent }: {
  accent?: boolean; label?: string; optioneel?: boolean; value?: string | number | readonly string[]; disabled?: boolean; required?: boolean
  min?: string | number; max?: string | number; className?: string; id?: string; title?: string; fout?: string
  onChange?: (e: React.ChangeEvent<HTMLInputElement>) => void
}) {
  const autoId = useId()
  const veldId = id ?? autoId
  const waarde = typeof value === 'string' ? value : ''
  const gekozen = uitIso(waarde)
  const [open, zetOpen] = useState(false)
  const [maand, zetMaand] = useState(() => { const d = gekozen ?? new Date(); return new Date(d.getFullYear(), d.getMonth(), 1) })
  const knop = useRef<HTMLButtonElement>(null)
  const paneel = useRef<HTMLDivElement>(null)
  useEffect(() => {
    if (!open) return
    const d = uitIso(waarde) ?? new Date()
    zetMaand(new Date(d.getFullYear(), d.getMonth(), 1))
    const sluitBuiten = (e: MouseEvent) => {
      const doel = e.target as Node
      if (knop.current?.contains(doel) || paneel.current?.contains(doel)) return
      zetOpen(false)
    }
    const sluitToets = (e: KeyboardEvent) => { if (e.key === 'Escape') zetOpen(false) }
    document.addEventListener('mousedown', sluitBuiten)
    document.addEventListener('keydown', sluitToets)
    return () => { document.removeEventListener('mousedown', sluitBuiten); document.removeEventListener('keydown', sluitToets) }
  }, [open]) // eslint-disable-line react-hooks/exhaustive-deps
  const zet = (v: string) => {
    onChange?.({ target: { value: v }, currentTarget: { value: v } } as unknown as React.ChangeEvent<HTMLInputElement>)
    zetOpen(false)
  }
  const vandaag = isoDag(new Date())
  const minS = min != null ? String(min) : null
  const maxS = max != null ? String(max) : null
  const buiten = (iso: string) => (minS != null && iso < minS) || (maxS != null && iso > maxS)
  // Raster van zes weken, maandag eerst.
  const eerste = new Date(maand)
  const verschuif = (eerste.getDay() + 6) % 7
  const dagen = Array.from({ length: 42 }, (_, i) => new Date(maand.getFullYear(), maand.getMonth(), 1 - verschuif + i))
  const tekst = gekozen ? `${String(gekozen.getDate()).padStart(2, '0')}-${String(gekozen.getMonth() + 1).padStart(2, '0')}-${gekozen.getFullYear()}` : ''
  return (
    <div className={className}>
      {label && <VeldLabel optioneel={optioneel} htmlFor={veldId}>{label}</VeldLabel>}
      <button ref={knop} id={veldId} type="button" disabled={disabled} title={title}
        onClick={() => zetOpen(o => !o)} aria-haspopup="dialog" aria-expanded={open}
        className={clsx('focusring flex w-full items-center justify-between gap-2 rounded-control border px-3 text-left text-inkt disabled:cursor-not-allowed disabled:opacity-40',
          accent ? 'h-12 bg-white text-sm font-semibold' : 'h-10 bg-vlak-surface text-[15px]',
          fout ? 'border-corten-500' : accent ? 'border-bronze-300' : 'border-inkt/15')}>
        <span className={clsx('cijfers', !tekst && 'text-inkt-faint')}>{tekst || 'dd-mm-jjjj'}</span>
        <CalendarDays size={16} className="flex-none text-bronze-600" aria-hidden="true" />
      </button>
      {/* Verborgen veld zodat een verplichte datum mee de formuliercontrole doet. */}
      {required && <input tabIndex={-1} aria-hidden="true" className="sr-only" required value={waarde} onChange={() => {}} />}
      {fout && <p className="mt-1 flex items-center gap-1 text-xs font-semibold text-corten-600"><span aria-hidden="true">●</span>{fout}</p>}
      <Zwevend anker={knop} open={open} paneel={paneel} breedte={284} maxHoogte={380} className="!py-0">
        <div role="dialog" aria-label="Kies een datum" className="p-3">
          <div className="mb-2 flex items-center justify-between">
            <button type="button" aria-label="Vorige maand" onClick={() => zetMaand(m => new Date(m.getFullYear(), m.getMonth() - 1, 1))}
              className="focusring flex h-8 w-8 items-center justify-center rounded-control text-inkt-muted hover:bg-bronze-500/10 hover:text-bronze-600"><ChevronLeft size={16} /></button>
            <div className="text-sm font-semibold capitalize text-inkt">{MAANDEN[maand.getMonth()]} {maand.getFullYear()}</div>
            <button type="button" aria-label="Volgende maand" onClick={() => zetMaand(m => new Date(m.getFullYear(), m.getMonth() + 1, 1))}
              className="focusring flex h-8 w-8 items-center justify-center rounded-control text-inkt-muted hover:bg-bronze-500/10 hover:text-bronze-600"><ChevronRight size={16} /></button>
          </div>
          <div className="grid grid-cols-7 text-center text-2xs font-semibold uppercase tracking-[.1em] text-bronze-600">
            {['ma', 'di', 'wo', 'do', 'vr', 'za', 'zo'].map(d => <div key={d} className="py-1">{d}</div>)}
          </div>
          <div className="grid grid-cols-7 gap-0.5">
            {dagen.map(d => {
              const iso = isoDag(d)
              const inMaand = d.getMonth() === maand.getMonth()
              const isGekozen = iso === waarde
              const isVandaag = iso === vandaag
              const uit = buiten(iso)
              return (
                <button key={iso} type="button" disabled={uit} onClick={() => zet(iso)}
                  className={clsx('cijfers h-8 rounded-control text-sm transition disabled:cursor-not-allowed disabled:opacity-30',
                    isGekozen ? 'bg-bronze-500 font-semibold text-stone2-50'
                      : isVandaag ? 'font-semibold text-bronze-600 ring-1 ring-inset ring-bronze-500/60 hover:bg-bronze-500/10'
                      : inMaand ? 'text-inkt-body hover:bg-bronze-500/10' : 'text-inkt-faint hover:bg-bronze-500/10')}>
                  {d.getDate()}
                </button>
              )
            })}
          </div>
          <div className="mt-2 flex items-center justify-between border-t border-inkt/10 pt-2 text-sm">
            {!required ? <button type="button" onClick={() => zet('')} className="focusring rounded-control px-2 py-1 font-semibold text-inkt-muted hover:text-inkt">Wissen</button> : <span />}
            <button type="button" disabled={buiten(vandaag)} onClick={() => zet(vandaag)}
              className="focusring rounded-control px-2 py-1 font-semibold text-bronze-600 hover:bg-bronze-500/10 disabled:opacity-30">Vandaag</button>
          </div>
        </div>
      </Zwevend>
    </div>
  )
}

/* Tijdkiezer in de huisstijl (Tom 10 dec, TS-18 L09): vervangt het tijdveld van de browser.
   Typen mag (8, 830, 8:30 of 8.30 wordt 08:30); de lijst toont de kwartieren. Waarde uu:mm,
   onChange met e.target.value, zodat elke Invoer type="time" hem zonder aanpassing gebruikt. */
export const normTijd = (t: string): string | null => {
  const s = t.trim().replace(/[.,hu]/g, ':')
  if (!s) return ''
  let h: number, m: number
  const d = /^(\d{1,2}):(\d{1,2})$/.exec(s)
  if (d) { h = Number(d[1]); m = Number(d[2]) }
  else if (/^\d{1,4}$/.test(s)) { h = Number(s.length <= 2 ? s : s.slice(0, -2)); m = s.length <= 2 ? 0 : Number(s.slice(-2)) }
  else return null
  if (h > 23 || m > 59) return null
  return `${String(h).padStart(2, '0')}:${String(m).padStart(2, '0')}`
}
const KWARTIEREN = Array.from({ length: 96 }, (_, i) => `${String(Math.floor(i / 4)).padStart(2, '0')}:${String((i % 4) * 15).padStart(2, '0')}`)
export function TijdVeld({ label, optioneel, value, onChange, disabled, required, className, id, fout, title, klein, ...extra }: {
  label?: string; optioneel?: boolean; value?: string | number | readonly string[]; disabled?: boolean; required?: boolean
  className?: string; id?: string; fout?: string; title?: string; klein?: boolean; 'data-veld'?: string
  onChange?: (e: React.ChangeEvent<HTMLInputElement>) => void
}) {
  const autoId = useId()
  const veldId = id ?? autoId
  const waarde = typeof value === 'string' ? value : ''
  const [tekst, zetTekst] = useState(waarde)
  const [open, zetOpen] = useState(false)
  const [eigenFout, zetEigenFout] = useState<string>()
  useEffect(() => { zetTekst(waarde) }, [waarde])
  const veld = useRef<HTMLDivElement>(null)
  const paneel = useRef<HTMLDivElement>(null)
  const zend = (v: string) => onChange?.({ target: { value: v }, currentTarget: { value: v } } as unknown as React.ChangeEvent<HTMLInputElement>)
  const kies = (v: string) => { zetTekst(v); zetEigenFout(undefined); if (v !== waarde) zend(v); zetOpen(false) }
  const bevestig = () => {
    const n = normTijd(tekst)
    if (n === null) { zetEigenFout('Geef een uur als uu:mm, bijvoorbeeld 08:30.'); return }
    zetEigenFout(undefined); zetTekst(n)
    if (n !== waarde) zend(n)
  }
  useEffect(() => {
    if (!open) return
    // Open de lijst bij het gekozen uur (of het dichtste kwartier), anders bij 08:00.
    const t = normTijd(tekst) || waarde || '08:00'
    const [h, m] = t.split(':').map(Number)
    const doel = KWARTIEREN[Math.min(95, h * 4 + Math.round(m / 15))]
    requestAnimationFrame(() => paneel.current?.querySelector(`[data-tijd="${doel}"]`)?.scrollIntoView({ block: 'center' }))
  }, [open]) // eslint-disable-line react-hooks/exhaustive-deps
  const melding = fout ?? eigenFout
  return (
    <div className={className}>
      {label && <VeldLabel optioneel={optioneel} htmlFor={veldId}>{label}</VeldLabel>}
      <div ref={veld} className={clsx('flex items-center rounded-control border bg-vlak-surface transition',
        'focus-within:border-bronze-500 focus-within:ring-2 focus-within:ring-bronze-500/25',
        klein ? 'h-8 text-sm' : 'h-10 text-[15px]', melding ? 'border-corten-500 bg-corten-500/[.04]' : 'border-inkt/15',
        disabled && 'cursor-not-allowed opacity-40')}>
        <input id={veldId} data-veld={extra['data-veld']} disabled={disabled} required={required} title={title}
          inputMode="numeric" autoComplete="off" placeholder="uu:mm" value={tekst} aria-invalid={!!melding || undefined}
          role="combobox" aria-expanded={open} aria-haspopup="listbox"
          onChange={e => {
            zetTekst(e.target.value)
            const n = normTijd(e.target.value)
            if (n && /^\d{1,2}[:.]\d{2}$/.test(e.target.value.trim())) { zetEigenFout(undefined); zend(n) }
          }}
          onFocus={() => zetOpen(true)} onClick={() => zetOpen(true)}
          onBlur={() => { bevestig(); zetOpen(false) }}
          onInvalid={e => { e.preventDefault(); zetEigenFout('Dit veld is verplicht.'); buzz(e.currentTarget) }}
          onKeyDown={e => {
            if (e.key === 'Enter') { e.preventDefault(); bevestig(); zetOpen(false) }
            else if (e.key === 'Escape' && open) { zetOpen(false) }
            else if (e.key === 'ArrowDown' && !open) zetOpen(true)
          }}
          className="cijfers h-full w-full min-w-0 bg-transparent px-3 text-inkt outline-none placeholder:text-inkt-faint" />
        <Clock size={15} aria-hidden="true" className="mr-3 flex-none text-bronze-600" />
      </div>
      {melding && <p className="mt-1 flex items-center gap-1 text-xs font-semibold text-corten-600"><span aria-hidden="true">●</span>{melding}</p>}
      <Zwevend anker={veld} open={open} paneel={paneel} breedte={Math.max(112, veld.current?.offsetWidth ?? 0)} maxHoogte={240}>
        {/* mousedown niet doorlaten: zo blijft het veld de focus houden tot je kiest. */}
        <ul role="listbox" onMouseDown={e => e.preventDefault()}>
          {KWARTIEREN.map(t => {
            const gekozen = t === waarde
            return (
              <li key={t}>
                <button type="button" role="option" aria-selected={gekozen} data-tijd={t} tabIndex={-1} onClick={() => kies(t)}
                  className={clsx('cijfers flex w-full items-center justify-between px-3 py-1.5 text-left text-sm hover:bg-bronze-500/10',
                    gekozen ? 'font-semibold text-bronze-600' : 'text-inkt-body')}>
                  {t}{gekozen && <span aria-hidden="true">✓</span>}
                </button>
              </li>
            )
          })}
        </ul>
      </Zwevend>
    </div>
  )
}

export function Invoer({ label, optioneel, fout, className, id, onInvalid, onInput, ...rest }:
  InputHTMLAttributes<HTMLInputElement> & { label?: string; optioneel?: boolean; fout?: string }) {
  if (rest.type === 'time')
    return <TijdVeld label={label} optioneel={optioneel} fout={fout} className={className} id={id} value={rest.value}
      onChange={rest.onChange} disabled={rest.disabled} required={rest.required} title={rest.title}
      data-veld={(rest as Record<string, unknown>)['data-veld'] as string | undefined} />
  if (rest.type === 'date')
    return <DatumVeld label={label} optioneel={optioneel} fout={fout} className={className} id={id} value={rest.value}
      onChange={rest.onChange} disabled={rest.disabled} required={rest.required} min={rest.min} max={rest.max} title={rest.title} />
  // Telefoon en mobiel: altijd als telefoonveld met de controle van TELEFOON_PATROON (TS-04 L25).
  if (rest.type === undefined && label && /^(telefoon|mobiel|gsm)/i.test(label)) rest = { ...rest, type: 'tel' }
  if (rest.type === 'tel' && rest.pattern === undefined) rest = { ...rest, pattern: TELEFOON_PATROON, inputMode: 'tel', autoComplete: rest.autoComplete ?? 'tel' }
  // Label en veld gekoppeld: nodig voor schermlezers en de e2e-suite.
  const autoId = useId()
  const veldId = id ?? autoId
  const controle = useVeldControle<HTMLInputElement>(onInvalid, onInput)
  const tekst = fout ?? controle.melding
  return (
    <div className={className}>
      {label && <VeldLabel optioneel={optioneel} htmlFor={veldId}>{label}</VeldLabel>}
      <input
        id={veldId} aria-invalid={!!tekst || undefined} aria-describedby={tekst ? `${veldId}-fout` : undefined}
        className={clsx('focusring h-10 w-full rounded-control border bg-vlak-surface px-3 text-[15px] text-inkt placeholder:text-inkt-faint',
          tekst ? 'border-corten-500 bg-corten-500/[.04]' : 'border-inkt/15',
          // Alleen lezen (bv. omschrijving van een gekozen artikel, TS-06 L84): grijs vlak, geen schrijfcursor.
          rest.readOnly && 'cursor-default !bg-[#F1ECE1] text-inkt-body')}
        {...rest} {...controle.props}
      />
      {tekst && <p id={`${veldId}-fout`} className="mt-1 flex items-center gap-1 text-xs font-semibold text-corten-600"><span aria-hidden="true">●</span>{tekst}</p>}
    </div>
  )
}

export function TekstVak({ label, optioneel, className, id, onInvalid, onInput, ...rest }:
  TextareaHTMLAttributes<HTMLTextAreaElement> & { label?: string; optioneel?: boolean }) {
  const autoId = useId()
  const veldId = id ?? autoId
  const controle = useVeldControle<HTMLTextAreaElement>(onInvalid, onInput)
  return (
    <div className={className}>
      {label && <VeldLabel optioneel={optioneel} htmlFor={veldId}>{label}</VeldLabel>}
      <textarea
        id={veldId} aria-invalid={!!controle.melding || undefined}
        className={clsx('focusring min-h-24 w-full rounded-control border bg-white px-3 py-2 text-[15px] text-inkt placeholder:text-inkt-faint',
          controle.melding ? 'border-corten-500 bg-corten-500/[.04]' : 'border-inkt/15')}
        {...rest} {...controle.props}
      />
      {controle.melding && <p className="mt-1 flex items-center gap-1 text-xs font-semibold text-corten-600"><span aria-hidden="true">●</span>{controle.melding}</p>}
    </div>
  )
}

/* Zwevend paneel voor elke keuzelijst (Tom 6 dec: lijsten zaten vast achter het
   kader). Het hangt via een portaal boven de pagina op een vaste plek onder het
   anker, of erboven als er onderaan te weinig plaats is, en volgt bij scrollen. */
export function Zwevend({ anker, open, paneel, uitlijning = 'links', breedte, minBreedte, maxHoogte = 320, className, children }: {
  anker: React.RefObject<HTMLElement | null>; open: boolean; paneel?: React.Ref<HTMLDivElement>
  uitlijning?: 'links' | 'rechts'; breedte?: number; maxHoogte?: number; className?: string; children: ReactNode
  // Het paneel mag breder zijn dan het veld (bv. de RAL-kiezer, Tom 10 dec); het veld zelf blijft even breed.
  minBreedte?: number
}) {
  const [plek, zetPlek] = useState<React.CSSProperties | null>(null)
  useLayoutEffect(() => {
    if (!open) { zetPlek(null); return }
    const meet = () => {
      const r = anker.current?.getBoundingClientRect()
      if (!r) return
      const w = Math.min(Math.max(breedte ?? r.width, minBreedte ?? 0), window.innerWidth - 16)
      const onder = window.innerHeight - r.bottom - 12
      const boven = r.top - 12
      const naarBoven = onder < Math.min(maxHoogte, 200) && boven > onder
      const hoogte = Math.min(maxHoogte, naarBoven ? boven : onder)
      const links = uitlijning === 'rechts' ? r.right - w : r.left
      zetPlek({
        position: 'fixed', width: w, maxHeight: hoogte,
        left: Math.max(8, Math.min(links, window.innerWidth - w - 8)),
        ...(naarBoven ? { bottom: window.innerHeight - r.top + 4 } : { top: r.bottom + 4 })
      })
    }
    meet()
    window.addEventListener('scroll', meet, true)
    window.addEventListener('resize', meet)
    return () => { window.removeEventListener('scroll', meet, true); window.removeEventListener('resize', meet) }
  }, [open, anker, uitlijning, breedte, minBreedte, maxHoogte])
  if (!open || !plek) return null
  return createPortal(
    <div ref={paneel} data-zwevend style={{ ...plek, zIndex: 70 }} className={clsx('overflow-y-auto rounded-control border border-inkt/10 bg-vlak-surface py-1 shadow-lg', className)}>
      {children}
    </div>,
    document.body
  )
}

/* Platformdropdown: nooit de browseropmaak (interfaceregel Poortland).
   Zelfde API als een native select zodat bestaande schermen niets merken. */
export function Selecteer({ label, optioneel, children, className, value, onChange, disabled, klein }:
  SelectHTMLAttributes<HTMLSelectElement> & { label?: string; optioneel?: boolean; klein?: boolean }) {
  const [open, zetOpen] = useState(false)
  const [actief, zetActief] = useState(-1)
  const lijstId = useId()
  const wortel = useRef<HTMLDivElement>(null)
  const knop = useRef<HTMLButtonElement>(null)
  const paneel = useRef<HTMLDivElement>(null)
  const opties: { waarde: string; tekst: string }[] = []
  Children.forEach(children, kind => {
    if (isValidElement(kind) && kind.type === 'option') {
      const p = kind.props as { value?: string | number; children?: ReactNode }
      opties.push({ waarde: String(p.value ?? ''), tekst: Children.toArray(p.children).join('') })
    }
  })
  useEffect(() => {
    if (!open) return
    const sluitBuiten = (e: MouseEvent) => {
      const doel = e.target as Node
      if (wortel.current?.contains(doel) || paneel.current?.contains(doel)) return
      zetOpen(false)
    }
    const sluitToets = (e: KeyboardEvent) => { if (e.key === 'Escape') zetOpen(false) }
    document.addEventListener('mousedown', sluitBuiten)
    document.addEventListener('keydown', sluitToets)
    return () => {
      document.removeEventListener('mousedown', sluitBuiten)
      document.removeEventListener('keydown', sluitToets)
    }
  }, [open])
  const huidige = opties.find(o => o.waarde === String(value ?? ''))
  const kies = (waarde: string) => {
    onChange?.({ target: { value: waarde } } as unknown as React.ChangeEvent<HTMLSelectElement>)
    zetOpen(false)
  }
  const toets = (e: React.KeyboardEvent) => {
    if (disabled) return
    if (!open) {
      if (e.key === 'ArrowDown' || e.key === 'ArrowUp' || e.key === 'Enter' || e.key === ' ') {
        e.preventDefault()
        const start = opties.findIndex(o => o.waarde === String(value ?? ''))
        zetActief(start < 0 ? 0 : start)
        zetOpen(true)
      }
      return
    }
    if (e.key === 'ArrowDown') { e.preventDefault(); zetActief(i => Math.min(opties.length - 1, i + 1)) }
    else if (e.key === 'ArrowUp') { e.preventDefault(); zetActief(i => Math.max(0, i - 1)) }
    else if (e.key === 'Home') { e.preventDefault(); zetActief(0) }
    else if (e.key === 'End') { e.preventDefault(); zetActief(opties.length - 1) }
    else if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); if (actief >= 0 && opties[actief]) kies(opties[actief].waarde) }
  }
  return (
    <div className={className} ref={wortel}>
      {label && <VeldLabel optioneel={optioneel}>{label}</VeldLabel>}
      <div className="relative">
        <button ref={knop} type="button" disabled={disabled}
          onClick={() => { zetActief(opties.findIndex(o => o.waarde === String(value ?? ''))); zetOpen(!open) }}
          onKeyDown={toets} aria-haspopup="listbox" aria-expanded={open}
          aria-activedescendant={open && actief >= 0 ? `${lijstId}-opt-${actief}` : undefined}
          className={clsx('focusring flex w-full items-center justify-between gap-2 rounded-control border border-inkt/15 bg-vlak-surface px-3 text-left text-inkt disabled:cursor-not-allowed disabled:opacity-40',
            klein ? 'h-8 text-sm' : 'h-10 text-[15px]')}>
          <span className={clsx('truncate', !huidige?.tekst && 'text-inkt-faint')}>
            {huidige?.tekst || 'Maak een keuze'}
          </span>
          <span aria-hidden="true" className="text-[10px] text-bronze-600">▾</span>
        </button>
        <Zwevend anker={knop} open={open} paneel={paneel} breedte={Math.max(176, knop.current?.offsetWidth ?? 0)}>
          <ul role="listbox">
            {opties.map((o, i) => {
              const gekozen = o.waarde === String(value ?? '')
              const gemarkeerd = i === actief
              return (
                <li key={o.waarde}>
                  <button type="button" role="option" id={`${lijstId}-opt-${i}`} aria-selected={gekozen}
                    onMouseEnter={() => zetActief(i)} onClick={() => kies(o.waarde)}
                    className={clsx('flex w-full items-center justify-between gap-3 px-3 py-2 text-left text-sm',
                      gemarkeerd && 'bg-bronze-500/10',
                      gekozen ? 'font-semibold text-bronze-600' : 'text-inkt-body')}>
                    <span className="truncate">{o.tekst}</span>
                    {gekozen && <span aria-hidden="true">✓</span>}
                  </button>
                </li>
              )
            })}
          </ul>
        </Zwevend>
      </div>
    </div>
  )
}

/* Statusbadges in materiaalkleur, 1 per rij (huisstijlgids blad 06). */
const badgeStijl: Record<string, string> = {
  neutraal: 'bg-inkt/[.08] text-stone2-700',
  brons: 'bg-bronze-500/[.16] text-bronze-600',
  olijf: 'bg-olive-500/[.18] text-olive-600',
  frisgroen: 'bg-olive-400/[.20] text-olive-600',
  corten: 'bg-corten-500/[.16] text-corten-600',
  kritiek: 'bg-corten-600 text-stone2-50'
}
export const statusToon: Record<string, string> = {
  nieuw: 'frisgroen', prijsraming: 'brons', prijsofferte: 'brons', gewonnen: 'olijf', verloren: 'corten',
  verzonden: 'brons', goedgekeurd: 'olijf', geweigerd: 'kritiek', verlopen: 'corten', vervangen: 'neutraal',
  aangemaakt: 'neutraal', inProductie: 'brons', externeBehandeling: 'brons',
  klaarVoorMontage: 'brons', gemonteerd: 'olijf', afgesloten: 'olijf', geannuleerd: 'kritiek',
  plaatsingPlannen: 'brons', plaatsingGepland: 'brons', geplaatst: 'olijf',
  concept: 'neutraal', gepubliceerd: 'olijf', gearchiveerd: 'neutraal',
  open: 'brons', uitgevoerd: 'olijf', vervallen: 'neutraal',
  besteld: 'neutraal', voorbehandeling: 'brons', lakwerk: 'brons',
  nogGeenFotos: 'neutraal', linkVerstuurd: 'brons', fotosOntvangen: 'olijf', behandeld: 'olijf',
  zichtbaar: 'olijf', verkocht: 'corten', verborgen: 'neutraal', gesloten: 'neutraal',
  inVoorbereiding: 'neutraal', inUitvoering: 'brons', externInBehandeling: 'brons', afgerond: 'olijf',
  gepland: 'neutraal', bevestigd: 'brons',
  klantGetekend: 'olijf', verwerktInFacturatie: 'olijf',
  gemeld: 'corten', ingepland: 'brons',
  gefactureerd: 'olijf'
}
export const statusTekst: Record<string, string> = {
  nieuw: 'Nieuw', prijsraming: 'Prijsraming', prijsofferte: 'Prijsofferte', gewonnen: 'Gewonnen', verloren: 'Verloren',
  verzonden: 'Verzonden', goedgekeurd: 'Goedgekeurd', geweigerd: 'Geweigerd', verlopen: 'Verlopen', vervangen: 'Vervangen',
  aangemaakt: 'Aangemaakt', inProductie: 'In productie', externeBehandeling: 'Externe behandeling',
  klaarVoorMontage: 'Klaar voor montage', gemonteerd: 'Gemonteerd', afgesloten: 'Afgesloten',
  plaatsingPlannen: 'Plaatsing plannen', plaatsingGepland: 'Plaatsing gepland', geplaatst: 'Geplaatst',
  geannuleerd: 'Geannuleerd', concept: 'Concept', gepubliceerd: 'Gepubliceerd', gearchiveerd: 'Gearchiveerd',
  open: 'Open', uitgevoerd: 'Uitgevoerd', vervallen: 'Vervallen',
  besteld: 'Besteld', voorbehandeling: 'Voorbehandeling', lakwerk: 'Lakwerk',
  inVoorbereiding: 'In voorbereiding', inUitvoering: 'In uitvoering',
  externInBehandeling: 'Extern in behandeling', afgerond: 'Afgerond',
  gepland: 'Gepland', bevestigd: 'Bevestigd',
  klantGetekend: 'Klant getekend', verwerktInFacturatie: 'Verwerkt in facturatie',
  gemeld: 'Gemeld', ingepland: 'Ingepland', behandeld: 'Behandeld',
  zichtbaar: 'Zichtbaar', verkocht: 'Verkocht', verborgen: 'Verborgen', gesloten: 'Gesloten',
  nogGeenFotos: "Nog geen foto's", linkVerstuurd: 'Uploadlink verstuurd', fotosOntvangen: "Foto's ontvangen",
  gefactureerd: 'Gefactureerd'
}
export function Badge({ status }: { status: string }) {
  return (
    <span className={clsx('inline-flex items-center rounded-chip px-2 py-0.5 text-xs font-semibold',
      badgeStijl[statusToon[status] ?? 'neutraal'])}>
      {statusTekst[status] ?? status}
    </span>
  )
}

/* Selectievak in de huisstijl (geen ruwe browservinkjes, platformbreed). */
export function Selectievak({ checked, onChange, children, className, disabled }:
  { checked: boolean; onChange: (v: boolean) => void; children: ReactNode; className?: string; disabled?: boolean }) {
  return (
    <label className={clsx('flex items-start gap-2.5 text-sm text-inkt-body', disabled ? 'cursor-not-allowed text-inkt-muted' : 'cursor-pointer', className)}>
      <span aria-hidden="true"
        className={clsx('mt-px flex h-[18px] w-[18px] flex-none items-center justify-center rounded-[6px] border text-[11px] font-bold transition',
          checked ? 'border-bronze-500 bg-bronze-500 text-forest-950'
            : disabled ? 'border-inkt/15 bg-inkt/[.06] text-transparent' : 'border-inkt/25 bg-transparent text-transparent')}>
        ✓
      </span>
      <input type="checkbox" checked={checked} disabled={disabled} onChange={e => onChange(e.target.checked)} className="sr-only" />
      <span>{children}</span>
    </label>
  )
}

export function Eyebrow({ children }: { children: ReactNode }) {
  return <div className="text-[11px] font-bold uppercase tracking-[0.2em] text-bronze-600">{children}</div>
}

export function PaginaKop({ eyebrow, titel, actie, naTitel }: { eyebrow?: string; titel: string; actie?: ReactNode; naTitel?: ReactNode }) {
  return (
    <div className="mb-6 flex items-end justify-between gap-4">
      <div>
        {eyebrow && <Eyebrow>{eyebrow}</Eyebrow>}
        <div className="mt-1 flex flex-wrap items-baseline gap-x-4 gap-y-1">
          <h1 className="text-[32px] font-medium leading-none tracking-tight text-inkt">{titel}</h1>
          {naTitel}
        </div>
      </div>
      {actie}
    </div>
  )
}

export function Paneel({ titel, actie, children, className }:
  { titel?: ReactNode; actie?: ReactNode; children: ReactNode; className?: string }) {
  return (
    <section className={clsx('rounded-card border border-inkt/[.07] bg-vlak-surface shadow-sm', className)}>
      {(titel || actie) && (
        <header className="flex items-center justify-between border-b border-inkt/[.07] px-5 py-3">
          {titel && <h2 className="font-sans text-base font-semibold text-inkt">{titel}</h2>}
          {actie}
        </header>
      )}
      <div className="p-5">{children}</div>
    </section>
  )
}

export function Kerncijfer({ label, waarde }: { label: string; waarde: string | number }) {
  return (
    <div className="rounded-card border border-inkt/[.07] bg-vlak-surface px-4 py-3">
      <div className="text-[11px] font-bold uppercase tracking-[0.08em] text-stone2-700">{label}</div>
      <div className="cijfers mt-1 font-display text-2xl font-semibold text-inkt">{waarde}</div>
    </div>
  )
}

export function LegeStaat({ titel, tekst, actie }: { titel: string; tekst: string; actie?: ReactNode }) {
  return (
    <div className="flex flex-col items-center gap-3 py-16 text-center">
      <div className="flex h-12 w-12 items-center justify-center border-[1.4px] border-inkt/40 font-display text-2xl">P</div>
      <div>
        <div className="font-display text-xl text-inkt">{titel}</div>
        <p className="mt-1 text-sm text-inkt-muted">{tekst}</p>
      </div>
      {actie}
    </div>
  )
}

// donkereKop: titel op een bosgroene balk zoals de contactkop, met onderTitel ernaast (Tom 7 dec).
// extraBreed: voor formulieren in twee kolommen.
export function Modaal({ open, titel, children, onSluit, breed, extraBreed, donkereKop, onderTitel }:
  { open: boolean; titel: string; children: ReactNode; onSluit: () => void; breed?: boolean
    extraBreed?: boolean; donkereKop?: boolean; onderTitel?: string }) {
  const venster = useRef<HTMLDivElement>(null)
  // Elk pop-upvenster sluit met Esc (globale luisteraar, niet afhankelijk van focus)
  // en met het sluitkruisje. Klikken op de achtergrond sluit ook.
  useEffect(() => {
    if (!open) return
    // Bij gestapelde vensters sluit Esc enkel het bovenste.
    const onKey = (e: KeyboardEvent) => {
      if (e.key !== 'Escape') return
      const open = document.querySelectorAll('[role="dialog"]')
      if (open.length && open[open.length - 1] !== venster.current) return
      onSluit()
    }
    document.addEventListener('keydown', onKey)
    document.body.style.overflow = 'hidden'
    return () => { document.removeEventListener('keydown', onKey); document.body.style.overflow = '' }
  }, [open, onSluit])
  if (!open) return null
  return (
    // Vensters hangen vast aan de bovenkant: wordt de inhoud langer (bv. Particulier naar Bedrijf),
    // dan groeit het venster naar onder en verspringt de bovenrand niet (Tom 10 dec, TS-04 L22).
    <div className="fixed inset-0 z-50 flex items-start justify-center overflow-y-auto bg-forest-950/50 p-4 pt-[8vh]" onClick={onSluit}>
      <div ref={venster} role="dialog" aria-modal="true" aria-label={titel}
        className={clsx('relative max-h-[86vh] w-full overflow-y-auto overflow-x-hidden rounded-card text-left bg-vlak-surface shadow-xl',
          // Bij een donkere kop geen lichte rand: die gaf een wit lijntje rond de balk (Tom 8 dec).
          donkereKop ? 'p-0' : 'border border-inkt/10 p-6', extraBreed ? 'max-w-5xl' : breed ? 'max-w-2xl' : 'max-w-lg')}
        onClick={e => e.stopPropagation()}>
        <button type="button" onClick={onSluit} aria-label="Sluiten"
          className={clsx('focusring absolute right-4 top-4 z-10 flex h-8 w-8 items-center justify-center rounded-control text-xl leading-none',
            donkereKop ? 'text-[#CFC6AD] hover:bg-white/10 hover:text-white' : 'text-inkt-muted hover:bg-inkt/[.06] hover:text-inkt')}>×</button>
        {donkereKop ? (
          <div className="-mb-px flex items-baseline gap-4 bg-[#2A3329] px-6 py-4 pr-14">
            <h2 className="font-display text-2xl font-medium text-[#F4EEE1]">{titel}</h2>
            {onderTitel && <span className="text-sm text-[#C9BC9C]">{onderTitel}</span>}
          </div>
        ) : <h2 className="mb-4 pr-9 font-display text-2xl font-medium text-inkt">{titel}</h2>}
        {children}
      </div>
    </div>
  )
}

// Met onSluit krijgt de melding een kruisje om ze weg te klikken (Tom 7 dec).
export function Melding({ soort, children, onSluit }: { soort: 'ok' | 'info' | 'fout'; children: ReactNode; onSluit?: () => void }) {
  const stijl = {
    ok: 'border-olive-500/40 bg-olive-500/10 text-olive-600',
    info: 'border-bronze-500/40 bg-bronze-500/10 text-bronze-600',
    fout: 'border-corten-500/40 bg-corten-500/10 text-corten-600'
  }
  if (!onSluit) return <div className={clsx('rounded-control border px-3 py-2 text-sm', stijl[soort])}>{children}</div>
  return (
    <div className={clsx('flex items-start gap-3 rounded-control border px-3 py-2 text-sm', stijl[soort])}>
      <div className="min-w-0 flex-1">{children}</div>
      <button type="button" onClick={onSluit} aria-label="Melding sluiten" title="Sluiten"
        className="focusring -mr-1 flex h-6 w-6 flex-none items-center justify-center rounded-control opacity-70 transition hover:bg-black/5 hover:opacity-100">
        <X size={15} /></button>
    </div>
  )
}

export function Th({ children, rechts, midden }: { children?: ReactNode; rechts?: boolean; midden?: boolean }) {
  return <th className={clsx('bg-vlak-raised px-3 py-2 text-left text-[12px] font-bold uppercase tracking-[0.06em] text-stone2-700 first:rounded-l-control last:rounded-r-control', rechts && 'text-right', midden && 'text-center')}>{children}</th>
}
export function Td({ children, rechts, className }: { children?: ReactNode; rechts?: boolean; className?: string }) {
  return <td className={clsx('border-b border-inkt/[.06] px-3 py-2.5 text-sm', rechts && 'cijfers text-right', className)}>{children}</td>
}


/* Esc annuleert overal een bewerking die op de pagina zelf openstaat (Tom 7 dec,
   platformregel). Een pop-up of zwevend paneel gaat voor: dat sluit eerst met Esc. */
// Esc vraagt eerst of je zeker bent, want wat nog niet bewaard is gaat verloren (Tom 10 dec, TS-05 L42).
// Zonder wijzigingen (gewijzigd = false) annuleert Esc meteen. De vraag zelf staat in EscBevestiging (AppSchil).
const ESC_VRAAG = 'pl-esc-bevestig'
export function useEscAnnuleer(actief: boolean, annuleer: () => void, gewijzigd = true) {
  const terug = useRef(annuleer)
  terug.current = annuleer
  const vuil = useRef(gewijzigd)
  vuil.current = gewijzigd
  useEffect(() => {
    if (!actief) return
    const onKey = (e: KeyboardEvent) => {
      if (e.key !== 'Escape' || e.defaultPrevented) return
      if (document.querySelector('[role="dialog"], [data-zwevend]')) return
      if (vuil.current) window.dispatchEvent(new CustomEvent(ESC_VRAAG, { detail: () => terug.current() }))
      else terug.current()
    }
    document.addEventListener('keydown', onKey)
    return () => document.removeEventListener('keydown', onKey)
  }, [actief])
}

export function EscBevestiging() {
  const [annuleer, zetAnnuleer] = useState<(() => void) | null>(null)
  useEffect(() => {
    const h = (e: Event) => { const f = (e as CustomEvent<() => void>).detail; zetAnnuleer(() => f) }
    window.addEventListener(ESC_VRAAG, h)
    return () => window.removeEventListener(ESC_VRAAG, h)
  }, [])
  return (
    <Modaal open={!!annuleer} titel="Stoppen met bewerken?" onSluit={() => zetAnnuleer(null)}>
      <p className="text-sm text-inkt-body">Wat je nog niet opgeslagen hebt, gaat verloren.</p>
      <div className="mt-6 flex justify-end gap-2">
        <Knop variant="ghost" autoFocus onClick={() => zetAnnuleer(null)}>Verder bewerken</Knop>
        <Knop variant="destructief" onClick={() => { annuleer?.(); zetAnnuleer(null) }}>Niet opslaan</Knop>
      </div>
    </Modaal>
  )
}

/* Platform UX regels (README): rijen zijn klikbaar zonder Openen knoppen en
   bewerken start altijd bewust via het potlood, met Opslaan en Annuleren. */
export const rijKlik = 'cursor-pointer transition hover:bg-bronze-500/[.08]'

export function PotloodKnop({ onClick, label = 'Bewerken' }: { onClick: () => void; label?: string }) {
  return (
    <button type="button" onClick={onClick} aria-label={label} title={label}
      className="focusring flex h-8 w-8 items-center justify-center rounded-control text-inkt-muted hover:bg-bronze-500/10 hover:text-bronze-600">
      <Pencil size={15} strokeWidth={1.8} />
    </button>
  )
}

/* Plus voor iets nieuws aanmaken, potlood voor iets bestaands bewerken. */
export function PlusKnop({ onClick, label = 'Toevoegen' }: { onClick: () => void; label?: string }) {
  return (
    <button type="button" onClick={onClick} aria-label={label} title={label}
      className="focusring flex h-8 w-8 items-center justify-center rounded-control text-inkt-muted hover:bg-bronze-500/10 hover:text-bronze-600">
      <Plus size={16} strokeWidth={1.8} />
    </button>
  )
}

/* Button text while something is being made: a spinner, and after 2 seconds a note that it can take a moment
   (Tom 14 dec, TS-05 L48): you always see that something is happening. */
export function BezigTekst({ bezig, children, traag = 'Even geduld…' }: { bezig: boolean; children: ReactNode; traag?: string }) {
  const [lang, zetLang] = useState(false)
  useEffect(() => {
    if (!bezig) { zetLang(false); return }
    const t = window.setTimeout(() => zetLang(true), 2000)
    return () => window.clearTimeout(t)
  }, [bezig])
  if (!bezig) return <>{children}</>
  return <span className="inline-flex items-center gap-1.5"><Loader2 size={14} className="animate-spin" aria-hidden="true" />{lang ? traag : 'Bezig…'}</span>
}

export function VuilbakKnop({ onClick, label = 'Verwijderen' }: { onClick: () => void; label?: string }) {
  return (
    <button type="button" onClick={onClick} aria-label={label} title={label}
      className="focusring flex h-8 w-8 items-center justify-center rounded-control text-inkt-muted hover:bg-corten-600/10 hover:text-corten-600">
      <Trash2 size={15} strokeWidth={1.8} />
    </button>
  )
}
