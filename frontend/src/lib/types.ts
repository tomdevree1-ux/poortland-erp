// Spiegels van de backend contracten (bouwspec 6.6).
// De vijf kolommen van het leadbord, in de volgorde van de verkoopweg (TS-04 sectie 3).
export type LeadStatus = 'nieuw' | 'prijsraming' | 'prijsofferte' | 'gewonnen' | 'verloren'
export type LeadKanaal = 'telefoon' | 'email' | 'webformulier' | 'socialeMedia' | 'contactWebsite' | 'offerteaanvraagWebsite'
export type OfferteStatus = 'nieuw' | 'verzonden' | 'goedgekeurd' | 'geweigerd' | 'verlopen' | 'vervangen'
export type OrderStatus = 'aangemaakt' | 'inProductie' | 'externeBehandeling' | 'klaarVoorMontage' | 'gemonteerd' | 'plaatsingPlannen' | 'plaatsingGepland' | 'geplaatst' | 'afgesloten' | 'geannuleerd'
export type BtwTarief = 'p0' | 'p6' | 'p21'
export type Eenheid = 'stuk' | 'lopendeMeter' | 'vierkanteMeter'
export type ContentStatus = 'concept' | 'gepubliceerd' | 'gearchiveerd'
export type Rol = 'verkoop' | 'planning' | 'productie' | 'montage' | 'boekhouding' | 'beheerder'

export interface LeadFoto { id: string; bestandsnaam: string; url: string }
// Een raming of offerte zoals ze op de leadfiche staat (TS-04 sectie 11).
export interface LeadOfferte {
  id: string; nummer: string; soort: 'prijsraming' | 'offerte'; status: OfferteStatus
  versieOfferte: number; totaalInclBtw: number; projectId?: string; aangemaaktOp: string
  signature?: Signature | null
  // De prijsraming waaruit deze offerte ontstond (TS-05 L28).
  uitRamingId?: string | null
}
// How a quote was signed (0077): online via the signing link or manual (paper, uploaded).
export interface Signature { provider: 'own' | 'manual'; channel?: string | null; signedAt?: string | null }
export interface Lead {
  id: string; kanaal: LeadKanaal; status: LeadStatus; eigenaarId: string
  klantId?: string
  // Manueel versleept: de kolom volgt dan niet meer automatisch.
  statusManueel?: boolean
  naam?: string; voornaam?: string; email?: string; telefoon?: string; eersteVraag?: string
  opvolgdatum?: string; verliesReden?: string
  omgezetProjectId?: string; aangemaaktOp: string
  typeAanvraag?: string; klantType?: string; bedrijfsnaam?: string; btwNummer?: string
  straat?: string; postcode?: string; gemeente?: string; gewensteTiming?: string
  privacyAkkoord?: boolean; privacyAkkoordOp?: string; wizardGegevens?: string
  communicatietaal?: 'nl' | 'fr' | 'en'
  gearchiveerdOp?: string
  offertes?: LeadOfferte[]
  fotos?: LeadFoto[]
  communicatie?: import('../CommunicatieLijst').CommunicatieRij[]
  contactpersonen?: import('../paginas/ContactpersonenPaneel').ContactpersoonRij[]
  uploadToken?: string; uploadTokenGeldigTot?: string; uploadLinkVerstuurdOp?: string; uploadUrl?: string
  tokenActief?: boolean; fotoStatus?: 'nogGeenFotos' | 'linkVerstuurd' | 'fotosOntvangen'
  // Opdrachtgever (migratie 0067): volledig in het detail, enkel de naam in de lijst.
  opdrachtgeverKlantId?: string; opdrachtgeverNaam?: string
  opdrachtgever?: Klant | null; offerteAan?: 'eindklant' | 'opdrachtgever'
}
export interface Klant {
  id: string; type: 'particulier' | 'bedrijf'; naam: string; voornaam?: string; bedrijfsnaam?: string; btwNummer?: string
  straat?: string; postcode?: string; gemeente?: string; email?: string; telefoon?: string
  communicatietaal: 'nl' | 'fr' | 'en'; communicatievoorkeur?: string
  mobiel?: string; facturatieEmail?: string; btwPlichtig?: boolean
}
export interface ProjectRij {
  id: string; nummer?: number; werfadres: string; omschrijving?: string; status: OrderStatus
  garantieMaanden: number; verwachteOpleverdatum?: string; aangemaaktOp: string
  naam?: string; volgnummer?: number; dossierId?: string; dossierNummer?: number
  klant: { id: string; naam: string; voornaam?: string; bedrijfsnaam?: string; gemeente?: string; telefoon?: string }; offerteWaarde?: number
}
export interface Offerteregel {
  id?: string; volgnummer?: number; soort: string; artikelId?: string; omschrijving: string; detail?: string
  aantal: number; eenheid: Eenheid; eenheidsprijs: number; kortingBedrag: number
  // Korting zoals ingegeven (migratie 0058); kortingBedrag is het toegepaste bedrag.
  kortingSoort?: 'bedrag' | 'procent'; kortingWaarde?: number
  btw: BtwTarief; totaal?: number
  // (Sub)project van de lijn (0095): leeg is het hoofdproject.
  groep?: string | null
}
export interface Offerte {
  // Op een project, of (zolang er geen dossier is) op een lead (TS-04 sectie 11).
  id: string; projectId?: string; leadId?: string; nummer: string; versieOfferte: number; status: OfferteStatus
  eigenProjecten?: boolean
  soort?: 'prijsraming' | 'offerte'; uitRamingId?: string; btwVerlegd?: boolean; model?: string
  taal: string; geldigTot: string; kortingPercentage: number; kortingBedrag: number
  totaalExclBtw: number; totaalBtw: number; totaalInclBtw: number
  verzondenOp?: string; beslistOp?: string; weigerReden?: string
  regels: Offerteregel[]; aangemaaktOp: string; gewijzigdOp?: string
  offerteDatum?: string; opmerking?: string
  // Het project met zijn klant, als de offerte al onder een dossier hangt.
  project?: { id: string; klant?: Klant }
}
export interface Artikel {
  id: string; code: string; naam: string; omschrijving: string; eenheid: Eenheid
  basisprijs: number; btwDefault: BtwTarief; isActief: boolean
  // Velden uit het productbestand van Poortland (migratie 0048)
  categorie1?: string; categorie2?: string; leverancier?: string; leverancierNummer?: string
  merk?: string; model?: string; type?: string; stdMaten?: string
  poortlandId?: number; prijsOntbreekt?: boolean
}
export interface Opvolgtaak {
  id: string; type: string; offerteId?: string; leadId?: string
  dueDatum: string; status: string; omschrijving?: string
}
export interface Media {
  id: string; titel: string; altTekst?: string; categorie?: string; volgnummer: number
  productSoort?: 'poort' | 'overkapping'; poortType?: 'hout' | 'metaal' | 'hout_metaal'
  poortUitvoering?: 'draaipoort' | 'schuifpoort'; poortStijl?: string; modelNaam?: string
  status: ContentStatus; breedte?: number; hoogte?: number
  personenInBeeld: boolean; toestemmingBevestigd: boolean; gepubliceerdOp?: string; voorbeeld?: string
}
export interface Popup {
  id: string; titel: string; bodyTekst: string; actiefVan: string; actiefTot: string; status: ContentStatus
}
export interface Kerncijfers {
  openLeads: number; verzondenOffertes: number; actieveOrders: number
  mijnOpenTaken: number; omzetKwartaal: number
}
export interface MedewerkerKeuze { id: string; naam: string }
export interface MedewerkerRij {
  id: string; naam: string; voornaam?: string; email: string; telefoon?: string; isActief: boolean; rollen: Rol[]
  functie?: 'plaatser' | 'technieker' | null
}

// TS-09 veld en werkbon
export interface WerkbonRegelRij {
  id: string; soort: 'uitgevoerd_werk' | 'materiaal' | 'meerwerk'
  omschrijving: string; aantal?: number; eenheid?: string; afwijkingVanStuklijst: boolean
  artikelId?: string; artikelCode?: string
  // Hoofdproject of subproject van de lijn (Tom 7 dec): een bon van het hele project groepeert hierop.
  groep?: string; projectregelId?: string | null
  // A line of the job itself (from the Opdracht) with its tick (TS-09 L01).
  opdracht?: boolean; uitgevoerd?: boolean; uitgevoerdOp?: string | null
  // Not done this time, with the reason the customer sees (TS-09 L09).
  nietUitgevoerdReden?: string | null
}
export interface WerkbonMateriaal {
  id: string; rubriek: string; artikelCode?: string | null; omschrijving: string; aantal: number; groep: string
  model?: string | null; materiaal?: string | null; breedteMm?: number | null; hoogteMm?: number | null; diepteMm?: number | null
  tweedeBreedteMm?: number | null; tweedeHoogteMm?: number | null; tweedeDiepteMm?: number | null
  ralCode?: string | null; lakklasse?: string | null; voorbehandeling?: string | null; commentaar?: string | null
}
export interface WerkbonFotoRij {
  id: string; moment: 'voor' | 'na'; bestandsnaam: string; gpsLat?: number; gpsLon?: number
  aangemaaktOp: string; url?: string
}
// Inschatting van de plaatsing per (sub)project (Tom 7 dec, 0080, 0081).
export interface Inschatting { subprojectId?: string | null; aantalPlaatsers?: number | null; dagenWerk?: number | null; urenWerk?: number | null; transport?: string | null }
// Korte tekst, bv. "2 plaatsers · 1 d 4 u · Bestelwagen". Meerdere (sub)projecten: hoogste
// aantal plaatsers, werktijd opgeteld en elk transport een keer.
export function inschattingTekst(lijst: (Inschatting | null | undefined)[] | Inschatting | null | undefined) {
  const items = (Array.isArray(lijst) ? lijst : [lijst]).filter((x): x is Inschatting => !!x)
  if (!items.length) return ''
  const plaatsers = Math.max(0, ...items.map(i => i.aantalPlaatsers ?? 0))
  const dagen = items.reduce((t, i) => t + (i.dagenWerk ?? 0), 0)
  const uren = items.reduce((t, i) => t + (i.urenWerk ?? 0), 0)
  const transport = [...new Set(items.map(i => i.transport).filter(Boolean))].join(', ')
  const tijd = [dagen ? `${dagen} d` : '', uren ? `${String(uren).replace('.', ',')} u` : ''].filter(Boolean).join(' ')
  return [plaatsers ? `${plaatsers} ${plaatsers === 1 ? 'plaatser' : 'plaatsers'}` : '', tijd, transport].filter(Boolean).join(' · ')
}

export interface WerkbonRij {
  id: string; projectId: string; plaatserId: string
  type: 'plaatsing' | 'automatisatie' | 'onderhoud' | 'herstelling'
  plaatsingNummer?: number
  status: 'open' | 'uitgevoerd' | 'klantGetekend' | 'verwerktInFacturatie'
  uitvoeringsdatum?: string; urenBegin?: string; urenEinde?: string; opmerkingen?: string
  getekendOp?: string; handtekeningUrl?: string; plaatser: string
  inschatting?: Inschatting | null
  project?: { id: string; nummer?: number; werfadres: string; naam?: string | null; volgnummer?: number; klant: { naam: string; voornaam?: string; bedrijfsnaam?: string } }
  geplandStart?: string | null; geplandEind?: string | null
  mensen?: { id: string; naam: string }[]
  materiaal?: WerkbonMateriaal[]
  // Customer signature and validation (TS-09 L09).
  opmerkingKlant?: string | null; klantNaam?: string | null; klantOpmerking?: string | null
  akkoordVoorbehoud?: boolean; voorbehoudTekst?: string | null; plaatserNaam?: string | null
  gevalideerdOp?: string | null; gevalideerd?: boolean
  regels: WerkbonRegelRij[]
  fotos: WerkbonFotoRij[]
}

// TS-08 planning
export type Projectfase = 'voorbereiding' | 'draadafsluiting' | 'plaatsing' | 'automatisering'
export interface PlanningsItemRij {
  id: string; projectId: string; fase: Projectfase; geplandeDatum: string
  status: 'gepland' | 'bevestigd' | 'uitgevoerd'
  benodigdeMaterialen?: string; klantafspraken?: string
  medewerkerId?: string; ploegId?: string; toegewezene: string
  inschatting?: Inschatting[]
  project: { id: string; nummer?: number; werfadres: string; klant: { naam: string; voornaam?: string; bedrijfsnaam?: string } }
}
export interface PloegRij { id: string; naam: string; isActief: boolean; leden: string[] }
export interface NotificatieRij {
  id: string; type: string; titel: string; boodschap?: string
  entiteitType?: string; entiteitId?: string; gelezenOp?: string; aangemaaktOp: string
}

// TS-11 service en nazorg
export type ServiceStatus = 'gemeld' | 'ingepland' | 'uitgevoerd' | 'afgesloten'
export interface ServiceRij {
  id: string; status: ServiceStatus; garantieIndicatie: boolean; klacht?: string
  gemeldOp: string; geplandOp?: string; techniekerId?: string; technieker?: string
  klant: { id: string; naam: string; voornaam?: string; bedrijfsnaam?: string; telefoon?: string; gemeente?: string }
  project?: { id: string; nummer?: number; werfadres: string; garantieMaanden: number } | null
}

// TS-12 rapportering
export interface RapportOverzicht {
  maanden: { maand: string; omzet: number; leads: number; gewonnen: number }[]
  leadconversie: number; totaalLeads: number; totaalGewonnen: number
  gemiddeldeDoorlooptijd?: number | null
  orderStatussen: { status: OrderStatus; aantal: number }[]
  serviceOpen: number; werkbonnenOpen: number
}

// TS-10 facturatievoorbereiding
export type FactuurStatus = 'concept' | 'goedgekeurd' | 'gefactureerd'
export type FactuurSoort = 'voorschot' | 'eind'
export interface FactuurKlaarRij {
  id: string; nummer?: number; werfadres: string; status: OrderStatus
  klant: { naam: string; voornaam?: string; bedrijfsnaam?: string }
  offerteTotaal: number; werkbonGetekend: boolean; meerwerkRegels: number
  voorstellen: { id: string; soort: FactuurSoort; status: FactuurStatus; totaalInclBtw: number; exactNummer?: string }[]
}
export interface FactuurRegelRij {
  id: string; volgnummer: number; bron: 'offerte' | 'meerwerk' | 'handmatig'
  omschrijving: string; aantal: number; eenheid?: string; eenheidsprijs: number; btw: BtwTarief; totaal: number
}
export interface FactuurVoorstelRij {
  id: string; soort: FactuurSoort; status: FactuurStatus
  totaalExclBtw: number; totaalInclBtw: number; exactNummer?: string
  goedgekeurdOp?: string; gefactureerdOp?: string; aangemaaktOp: string
  project: { id: string; nummer?: number; werfadres: string }
  klant: { naam: string; voornaam?: string; bedrijfsnaam?: string }
}
export interface FactuurVoorstelDetail {
  id: string; soort: FactuurSoort; status: FactuurStatus; afwijkingBevestigd: boolean
  totaalExclBtw: number; totaalBtw: number; totaalInclBtw: number
  exactNummer?: string; goedgekeurdOp?: string; gefactureerdOp?: string
  offerteTotaal?: number | null; afwijkingVanOfferte: boolean
  project: { id: string; nummer?: number; werfadres: string }
  klant: { naam: string; voornaam?: string; bedrijfsnaam?: string; btwNummer?: string }
  regels: FactuurRegelRij[]
}

// TS-07 productie en stuklijst
export type OnderdeelStatus = 'besteld' | 'inProductie' | 'voorbehandeling' | 'lakwerk' | 'klaarVoorMontage' | 'gemonteerd'
export interface Leverancier { id: string; naam: string; type: 'voorbehandeling' | 'lakwerk' | 'product'; email?: string; telefoon?: string }
export interface Onderdeel {
  id: string; stuklijstId: string; productcode: string; omschrijving?: string; afmetingen?: string; materiaal?: string
  status: OnderdeelStatus
  voorbehandelingVanToepassing: boolean; lakwerkVanToepassing: boolean
  leverancierVoorbehandelingId?: string; leverancierLakwerkId?: string
  lakwerkRal?: string; etaVoorbehandeling?: string; etaLakwerk?: string
}
export interface TekeningRij { id: string; tekeningVersie: number; datum: string; bestandsnaam: string; auteur?: string; url?: string }
export interface ProductieData {
  stuklijst?: { id: string; versieStuklijst: number; datumOpmaak: string } | null
  onderdelen: Onderdeel[]
  productieStatus: 'inVoorbereiding' | 'inUitvoering' | 'externInBehandeling' | 'klaarVoorMontage' | 'afgerond'
  vorigeVersies: { id: string; versieStuklijst: number; datumOpmaak: string }[]
  tekeningen: TekeningRij[]
  leveranciers: Leverancier[]
}
