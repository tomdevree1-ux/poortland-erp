import { useEffect, useRef, useState } from 'react'
import { Knop } from '../ui'

/* Signature pad for finger, stylus or mouse (TS-09 L09). Sharp on a retina iPad (devicePixelRatio),
   the line follows the pen pressure, and once an Apple Pencil is used the palm (touch) is ignored. */
export default function SignatuurVlak({ label, bijWijziging }: { label: string; bijWijziging: (png: string | null) => void }) {
  const ref = useRef<HTMLCanvasElement>(null)
  const actief = useRef<number | null>(null)
  const pen = useRef(false)
  const vorige = useRef<{ x: number; y: number; w: number } | null>(null)
  const getekend = useRef(false)
  const [leeg, zetLeeg] = useState(true)

  useEffect(() => {
    const c = ref.current!
    const dpr = window.devicePixelRatio || 1
    const r = c.getBoundingClientRect()
    c.width = Math.round(r.width * dpr); c.height = Math.round(r.height * dpr)
    const ctx = c.getContext('2d')!
    ctx.scale(dpr, dpr); ctx.lineCap = 'round'; ctx.lineJoin = 'round'; ctx.strokeStyle = '#141C15'
  }, [])

  const pos = (e: React.PointerEvent<HTMLCanvasElement>) => {
    const r = e.currentTarget.getBoundingClientRect()
    const druk = e.pointerType === 'pen' && e.pressure > 0 ? e.pressure : 0.5
    return { x: e.clientX - r.left, y: e.clientY - r.top, w: 1.1 + druk * 2.8 }
  }
  function start(e: React.PointerEvent<HTMLCanvasElement>) {
    if (e.pointerType === 'pen') pen.current = true
    else if (e.pointerType === 'touch' && pen.current) return // palm rejection
    if (actief.current !== null) return
    e.preventDefault()
    actief.current = e.pointerId
    e.currentTarget.setPointerCapture(e.pointerId)
    vorige.current = pos(e)
  }
  function beweeg(e: React.PointerEvent<HTMLCanvasElement>) {
    if (actief.current !== e.pointerId || !vorige.current) return
    const ctx = e.currentTarget.getContext('2d')!
    const p = pos(e)
    ctx.lineWidth = (vorige.current.w + p.w) / 2
    ctx.beginPath(); ctx.moveTo(vorige.current.x, vorige.current.y); ctx.lineTo(p.x, p.y); ctx.stroke()
    vorige.current = p
    if (!getekend.current) { getekend.current = true; zetLeeg(false) }
  }
  function stop(e: React.PointerEvent<HTMLCanvasElement>) {
    if (actief.current !== e.pointerId) return
    actief.current = null; vorige.current = null
    if (getekend.current) bijWijziging(ref.current!.toDataURL('image/png'))
  }
  function wis() {
    const c = ref.current!, ctx = c.getContext('2d')!
    ctx.save(); ctx.setTransform(1, 0, 0, 1, 0, 0); ctx.clearRect(0, 0, c.width, c.height); ctx.restore()
    getekend.current = false; zetLeeg(true); bijWijziging(null)
  }

  return (
    <div>
      <div className="mb-1.5 flex items-center justify-between">
        <span className="text-sm font-semibold text-inkt-body">{label}</span>
        <Knop type="button" variant="ghost" className="h-8 px-3 text-xs" onClick={wis} disabled={leeg}>Wissen</Knop>
      </div>
      <div className="relative">
        <canvas ref={ref} onPointerDown={start} onPointerMove={beweeg} onPointerUp={stop} onPointerCancel={stop}
          style={{ touchAction: 'none' }}
          className="block h-52 w-full select-none rounded-control border border-inkt/20 bg-white" />
        {leeg && <span className="pointer-events-none absolute inset-x-6 bottom-10 border-b border-dashed border-inkt/20 pb-1 text-xs text-inkt-muted">Teken hier</span>}
      </div>
    </div>
  )
}
