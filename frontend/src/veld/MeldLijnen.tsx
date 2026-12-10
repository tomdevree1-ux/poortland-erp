import { useEffect, useRef, useState } from 'react'
import { api } from '../lib/api'
import type { WerkbonRegelRij } from '../lib/types'
import { Selecteer, Td, Th, VuilbakKnop } from '../ui'

type Soort = 'materiaal' | 'meerwerk' | 'uitgevoerd_werk'
interface Rij { sleutel: string; id?: string; soort: Soort; omschrijving: string; aantal: string; bewaard: string }
const sleutelVan = () => Math.random().toString(36).slice(2)
const leegRij = (soort: Soort = 'materiaal'): Rij => ({ sleutel: sleutelVan(), soort, omschrijving: '', aantal: '', bewaard: '' })
const inhoud = (r: Rij) => JSON.stringify([r.soort, r.omschrijving.trim(), r.soort === 'materiaal' ? r.aantal : ''])

/* Report back in the field (Tom 10 dec, TS-09 L10): one line per report, chosen per line with the dropdown.
   Materiaal: free text with a quantity behind it. Meerwerk: only what extra work it was. Everything on one line.
   A line saves when you leave it; as soon as you type in the blank last line, the next blank one is ready. */
export default function MeldLijnen({ bonId, meldingen, bewerkbaar, bijFout, bijGewijzigd }: {
  bonId: string; meldingen: WerkbonRegelRij[]; bewerkbaar: boolean
  bijFout: (f: unknown) => void; bijGewijzigd: () => void
}) {
  const [rijen, zetRijen] = useState<Rij[]>([])
  const wortel = useRef<HTMLDivElement>(null)
  useEffect(() => {
    zetRijen([...meldingen.map(m => {
      const r: Rij = { sleutel: m.id, id: m.id, soort: m.soort as Soort, omschrijving: m.omschrijving, aantal: m.aantal != null ? String(m.aantal) : '', bewaard: '' }
      return { ...r, bewaard: inhoud(r) }
    }), leegRij()])
  }, [bonId]) // eslint-disable-line react-hooks/exhaustive-deps

  function zet(sleutel: string, deel: Partial<Rij>) {
    zetRijen(l => {
      const nieuw = l.map(r => r.sleutel === sleutel ? { ...r, ...deel } : r)
      const laatste = nieuw[nieuw.length - 1]
      return laatste.omschrijving.trim() || laatste.aantal ? [...nieuw, leegRij(laatste.soort)] : nieuw
    })
  }
  async function bewaar(sleutel: string) {
    const r = rijen.find(x => x.sleutel === sleutel)
    if (!r || !r.omschrijving.trim() || inhoud(r) === r.bewaard) return
    const aantal = r.soort === 'materiaal' && r.aantal !== '' ? Number(r.aantal.replace(',', '.')) : null
    const vast = inhoud(r)
    try {
      if (r.id) await api.put(`/werkbonregels/${r.id}`, { soort: r.soort, omschrijving: r.omschrijving.trim(), aantal })
      else {
        const res = await api.post<{ id: string }>(`/werkbonnen/${bonId}/regels`, { soort: r.soort, omschrijving: r.omschrijving.trim(), aantal })
        zetRijen(l => l.map(x => x.sleutel === sleutel ? { ...x, id: res.id } : x))
      }
      zetRijen(l => l.map(x => x.sleutel === sleutel ? { ...x, bewaard: vast } : x))
      bijGewijzigd()
    } catch (f) { bijFout(f) }
  }
  async function verwijder(r: Rij) {
    zetRijen(l => l.filter(x => x.sleutel !== r.sleutel))
    if (r.id) try { await api.del(`/werkbonregels/${r.id}`); bijGewijzigd() } catch (f) { bijFout(f) }
  }
  // Enter jumps to the text of the next line.
  function volgende(i: number) {
    window.setTimeout(() => wortel.current?.querySelectorAll<HTMLInputElement>('input[data-meld]')[i + 1]?.focus(), 0)
  }

  if (!bewerkbaar)
    return meldingen.length === 0 ? <p className="text-sm text-inkt-muted">Niets gemeld.</p> : (
      // Read only: the same columns as while editing, the quantity in its own column (Tom 10 dec, TS-09 L21).
      <table className="w-full table-fixed border-separate border-spacing-0 text-sm">
        <colgroup><col className="w-40" /><col /><col className="w-28" /></colgroup>
        <thead><tr><Th>Soort</Th><Th>Omschrijving</Th><Th rechts>Aantal</Th></tr></thead>
        <tbody>
          {meldingen.map(r => (
            <tr key={r.id}>
              <Td><span className="rounded-chip bg-bronze-500/15 px-1.5 py-0.5 text-xs font-semibold text-bronze-600">{r.soort === 'meerwerk' ? 'Meerwerk' : r.soort === 'materiaal' ? 'Materiaal' : 'Uitgevoerd werk'}</span></Td>
              <Td className="text-inkt-body">{r.omschrijving}</Td>
              <Td rechts>{r.aantal != null ? `${String(r.aantal).replace('.', ',')}${r.eenheid ? ` ${r.eenheid}` : ''}` : <span className="text-inkt-faint">—</span>}</Td>
            </tr>
          ))}
        </tbody>
      </table>
    )

  return (
    <div ref={wortel} className="space-y-2">
      {rijen.map((r, i) => (
        <div key={r.sleutel} className="grid grid-cols-[10rem_1fr_7rem_2rem] items-center gap-2"
          onBlur={e => { if (!e.currentTarget.contains(e.relatedTarget as Node | null)) bewaar(r.sleutel) }}>
          <Selecteer value={r.soort} onChange={e => zet(r.sleutel, { soort: e.target.value as Soort })}>
            <option value="materiaal">Materiaal</option>
            <option value="meerwerk">Meerwerk</option>
            {r.soort === 'uitgevoerd_werk' && <option value="uitgevoerd_werk">Uitgevoerd werk</option>}
          </Selecteer>
          <input data-meld value={r.omschrijving} onChange={e => zet(r.sleutel, { omschrijving: e.target.value })}
            onKeyDown={e => { if (e.key === 'Enter') { e.preventDefault(); bewaar(r.sleutel); volgende(i) } }}
            placeholder={r.soort === 'meerwerk' ? 'Welk meerwerk?' : 'Welk materiaal?'}
            className={`focusring h-10 w-full rounded-control border border-inkt/15 bg-vlak-surface px-3 text-[15px] text-inkt placeholder:text-inkt-faint ${r.soort === 'materiaal' ? '' : 'col-span-2'}`} />
          {r.soort === 'materiaal' && (
            <input value={r.aantal} inputMode="decimal" placeholder="Aantal" onChange={e => zet(r.sleutel, { aantal: e.target.value })}
              onKeyDown={e => { if (e.key === 'Enter') { e.preventDefault(); bewaar(r.sleutel); volgende(i) } }}
              className="focusring h-10 w-full rounded-control border border-inkt/15 bg-vlak-surface px-3 text-right text-[15px] text-inkt placeholder:text-inkt-faint" />
          )}
          {r.id || r.omschrijving ? <VuilbakKnop onClick={() => verwijder(r)} /> : <span />}
        </div>
      ))}
    </div>
  )
}
