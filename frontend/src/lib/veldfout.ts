// Veldfouten platformbreed (Tom 8 dec): elke melding staat onder het veld waar ze over gaat,
// en dat veld geeft een buzzer (kort schudden, op een telefoon ook even trillen).

export function buzz(el: Element | null | undefined) {
  if (!el || typeof (el as HTMLElement).animate !== 'function') return
  if (!window.matchMedia?.('(prefers-reduced-motion: reduce)').matches)
    (el as HTMLElement).animate(
      [{ transform: 'translateX(0)' }, { transform: 'translateX(-6px)' }, { transform: 'translateX(6px)' },
        { transform: 'translateX(-4px)' }, { transform: 'translateX(4px)' }, { transform: 'translateX(0)' }],
      { duration: 360, easing: 'ease-in-out' })
  try { navigator.vibrate?.(60) } catch { /* niet ondersteund */ }
}

/* Zet een melding onder een veld van Invoer of TekstVak. Het veld draagt data-veld="<naam>"
   (of je geeft het element zelf). Geeft false als het veld niet op het scherm staat; dan
   toont de pagina de melding zoals voorheen bovenaan. */
export function meldVeldFout(doel: string | Element | null | undefined, tekst: string): boolean {
  const el = typeof doel === 'string' ? document.querySelector(`[data-veld="${CSS.escape(doel)}"]`) : doel
  if (!(el instanceof HTMLInputElement || el instanceof HTMLTextAreaElement)) return false
  el.setCustomValidity(tekst)
  el.reportValidity()
  el.focus({ preventScroll: true })
  el.scrollIntoView({ block: 'center', behavior: 'smooth' })
  return true
}
