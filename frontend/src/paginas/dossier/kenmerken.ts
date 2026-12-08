/* Kenmerken per rubriek en subproject (migratie 0059, Tom 6 dec, TS-06 sectie 9.9).
   Op de band van Afsluitingen en Hekwerk; de behandeling staat per lijn (0060). */

// Poortmodellen van Poortland (lijst van Tom, 6 dec). Er komen er nog bij die niet
// op de website staan; voorlopig deze vaste lijst.
export const POORTMODELLEN: string[] = [
  'ADDA',
  'ADOUR',
  'ALLEGRO',
  'ALLIER',
  'AMBLEVE',
  'AMSTEL',
  'ANDANTE',
  'APOLLO',
  'ARAGON',
  'ARGESJ',
  'ARNO',
  'AVEYRON',
  'BANN',
  'BASENTO',
  'BEEKVLIET',
  'BRENTA',
  'CONSTANZA',
  'CONTESSA',
  'CORNI',
  'CUMBERLAND',
  'DANENBERG',
  'DEE',
  'DIJLE',
  'DOMMEL',
  'DOURO',
  'DRAVA',
  'DURANCE',
  'EBRO',
  'EDEN',
  'ELSTER',
  'ESLA',
  'EUFRAAT',
  'FULDA',
  'GALLEGO',
  'GANGES',
  'GARONNE',
  'GENIL',
  'GLENFIDDISCH',
  'HERAULT',
  'HUMBER',
  'IJSEL',
  'INDRE',
  'JALOMITZA',
  'JALON',
  'JIOU',
  'JORDAAN',
  'KASSAI',
  'KILLIAN',
  'KWAI',
  'KWAI GLAS',
  'KWAI HOUT',
  'LAKE MICHIGAN',
  'LAKE ONTARIO',
  'LASLO',
  'LECH',
  'LEEDS',
  'LEIE',
  'LOCH LOMOND',
  'LOCH NESS',
  'LOIRE',
  'LUXUS',
  'MAAS',
  'MANITIBO',
  'MERSEY',
  'MISSISIPI',
  'MISSOURI',
  'MONDEGO',
  'NIERS',
  'NIJL',
  'NOTEC',
  'ODER',
  'ODUM',
  'OHIO',
  'OOSTERSCHELDE',
  'OPUS',
  'ORINOCO',
  'ORKNEY',
  'PITLOCHERY',
  'RHONE',
  'ROBSON',
  'ROER',
  'SADO',
  'SARTHE',
  'SEINE',
  'SHANNON',
  'SILVER CREEK',
  'SIRET',
  'TAAG',
  'TALISKER',
  'TARO',
  'THAMES',
  'TIBER',
  'TIGRES',
  'TONARO',
  'TRENT',
  'TUINPOORT',
  'TURIA',
  'TWEED',
  'ULM',
  'VECHT',
  'VELUWE',
  'VENETIE',
  'VIENNE',
  'VILAINE',
  'VLEET',
  'VOLKAREK',
  'VOLTURNO',
  'WAAL',
  'WESER',
  'WESTERSCHELDE',
  'WISLA',
  'WOLGA',
  'YUKON',
  'ZEUS',
  'ZURICH'
]

// Poorttypes waarop de prijslijst rekent (Poortland de bomen, Tom 6 dec).
export const POORTTYPES = [
  { waarde: 'EV', tekst: 'EV' },
  { waarde: 'DV', tekst: 'DV' },
  { waarde: 'ESR', tekst: 'ESR' },
  { waarde: 'ESV', tekst: 'ESV' },
  { waarde: 'VH', tekst: 'VH' }
]

export const MATERIALEN = [
  { waarde: 'staal', tekst: 'Staal' },
  { waarde: 'aluminium', tekst: 'Aluminium' },
  { waarde: 'inox', tekst: 'Inox' },
  { waarde: 'metaal_hout', tekst: 'Metaal/hout' },
  { waarde: 'metaal_andere', tekst: 'Metaal/andere bekleding' },
  { waarde: 'hout_massief', tekst: 'Hout massief' }
]
export const DOORZICHTIGHEDEN = [
  { waarde: 'd0', tekst: '0%' },
  { waarde: 'd0_25', tekst: '0 tot 25%' },
  { waarde: 'd25_80', tekst: '25 tot 80%' },
  { waarde: 'd80_100', tekst: '80 tot 100%' }
]
export const GEWICHTEN = [
  { waarde: 'lt20', tekst: '< 20 kg/m²' },
  { waarde: 'g20_40', tekst: '20 tot 40 kg/m²' },
  { waarde: 'gt40', tekst: '> 40 kg/m²' }
]
export const VOORBEHANDELINGEN = [
  { waarde: 'galvaniseren', tekst: 'Galvaniseren' },
  { waarde: 'metaliseren', tekst: 'Metaliseren' },
  { waarde: 'beitsen', tekst: 'Beitsen' },
  { waarde: 'nvt', tekst: 'NVT' }
]
export const LAKKLASSEN = [
  { waarde: 'A', tekst: 'A open structuur' },
  { waarde: 'B', tekst: 'B 50% open structuur' },
  { waarde: 'C', tekst: 'C 50 tot 100% gesloten structuur' }
]

export type Kenmerk = {
  id?: string; subprojectId?: string | null; rubriek: 'afsluitingen' | 'hekwerk' | 'opdracht' | 'automatisering' | 'herstelling' | 'onderhoud'
  model?: string | null; materiaal?: string | null; doorzichtigheid?: string | null; gewicht?: string | null
  poorttype?: string | null
  // Inschatting bij de opdracht van de plaatsing (0080, Tom 7 dec).
  aantalPlaatsers?: number | null; dagenWerk?: number | null; urenWerk?: number | null; transport?: string | null
}
export const KENMERK_RUBRIEKEN = ['afsluitingen', 'hekwerk'] as const
