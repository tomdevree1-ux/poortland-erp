// Snelle uitleg bij elke knop (Tom 8 dec): de tooltip van de browser verschijnt pas na ongeveer
// een seconde. Dit toont de tekst van elk title attribuut na 150 ms, in de huisstijl, platformbreed.
// Het title attribuut wordt tijdens het tonen even data-titel, zodat de browser niet dubbel toont.

const VERTRAGING = 150
let tip: HTMLDivElement | null = null
let doel: HTMLElement | null = null
let wacht: number | undefined

function tipElement() {
  if (tip) return tip
  tip = document.createElement('div')
  tip.setAttribute('role', 'tooltip')
  tip.style.cssText = 'position:fixed;z-index:90;pointer-events:none;max-width:280px;padding:5px 9px;border-radius:6px;' +
    'background:#F4EEE1;color:#2A3329;border:1px solid rgba(42,51,41,.18);box-shadow:0 4px 14px rgba(42,51,41,.18);' +
    'font-size:12.5px;font-weight:600;line-height:1.35;opacity:0;transition:opacity .12s;white-space:pre-line'
  document.body.appendChild(tip)
  return tip
}

function verberg() {
  window.clearTimeout(wacht)
  if (doel?.dataset.titel !== undefined) { doel.setAttribute('title', doel.dataset.titel); delete doel.dataset.titel }
  doel = null
  if (tip) tip.style.opacity = '0'
}

function toon(el: HTMLElement) {
  const tekst = el.dataset.titel
  if (!tekst || !el.isConnected) return
  const t = tipElement()
  t.textContent = tekst
  const r = el.getBoundingClientRect()
  const b = t.getBoundingClientRect()
  let top = r.top - b.height - 6
  if (top < 4) top = r.bottom + 6
  const links = Math.max(4, Math.min(r.left + r.width / 2 - b.width / 2, window.innerWidth - b.width - 4))
  t.style.top = `${top}px`
  t.style.left = `${links}px`
  t.style.opacity = '1'
}

function start(e: Event) {
  const el = (e.target as Element | null)?.closest?.('[title]') as HTMLElement | null
  if (!el || el === doel) return
  const tekst = el.getAttribute('title')
  if (!tekst) return
  verberg()
  doel = el
  el.dataset.titel = tekst
  el.removeAttribute('title')
  wacht = window.setTimeout(() => toon(el), VERTRAGING)
}

function stop(e: Event) {
  if (!doel) return
  const naar = (e as PointerEvent).relatedTarget as Node | null
  if (naar && doel.contains(naar)) return
  verberg()
}

export function installeerTooltips() {
  if (typeof document === 'undefined' || (window as { __tooltips?: boolean }).__tooltips) return
  ;(window as { __tooltips?: boolean }).__tooltips = true
  document.addEventListener('pointerover', start)
  document.addEventListener('pointerout', stop)
  document.addEventListener('focusin', start)
  document.addEventListener('focusout', stop)
  document.addEventListener('pointerdown', verberg, true)
  window.addEventListener('scroll', verberg, true)
}
