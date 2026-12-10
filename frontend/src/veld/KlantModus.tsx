import { useState } from 'react'
import { clsx } from 'clsx'
import { Invoer, Knop, Melding, Selectievak, TekstVak } from '../ui'
import { leeg } from '../lib/formaat'
import type { WerkbonRegelRij, WerkbonRij } from '../lib/types'
import SignatuurVlak from './SignatuurVlak'

export interface Ondertekening {
  klantNaam: string; akkoord: boolean; voorbehoud: boolean; voorbehoudTekst: string | null; klantOpmerking: string | null
  handtekeningPng: string; plaatserHandtekeningPng: string
}

/* Customer mode on the iPad (Tom 10 dec, TS-09 L09): a full screen summary without prices or internal notes.
   The customer reads, fills in the name, agrees (optionally with a reservation) and signs; then the iPad goes
   back to the fitter, who signs as well and validates. Only then does anything reach the server. */
export default function KlantModus({ bon, titel, gepland, bezig, fout, bijSluit, bijValideer }: {
  bon: WerkbonRij; titel: string; gepland: string; bezig: boolean; fout?: string
  bijSluit: () => void; bijValideer: (o: Ondertekening) => void
}) {
  const opdracht: WerkbonRegelRij[] = bon.regels.filter(r => r.opdracht)
  const meldingen: WerkbonRegelRij[] = bon.regels.filter(r => !r.opdracht)
  const [stap, zetStap] = useState<'klant' | 'plaatser'>('klant')
  const [naam, zetNaam] = useState('')
  const [akkoord, zetAkkoord] = useState(false)
  const [voorbehoud, zetVoorbehoud] = useState(false)
  const [voorbehoudTekst, zetVoorbehoudTekst] = useState('')
  const [opmerking, zetOpmerking] = useState('')
  const [klantPng, zetKlantPng] = useState<string | null>(null)
  const [plaatserPng, zetPlaatserPng] = useState<string | null>(null)
  const klantKlaar = !!naam.trim() && akkoord && !!klantPng && (!voorbehoud || !!voorbehoudTekst.trim())

  return (
    <div className="fixed inset-0 z-50 overflow-y-auto bg-vlak-canvas">
      <div className="mx-auto max-w-3xl space-y-6 px-5 py-8">
        <header>
          <div className="text-xs font-semibold uppercase tracking-[0.14em] text-bronze-600">Poortland · werkbon</div>
          <h1 className="mt-1 text-2xl font-semibold text-inkt">{titel}{bon.project?.nummer ? ` · dossier ${bon.project.nummer}` : ''}</h1>
          <p className="mt-1 text-sm text-inkt-muted">{[bon.project?.werfadres, gepland].filter(Boolean).join(' · ')}</p>
        </header>
        {fout && <Melding soort="fout">{fout}</Melding>}

        {stap === 'klant' ? (
          <>
            <section className="rounded-card border border-inkt/[.07] bg-vlak-surface p-5">
              <h2 className="mb-3 text-base font-semibold text-inkt">Uitgevoerde werken</h2>
              {opdracht.length === 0 ? <p className="text-sm text-inkt-muted">Geen opdrachtlijnen.</p> : (
                <ul className="space-y-1.5 text-sm">
                  {opdracht.map(r => (
                    <li key={r.id} className="flex items-start gap-3">
                      <span className={clsx('mt-0.5 flex h-5 w-5 flex-none items-center justify-center rounded-[6px] text-xs font-bold',
                        r.uitgevoerd ? 'bg-olive-500 text-white' : 'border border-bronze-500 text-bronze-600')}>{r.uitgevoerd ? '✓' : '!'}</span>
                      <span>
                        <span className="text-inkt-body">{r.omschrijving}</span>
                        {r.aantal != null && r.aantal !== 1 && <span className="text-inkt-muted"> · {r.aantal} {leeg(r.eenheid)}</span>}
                        {!r.uitgevoerd && r.nietUitgevoerdReden && <span className="block text-xs text-bronze-600">Nog uit te voeren · {r.nietUitgevoerdReden}</span>}
                      </span>
                    </li>
                  ))}
                </ul>
              )}
              {meldingen.length > 0 && (
                <>
                  <h3 className="mb-2 mt-5 text-sm font-semibold text-inkt">Bijkomend gemeld</h3>
                  <ul className="space-y-1 text-sm">
                    {meldingen.map(r => (
                      <li key={r.id} className="flex items-center gap-2">
                        <span className="rounded-chip bg-bronze-500/15 px-1.5 py-0.5 text-xs font-semibold text-bronze-600">{r.soort === 'meerwerk' ? 'Meerwerk' : r.soort === 'materiaal' ? 'Materiaal' : 'Werk'}</span>
                        <span className="text-inkt-body">{r.omschrijving}</span>
                        {r.aantal != null && <span className="text-inkt-muted">· {r.aantal} {leeg(r.eenheid)}</span>}
                      </li>
                    ))}
                  </ul>
                </>
              )}
              {bon.opmerkingKlant && (
                <div className="mt-5 rounded-control bg-vlak-sunken px-3 py-2 text-sm text-inkt-body">
                  <span className="font-semibold">Opmerking van de plaatser:</span> {bon.opmerkingKlant}
                </div>
              )}
            </section>

            <section className="space-y-4 rounded-card border border-inkt/[.07] bg-vlak-surface p-5">
              <Invoer label="Uw naam" value={naam} onChange={e => zetNaam(e.target.value)} autoComplete="name" />
              <Selectievak checked={akkoord} onChange={zetAkkoord}>Ik bevestig dat de werken hierboven uitgevoerd zijn.</Selectievak>
              <Selectievak checked={voorbehoud} onChange={zetVoorbehoud}>Ik teken onder voorbehoud.</Selectievak>
              {voorbehoud && <TekstVak label="Voorbehoud" rows={2} value={voorbehoudTekst} onChange={e => zetVoorbehoudTekst(e.target.value)}
                placeholder="Wat is er niet in orde?" />}
              <Invoer label="Opmerking" optioneel value={opmerking} onChange={e => zetOpmerking(e.target.value)} />
              <SignatuurVlak label="Handtekening klant" bijWijziging={zetKlantPng} />
            </section>

            <div className="flex flex-wrap items-center justify-between gap-3">
              <Knop variant="ghost" onClick={bijSluit}>Teruggeven aan de ploeg</Knop>
              <Knop variant="primair" disabled={!klantKlaar} onClick={() => zetStap('plaatser')}>Akkoord · geef terug aan de plaatser</Knop>
            </div>
          </>
        ) : (
          <>
            <section className="space-y-4 rounded-card border border-inkt/[.07] bg-vlak-surface p-5">
              <p className="text-sm text-inkt-body">
                Getekend door <span className="font-semibold">{naam.trim()}</span>{voorbehoud ? ', onder voorbehoud' : ''}. Teken als plaatser en valideer.
                De klant krijgt de werkbon meteen als pdf per mail.
              </p>
              <SignatuurVlak label="Handtekening plaatser" bijWijziging={zetPlaatserPng} />
            </section>
            <div className="flex flex-wrap items-center justify-between gap-3">
              <Knop variant="ghost" onClick={() => zetStap('klant')} disabled={bezig}>Terug naar de klant</Knop>
              <Knop variant="primair" disabled={!plaatserPng || bezig}
                onClick={() => bijValideer({
                  klantNaam: naam.trim(), akkoord, voorbehoud, voorbehoudTekst: voorbehoud ? voorbehoudTekst.trim() : null,
                  klantOpmerking: opmerking.trim() || null, handtekeningPng: klantPng!, plaatserHandtekeningPng: plaatserPng!
                })}>{bezig ? 'Bezig…' : 'Valideren en versturen'}</Knop>
            </div>
          </>
        )}
      </div>
    </div>
  )
}
