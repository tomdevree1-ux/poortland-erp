import { useEffect, useRef, useState } from 'react'
import CommunicatieLijst from '../CommunicatieLijst'
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { useNavigate, useParams, useSearch } from '@tanstack/react-router'
import { clsx } from 'clsx'
import { api } from '../lib/api'
import { useZoekterm } from '../lib/zoek'
import { datum, leeg, persoon, weergaveNaam } from '../lib/formaat'
import type { Klant, Lead } from '../lib/types'
import { Badge, Invoer, Knop, Melding, Modaal, PaginaKop, Paneel, PotloodKnop, Selecteer, Selectievak, TekstVak, statusTekst } from '../ui'
import { timingOpties, typeAanvraagOpties } from './Leads'
import { ContactpersonenPaneel, toonOntvangerMeteen } from './ContactpersonenPaneel'
import { groepeerWizard, wizardLabel, wizardWaarde, type WizardStap } from '../lib/wizardvelden'
import FotoPaneel from './lead/FotoPaneel'
import WizardPaneel from './lead/WizardPaneel'
import OffertesPaneel from './lead/OffertesPaneel'
import ContactHeader, { contactUit, klantBody, KopChip, type ContactGegevens } from '../ContactHeader'
import { BtwInvoer, PostcodeInvoer, vulAan } from '../Opzoeken'

const typeTekst = Object.fromEntries(typeAanvraagOpties)
const timingTekst = Object.fromEntries(timingOpties)

function parseWizard(json?: string): WizardStap[] | null {
  if (!json) return null
  try {
    const data = JSON.parse(json)
    if (Array.isArray(data?.stappen)) return data.stappen as WizardStap[]
    return null
  } catch { return null }
}

export default function LeadDetail() {
  const { leadId } = useParams({ from: '/app/leads/$leadId' })
  const zoek = useSearch({ strict: false }) as { actie?: string }
  const navigeer = useNavigate()
  const qc = useQueryClient()
  const { data: lead } = useQuery({ queryKey: ['lead', leadId], queryFn: () => api.get<Lead>(`/leads/${leadId}`) })
  // SSOT: heeft de lead een klant, dan is de klant de bron van de contactgegevens.
  const { data: klantData } = useQuery({
    queryKey: ['klant', lead?.klantId],
    queryFn: () => api.get<{ klant: Klant }>(`/klanten/${lead!.klantId}`),
    enabled: !!lead?.klantId
  })
  const [omzetOpen, zetOmzetOpen] = useState(false)
  const [verliesOpen, zetVerliesOpen] = useState(false)
  const [verwijderOpen, zetVerwijderOpen] = useState(false)
  const [bewerkOpen, zetBewerkOpen] = useState(false)
  const [fout, zetFout] = useState<string>()
  const { data: mij } = useQuery({
    queryKey: ['mij'],
    queryFn: () => api.get<{ rollen: string[] }>('/medewerkers/mij'),
    staleTime: 5 * 60 * 1000
  })
  const isBeheerder = mij?.rollen.includes('beheerder') ?? false
  const hoofdOntvanger = useMutation({
    mutationFn: () => api.put(`/leads/${leadId}/offerte-ontvanger`, { contactpersoonId: null }),
    onMutate: () => toonOntvangerMeteen(qc, `/leads/${leadId}`, null),
    onError: f => { zetFout((f as Error).message); void qc.invalidateQueries({ queryKey: ['lead', leadId] }) }
  })
  const ververs = () => { zetFout(undefined); qc.invalidateQueries({ queryKey: ['lead', leadId] }) }
  // Bewerkbaar zolang de lead op het bord loopt: niet gewonnen, niet verloren, niet gearchiveerd.
  const bewerkbaar = !!lead && lead.status !== 'gewonnen' && lead.status !== 'verloren' && !lead.gearchiveerdOp

  const wijzig = useMutation({
    mutationFn: (deel: Record<string, unknown>) => api.patch<Lead>(`/leads/${leadId}`, deel),
    onSuccess: () => { ververs(); zetBewerkOpen(false); zetWizardOpen(false) },
    onError: f => zetFout((f as Error).message)
  })
  const [wizardOpen, zetWizardOpen] = useState(false)
  const [wizardVorm, zetWizardVorm] = useState<WizardStap[] | null>(null)

  const [vorm, zetVorm] = useState<{ naam: string; voornaam: string; email: string; telefoon: string
    klantType: string; bedrijfsnaam: string; btwNummer: string
    straat: string; postcode: string; gemeente: string; typeAanvraag: string; gewensteTiming: string
    opvolgdatum: string; eersteVraag: string } | null>(null)
  function openBewerk() {
    if (!lead) return
    zetVorm({
      naam: lead.naam ?? '', voornaam: lead.voornaam ?? '', email: lead.email ?? '', telefoon: lead.telefoon ?? '',
      klantType: lead.klantType ?? 'particulier', bedrijfsnaam: lead.bedrijfsnaam ?? '', btwNummer: lead.btwNummer ?? '',
      straat: lead.straat ?? '', postcode: lead.postcode ?? '', gemeente: lead.gemeente ?? '', typeAanvraag: lead.typeAanvraag ?? '',
      gewensteTiming: lead.gewensteTiming ?? '',
      opvolgdatum: lead.opvolgdatum ?? '',
      eersteVraag: lead.eersteVraag ?? ''
    })
    zetBewerkOpen(true)
  }


  const [klantKeuze, zetKlantKeuze] = useState('')
  const klantZoek = useZoekterm()
  const { data: klanten } = useQuery({
    queryKey: ['klanten', klantZoek.term],
    queryFn: () => api.get<Klant[]>(`/klanten?${new URLSearchParams(klantZoek.term ? { zoek: klantZoek.term } : {})}`),
    enabled: omzetOpen
  })
  const leegKlant = { type: 'particulier', naam: '', voornaam: '', bedrijfsnaam: '', btwNummer: '', straat: '', postcode: '', gemeente: '', email: '', telefoon: '' }

  // Dubbelcheck: bestaat er al een klant met dit emailadres of deze naam, waarschuw
  // dan voor het aanmaken van een dubbel en bied de bestaande klant meteen aan.
  const { data: dubbelKandidaten } = useQuery({
    queryKey: ['klant-dubbels', lead?.email ?? '', lead?.naam ?? ''],
    queryFn: async () => {
      const zoek = (z: string) => api.get<Klant[]>(`/klanten?${new URLSearchParams({ zoek: z })}`)
      const lijsten = await Promise.all([
        lead?.email ? zoek(lead.email) : Promise.resolve([] as Klant[]),
        lead?.naam ? zoek(lead.naam) : Promise.resolve([] as Klant[])
      ])
      const uniek = new Map<string, Klant>()
      lijsten.flat().forEach(k => uniek.set(k.id, k))
      return [...uniek.values()]
    },
    enabled: omzetOpen && !!lead && !!(lead.email || lead.naam)
  })
  const dubbels = (dubbelKandidaten ?? []).filter(k =>
    (lead?.email && k.email && k.email.toLowerCase() === lead.email.toLowerCase()) ||
    (lead?.naam && k.naam.toLowerCase() === lead.naam.toLowerCase() && (k.voornaam ?? '') === (lead.voornaam ?? '')))
  const [nieuweKlant, zetNieuweKlant] = useState(leegKlant)
  const [omzetModus, zetOmzetModus] = useState<'nieuw' | 'bestaand'>('nieuw')
  const [werf, zetWerf] = useState({ straat: '', postcode: '', gemeente: '' })
  // Standaard is het werfadres gelijk aan het klantadres; aanvinken bij afwijking (Tom 28 nov).
  const [werfAfwijkend, zetWerfAfwijkend] = useState(false)

  // Isolatieregel: bij het wisselen van lead wordt alle formulierstaat gewist
  // zodat gegevens van record A nooit zichtbaar zijn bij record B.
  useEffect(() => {
    zetOmzetOpen(false); zetVerliesOpen(false); zetVerwijderOpen(false); zetBewerkOpen(false)
    zetKlantKeuze(''); klantZoek.zetInvoer(''); zetNieuweKlant(leegKlant); zetWerf({ straat: '', postcode: '', gemeente: '' }); zetWerfAfwijkend(false); zetOmzetModus('nieuw')
    zetReden(''); zetVorm(null); zetFout(undefined)
  }, [leadId])

  // SSOT: het omzetvenster opent altijd vers en vooraf ingevuld vanuit de lead.
  function openOmzetten() {
    if (!lead) return
    zetKlantKeuze(''); klantZoek.zetInvoer(''); zetWerf({ straat: '', postcode: '', gemeente: '' }); zetWerfAfwijkend(false); zetOmzetModus('nieuw')
    zetNieuweKlant({
      ...leegKlant,
      type: lead.klantType === 'bedrijf' ? 'bedrijf' : 'particulier',
      naam: lead.naam ?? '', voornaam: lead.voornaam ?? '',
      bedrijfsnaam: lead.bedrijfsnaam ?? '', btwNummer: lead.btwNummer ?? '',
      straat: lead.straat ?? '', postcode: lead.postcode ?? '', gemeente: lead.gemeente ?? '',
      email: lead.email ?? '', telefoon: lead.telefoon ?? ''
    })
    zetOmzetOpen(true)
  }

  const omzetten = useMutation({
    mutationFn: () => {
      // Het werfadres is standaard het klantadres; enkel bij afwijking vult de verkoper een eigen werfadres in.
      const bestaand = klantKeuze ? klanten?.find(k => k.id === klantKeuze) : null
      const bron = omzetModus === 'bestaand' ? bestaand : nieuweKlant
      const w = werfAfwijkend ? werf
        : { straat: bron?.straat ?? '', postcode: bron?.postcode ?? '', gemeente: bron?.gemeente ?? '' }
      return api.post<{ projectId: string }>(`/leads/${leadId}/omzetten`, {
        klantId: omzetModus === 'bestaand' ? (klantKeuze || null) : null,
        nieuweKlant: omzetModus === 'bestaand' ? null : {
          ...nieuweKlant,
          naam: nieuweKlant.naam || lead?.naam || '',
          voornaam: nieuweKlant.voornaam || lead?.voornaam || null,
          bedrijfsnaam: nieuweKlant.type === 'bedrijf' ? (nieuweKlant.bedrijfsnaam || null) : null,
          btwNummer: nieuweKlant.type === 'bedrijf' ? (nieuweKlant.btwNummer || null) : null,
          gemeente: nieuweKlant.gemeente || lead?.gemeente || null,
          email: nieuweKlant.email || lead?.email || null,
          telefoon: nieuweKlant.telefoon || lead?.telefoon || null
        },
        werfadres: [w.straat, [w.postcode, w.gemeente].filter(Boolean).join(' ')].filter(x => x && x.trim()).join(', '),
        omschrijving: lead?.eersteVraag
      })
    },
    onSuccess: r => navigeer({ to: '/dossiers/$projectId', params: { projectId: r.projectId } }),
    onError: f => zetFout((f as Error).message)
  })
  const [reden, zetReden] = useState('')
  const verliezen = useMutation({
    mutationFn: () => api.post<Lead>(`/leads/${leadId}/verliezen`, { reden }),
    onSuccess: () => { ververs(); zetVerliesOpen(false) },
    onError: f => zetFout((f as Error).message)
  })
  const archiveer = useMutation({
    mutationFn: (herstel: boolean) => api.post(`/leads/${leadId}/${herstel ? 'herstel' : 'archiveer'}`),
    onSuccess: ververs, onError: f => zetFout((f as Error).message)
  })
  const heractiveer = useMutation({
    mutationFn: () => api.post<Lead>(`/leads/${leadId}/heractiveer`, {}),
    onSuccess: ververs, onError: f => zetFout((f as Error).message)
  })
  const verwijderen = useMutation({
    mutationFn: () => api.del(`/leads/${leadId}`),
    onSuccess: () => navigeer({ to: '/leads' }),
    onError: f => zetFout((f as Error).message)
  })

  // Actie-intentie vanuit de leadlijst: eenmalig exact dezelfde flow starten als
  // de knoppen, en de parameter meteen opruimen zodat een refresh niets herhaalt.
  const actieGedaan = useRef(false)
  useEffect(() => {
    if (!lead || actieGedaan.current || !zoek.actie) return
    actieGedaan.current = true
    const a = zoek.actie
    navigeer({ to: '/leads/$leadId', params: { leadId }, search: {}, replace: true })
    if (a === 'omzetten') openOmzetten()
    else if (a === 'verliezen') zetVerliesOpen(true)
    else if (a === 'archiveren') archiveer.mutate(false)
    else if (a === 'herstellen') archiveer.mutate(true)
    else if (a === 'verwijderen') zetVerwijderOpen(true)
  }, [lead, zoek.actie])

  if (!lead) return null
  const bronKlant = lead.klantId ? klantData?.klant : undefined
  // Bewaren gaat naar de bron; de backend houdt klant en gekoppelde leads gelijk.
  const bewaarContact = async (g: ContactGegevens) => {
    try {
      if (lead.klantId && bronKlant) {
        await api.patch(`/klanten/${lead.klantId}`, klantBody(g, bronKlant.communicatietaal))
      } else {
        await api.patch(`/leads/${leadId}`, {
          voornaam: g.voornaam, naam: g.naam, telefoon: g.telefoon, email: g.email,
          straat: g.straat, postcode: g.postcode, gemeente: g.gemeente,
          bedrijfsnaam: g.bedrijf ? g.bedrijfsnaam : '', btwNummer: g.bedrijf ? g.btwNummer : '', communicatietaal: g.taal
        })
      }
      zetFout(undefined)
      await qc.invalidateQueries()
    } catch (f) {
      zetFout((f as Error).message)
      throw f
    }
  }
  const wizard = parseWizard(lead.wizardGegevens)
  const groepen = wizard ? groepeerWizard(wizard) : []
  const openWizardBewerk = () => {
    if (!wizard) return
    zetWizardVorm(wizard.map(s => ({ titel: s.titel, velden: s.velden.map(v => ({ ...v })) })))
    zetWizardOpen(true)
  }
  return (
    <>
      <PaginaKop titel={weergaveNaam(lead) || leeg(lead.email)}
        actie={<div className="flex gap-2">
          {/* Een dossier kan snel manueel; dat verandert de kolom niet (TS-04 sectie 3). */}
          {!lead.gearchiveerdOp && !lead.omgezetProjectId && lead.status !== 'verloren' &&
            <Knop variant="primair" onClick={openOmzetten}>Dossier aanmaken ↗</Knop>}
          {lead.omgezetProjectId &&
            <Knop variant="secundair" onClick={() => navigeer({ to: '/dossiers/$projectId', params: { projectId: lead.omgezetProjectId! } })}>
              Naar het dossier ↗</Knop>}
          {!lead.gearchiveerdOp && lead.status === 'verloren' &&
            <Knop variant="primair" onClick={() => heractiveer.mutate()}>Heractiveren ↺</Knop>}
          {bewerkbaar && <Knop variant="ghost" onClick={() => zetVerliesOpen(true)}>Verliezen</Knop>}
          <Knop variant="neutraal" onClick={() => archiveer.mutate(!!lead.gearchiveerdOp)}>
            {lead.gearchiveerdOp ? 'Herstellen' : 'Archiveren'}
          </Knop>
          {isBeheerder && <Knop variant="destructief" onClick={() => zetVerwijderOpen(true)}>Verwijderen</Knop>}
        </div>} />
      {lead.gearchiveerdOp && <div className="mb-4"><Melding soort="info">
        Deze lead staat in het archief sinds {datum(lead.gearchiveerdOp)}. Herstel hem om verder te werken.
      </Melding></div>}
      {fout && <div className="mb-4"><Melding soort="fout">{fout}</Melding></div>}

      <div className="space-y-6">
        <ContactHeader gegevens={contactUit(bronKlant ?? lead)} bewerkbaar={!lead.gearchiveerdOp}
          onBewaar={bewaarContact}
          // Hoofdcontact ontvangt de offerte zolang geen contactpersoon aangevinkt is (TS-04 L20).
          // Uitvinken kan hier niet: vink dan een contactpersoon aan.
          ontvanger={{ aan: !(lead.contactpersonen ?? []).some(c => c.ontvangtOfferte),
            onZet: aan => { if (aan) hoofdOntvanger.mutate() } }}
          links={<>
            <KopChip>{statusTekst[lead.status] ?? lead.status}</KopChip>
            {lead.statusManueel && lead.status !== 'verloren' && (
              <span className="text-xs text-[#A99E7E]" title="Manueel in deze kolom gezet; ze volgt niet meer automatisch.">manueel</span>
            )}
            <span><span className="font-semibold text-[#E4D6B6]">{leeg(lead.typeAanvraag
              ? lead.typeAanvraag.split(',').map(x => typeTekst[x.trim()] ?? x.trim()).join(', ')
              : null)}</span> · {(bronKlant ? bronKlant.type === 'bedrijf' : lead.klantType === 'bedrijf') ? 'Bedrijf' : 'Particulier'}</span>
          </>} />
        {/* Geen opdrachtgever meer: aannemer, architect of syndicus is een contactpersoon,
            met Maak klant voor een eigen fiche (Tom 8 dec). */}
        <ContactpersonenPaneel basisPad={`/leads/${leadId}`}
          personen={lead.contactpersonen ?? []} onVervers={ververs} onFout={zetFout} />
        {lead.status === 'verloren' && lead.verliesReden && (
          <Melding soort="info">Verloren: {lead.verliesReden}</Melding>
        )}

        {/* Het losse bedrag Prijsraming is weg; de prijsraming is een document in het blok
            Prijsramingen hieronder (Tom 9 dec, TS-04 L18). */}
        <div>
          {/* De opmerking is de tekst van de klant zelf: niet te bewerken, en zonder de
              adresregel die de website ervoor zette (het adres staat in de kop). Tom 6 dec. */}
          <Paneel titel="Opmerking van de klant">
            {(() => {
              const opmerking = (lead.eersteVraag ?? '').split('\n').filter(r => !/^\s*Adres:/i.test(r)).join('\n').trim()
              // Zonder opmerking een duidelijke zin in plaats van een streepje (Tom 6 dec).
              return opmerking
                ? <p className="whitespace-pre-line text-sm leading-relaxed text-inkt-body">{opmerking}</p>
                : <p className="text-sm italic text-inkt-muted">Klant heeft geen opmerkingen gegeven.</p>
            })()}
          </Paneel>
        </div>

        <div className={clsx('items-start gap-6', wizard ? 'grid grid-cols-2' : 'space-y-6')}>
          {wizard && (
            <WizardPaneel groepen={groepen} bewerkbaar={bewerkbaar} onBewerk={openWizardBewerk} />
          )}
          <div className="space-y-6">
            <OffertesPaneel soort="prijsraming" maakPad={`/leads/${leadId}/offertes`} offertes={lead.offertes ?? []}
              magMaken={!lead.gearchiveerdOp && lead.status !== 'verloren'} onFout={zetFout} />
            <OffertesPaneel soort="offerte" maakPad={`/leads/${leadId}/offertes`} offertes={lead.offertes ?? []}
              magMaken={!lead.gearchiveerdOp && lead.status !== 'verloren'} onFout={zetFout} />
            {/* Photos stay possible on a won lead (the site still has to be measured); only a lost
                or archived lead is closed for them (Tom 10 dec, TS-04 L34). */}
            <FotoPaneel leadId={leadId} lead={lead} bewerkbaar={!!lead && lead.status !== 'verloren' && !lead.gearchiveerdOp} onVervers={ververs} onFout={zetFout} />
            {/* Every mail the portal sent about this lead (Tom 10 dec, TS-04 L33). */}
            <Paneel titel="Communicatie">
              <CommunicatieLijst items={lead.communicatie ?? []} leeg="Nog geen communicatie verstuurd." />
            </Paneel>
          </div>
        </div>
        <Modaal open={wizardOpen} titel="Offerteaanvraag bewerken" onSluit={() => zetWizardOpen(false)}>
          {wizardVorm && (
            <form className="space-y-4" onSubmit={e => {
              e.preventDefault()
              wijzig.mutate({ wizardGegevens: JSON.stringify({ stappen: wizardVorm }) })
            }}>
              {wizardVorm.flatMap((s, si) => s.velden.map((v, vi) => (
                <Invoer key={`${si}-${vi}`} label={wizardLabel(v.label)} optioneel value={v.waarde}
                  onChange={e => zetWizardVorm(w => {
                    if (!w) return w
                    const kopie = w.map(st => ({ titel: st.titel, velden: st.velden.map(x => ({ ...x })) }))
                    kopie[si].velden[vi].waarde = e.target.value
                    return kopie
                  })} />
              )))}
              <div className="flex justify-end gap-2">
                <Knop type="button" variant="ghost" onClick={() => zetWizardOpen(false)}>Annuleren</Knop>
                <Knop variant="primair" disabled={wijzig.isPending}>{wijzig.isPending ? 'Bezig…' : 'Bewaren'}</Knop>
              </div>
            </form>
          )}
        </Modaal>
      </div>

      <Modaal open={bewerkOpen} titel="Lead bewerken" onSluit={() => zetBewerkOpen(false)}>
        {vorm && (
          <form className="space-y-4" onSubmit={e => {
            e.preventDefault()
            wijzig.mutate({
              naam: vorm.naam, voornaam: vorm.voornaam || null, email: vorm.email || null, telefoon: vorm.telefoon || null,
              klantType: vorm.klantType, bedrijfsnaam: vorm.klantType === 'bedrijf' ? (vorm.bedrijfsnaam || '') : '',
              btwNummer: vorm.klantType === 'bedrijf' ? (vorm.btwNummer || '') : '',
              straat: vorm.straat || null, postcode: vorm.postcode || null, gemeente: vorm.gemeente || null,
              typeAanvraag: vorm.typeAanvraag || null,
              gewensteTiming: vorm.gewensteTiming || null,
              opvolgdatum: vorm.opvolgdatum || null,
              eersteVraag: vorm.eersteVraag || null
            })
          }}>
            <div className="grid grid-cols-2 gap-4">
              <Invoer label="Voornaam" value={vorm.voornaam} onChange={e => zetVorm({ ...vorm, voornaam: e.target.value })} required />
              <Invoer label="Naam" value={vorm.naam} onChange={e => zetVorm({ ...vorm, naam: e.target.value })} required />
            </div>
            <div className="grid grid-cols-2 gap-4">
              <Invoer label="Email" type="email" value={vorm.email} onChange={e => zetVorm({ ...vorm, email: e.target.value })} required />
              <Invoer label="Telefoon" value={vorm.telefoon} onChange={e => zetVorm({ ...vorm, telefoon: e.target.value })} required />
            </div>
            <div className="grid grid-cols-2 gap-4">
              <Selecteer label="Type aanvraag" optioneel value={vorm.typeAanvraag} onChange={e => zetVorm({ ...vorm, typeAanvraag: e.target.value })}>
                <option value="">Nog niet gekend</option>
                {typeAanvraagOpties.map(([w, tekst]) => <option key={w} value={w}>{tekst}</option>)}
              </Selecteer>
              <Selecteer label="Gewenste timing" optioneel value={vorm.gewensteTiming} onChange={e => zetVorm({ ...vorm, gewensteTiming: e.target.value })}>
                <option value="">Nog niet gekend</option>
                {timingOpties.map(([w, tekst]) => <option key={w} value={w}>{tekst}</option>)}
              </Selecteer>
            </div>
            <div className="grid grid-cols-2 gap-4">
              <Selecteer label="Type klant" value={vorm.klantType} onChange={e => zetVorm({ ...vorm, klantType: e.target.value })}>
                <option value="particulier">Particulier</option>
                <option value="bedrijf">Bedrijf</option>
              </Selecteer>
              {vorm.klantType === 'bedrijf' && (
                <Invoer label="Bedrijfsnaam" value={vorm.bedrijfsnaam} onChange={e => zetVorm({ ...vorm, bedrijfsnaam: e.target.value })} required />
              )}
            </div>
            {vorm.klantType === 'bedrijf' && (
              <BtwInvoer value={vorm.btwNummer} onChange={e => zetVorm({ ...vorm, btwNummer: e.target.value })} onGevonden={(r, o) => zetVorm(v => v && vulAan(v, r, o))} required />
            )}
            <Invoer label="Straat en huisnummer" value={vorm.straat} onChange={e => zetVorm({ ...vorm, straat: e.target.value })} required />
            <div className="grid grid-cols-2 gap-4">
              <PostcodeInvoer optioneel value={vorm.postcode} onChange={e => zetVorm({ ...vorm, postcode: e.target.value })} gemeente={vorm.gemeente} onGemeente={g => zetVorm(v => v && { ...v, gemeente: g })} straat={vorm.straat} onStraat={st => zetVorm(v => v && { ...v, straat: st })} />
              <Invoer label="Gemeente" optioneel value={vorm.gemeente} onChange={e => zetVorm({ ...vorm, gemeente: e.target.value })} />
            </div>
            <Invoer label="Opvolgdatum (ten laatste)" optioneel type="date" value={vorm.opvolgdatum}
              onChange={e => zetVorm({ ...vorm, opvolgdatum: e.target.value })} />
            <TekstVak label="Opmerking van de klant" optioneel value={vorm.eersteVraag}
              onChange={e => zetVorm({ ...vorm, eersteVraag: e.target.value })} />
            <div className="flex justify-end gap-2">
              <Knop type="button" variant="ghost" onClick={() => zetBewerkOpen(false)}>Annuleren</Knop>
              <Knop variant="primair" disabled={wijzig.isPending}>{wijzig.isPending ? 'Bezig…' : 'Opslaan'}</Knop>
            </div>
          </form>
        )}
      </Modaal>

      <Modaal open={verwijderOpen} titel="Lead verwijderen?" onSluit={() => zetVerwijderOpen(false)}>
        <p className="mb-4 text-sm text-inkt-body">
          Dit verwijdert de lead van {weergaveNaam(lead) || leeg(lead.email)} definitief uit de werking.
          De audit trail bewaart de historiek. Deze actie kan niet ongedaan worden gemaakt.
        </p>
        <div className="flex justify-end gap-2">
          <Knop type="button" variant="ghost" onClick={() => zetVerwijderOpen(false)}>Annuleren</Knop>
          <Knop variant="destructief" disabled={verwijderen.isPending} onClick={() => verwijderen.mutate()}>Verwijderen</Knop>
        </div>
      </Modaal>

      <Modaal open={omzetOpen} titel="Omzetten naar klant en dossier" onSluit={() => zetOmzetOpen(false)}>
        <form className="space-y-4" onSubmit={e => { e.preventDefault(); omzetten.mutate() }}>
          <div className="grid grid-cols-2 gap-3">
            <button type="button" onClick={() => { zetOmzetModus('nieuw'); zetKlantKeuze('') }}
              className={clsx('rounded-control border p-4 text-left transition',
                omzetModus === 'nieuw' ? 'border-bronze-500 bg-bronze-500/10' : 'border-inkt/15 hover:border-bronze-500/50')}>
              <div className="text-sm font-semibold text-inkt">Nieuw dossier aanmaken</div>
              <div className="mt-1 text-xs text-inkt-muted">Voor een nieuwe klant; de gegevens uit de lead staan al ingevuld.</div>
            </button>
            <button type="button" onClick={() => { zetOmzetModus('bestaand'); zetKlantKeuze('') }}
              className={clsx('rounded-control border p-4 text-left transition',
                omzetModus === 'bestaand' ? 'border-bronze-500 bg-bronze-500/10' : 'border-inkt/15 hover:border-bronze-500/50')}>
              <div className="text-sm font-semibold text-inkt">Toevoegen aan bestaand dossier</div>
              <div className="mt-1 text-xs text-inkt-muted">Zoek de klant; het project komt in zijn bestaande dossier.</div>
            </button>
          </div>

          {omzetModus === 'nieuw' && dubbels.length > 0 && (
            <Melding soort="info">
              <div className="flex items-center justify-between gap-3">
                <span>Er bestaat al een klant met deze gegevens: <strong>{weergaveNaam(dubbels[0])}</strong>
                  {dubbels[0].gemeente ? ` · ${dubbels[0].gemeente}` : ''}. Vermijd een dubbel.</span>
                <Knop type="button" variant="secundair" className="h-8 shrink-0 whitespace-nowrap px-3 text-xs"
                  onClick={() => { zetOmzetModus('bestaand'); zetKlantKeuze(dubbels[0].id) }}>
                  Gebruik deze klant
                </Knop>
              </div>
            </Melding>
          )}
          {omzetModus === 'bestaand' ? (
            <>
              <Invoer label="Zoek bestaande klant" placeholder="Naam of gemeente…"
                value={klantZoek.invoer} onChange={e => klantZoek.zetInvoer(e.target.value)} />
              <Selecteer label="Bestaande klant" value={klantKeuze} onChange={e => zetKlantKeuze(e.target.value)}>
                <option value="">Kies een klant…</option>
                {klanten?.map(k => <option key={k.id} value={k.id}>{weergaveNaam(k)} · {k.gemeente ?? ''}</option>)}
              </Selecteer>
            </>
          ) : (
            <div className="space-y-4 rounded-control bg-vlak-raised p-4">
              <div className="flex gap-1 rounded-control border border-inkt/10 p-1">
                {(['particulier', 'bedrijf'] as const).map(t => (
                  <button key={t} type="button" onClick={() => zetNieuweKlant({ ...nieuweKlant, type: t })}
                    className={clsx('flex-1 rounded-[6px] px-3 py-1.5 text-sm font-semibold transition',
                      nieuweKlant.type === t ? 'bg-bronze-500 text-forest-950' : 'text-inkt-muted hover:text-inkt')}>
                    {t === 'particulier' ? 'Particulier' : 'Bedrijf'}
                  </button>
                ))}
              </div>
              {nieuweKlant.type === 'bedrijf' && (
                <div className="grid grid-cols-2 gap-4">
                  <Invoer label="Bedrijfsnaam" value={nieuweKlant.bedrijfsnaam} onChange={e => zetNieuweKlant({ ...nieuweKlant, bedrijfsnaam: e.target.value })} required />
                  <BtwInvoer value={nieuweKlant.btwNummer} onChange={e => zetNieuweKlant({ ...nieuweKlant, btwNummer: e.target.value })} onGevonden={(r, o) => zetNieuweKlant(v => v && vulAan(v, r, o))} required />
                </div>
              )}
              <div className="grid grid-cols-2 gap-4">
                <Invoer label="Naam" value={nieuweKlant.naam} onChange={e => zetNieuweKlant({ ...nieuweKlant, naam: e.target.value })} required />
                <Invoer label="Voornaam" value={nieuweKlant.voornaam} onChange={e => zetNieuweKlant({ ...nieuweKlant, voornaam: e.target.value })} required />
              </div>
              <Invoer label="Straat en huisnummer" value={nieuweKlant.straat} onChange={e => zetNieuweKlant({ ...nieuweKlant, straat: e.target.value })} required />
              <div className="grid grid-cols-2 gap-4">
                <PostcodeInvoer optioneel value={nieuweKlant.postcode} onChange={e => zetNieuweKlant({ ...nieuweKlant, postcode: e.target.value })} gemeente={nieuweKlant.gemeente} onGemeente={g => zetNieuweKlant(v => v && { ...v, gemeente: g })} straat={nieuweKlant.straat} onStraat={st => zetNieuweKlant(v => v && { ...v, straat: st })} />
                <Invoer label="Stad of gemeente" optioneel value={nieuweKlant.gemeente} onChange={e => zetNieuweKlant({ ...nieuweKlant, gemeente: e.target.value })} />
              </div>
              <div className="grid grid-cols-2 gap-4">
                <Invoer label="Email" type="email" value={nieuweKlant.email} onChange={e => zetNieuweKlant({ ...nieuweKlant, email: e.target.value })} required />
                <Invoer label="Telefoon" value={nieuweKlant.telefoon} onChange={e => zetNieuweKlant({ ...nieuweKlant, telefoon: e.target.value })} required />
              </div>
            </div>
          )}
          <div className="space-y-3">
            <Selectievak checked={werfAfwijkend} onChange={zetWerfAfwijkend}>
              Werfadres wijkt af van het klantadres
            </Selectievak>
            {werfAfwijkend ? (
              <div className="space-y-3 rounded-control bg-vlak-raised p-4">
                <Invoer label="Straat en huisnummer" value={werf.straat} onChange={e => zetWerf({ ...werf, straat: e.target.value })} required />
                <div className="grid grid-cols-2 gap-4">
                  <PostcodeInvoer value={werf.postcode} onChange={e => zetWerf({ ...werf, postcode: e.target.value })} gemeente={werf.gemeente} onGemeente={g => zetWerf(v => v && { ...v, gemeente: g })} straat={werf.straat} onStraat={st => zetWerf(v => v && { ...v, straat: st })} required />
                  <Invoer label="Stad of gemeente" value={werf.gemeente} onChange={e => zetWerf({ ...werf, gemeente: e.target.value })} required />
                </div>
              </div>
            ) : (
              <p className="text-xs text-inkt-muted">Het werfadres is gelijk aan het klantadres.</p>
            )}
          </div>
          <div className="flex justify-end gap-2">
            <Knop type="button" variant="ghost" onClick={() => zetOmzetOpen(false)}>Annuleren</Knop>
            <Knop variant="primair" disabled={omzetten.isPending}>{omzetten.isPending ? 'Bezig…' : 'Omzetten'}</Knop>
          </div>
        </form>
      </Modaal>

      <Modaal open={verliesOpen} titel="Lead verliezen" onSluit={() => zetVerliesOpen(false)}>
        <form className="space-y-4" onSubmit={e => { e.preventDefault(); verliezen.mutate() }}>
          <TekstVak label="Reden" value={reden} onChange={e => zetReden(e.target.value)} required />
          <div className="flex justify-end gap-2">
            <Knop type="button" variant="ghost" onClick={() => zetVerliesOpen(false)}>Annuleren</Knop>
            <Knop variant="destructief" disabled={verliezen.isPending}>Verliezen</Knop>
          </div>
        </form>
      </Modaal>
    </>
  )
}
