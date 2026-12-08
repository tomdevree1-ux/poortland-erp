import { supabase } from './supabase'
import { meldVeldFout } from './veldfout'

// Dunne API client: de backend rekent en beslist, de frontend toont (TS-05).
export class ApiFout extends Error {
  status: number
  constructor(status: number, boodschap: string) {
    super(boodschap)
    this.status = status
  }
}

async function verzoek<T>(pad: string, init?: RequestInit): Promise<T> {
  const { data } = await supabase.auth.getSession()
  const token = data.session?.access_token
  const antwoord = await fetch(`/api/v1${pad}`, {
    ...init,
    headers: {
      ...(init?.body instanceof FormData ? {} : { 'Content-Type': 'application/json' }),
      ...(token ? { Authorization: `Bearer ${token}` } : {}),
      ...init?.headers
    }
  })
  if (!antwoord.ok) {
    let boodschap = `Er ging iets mis (${antwoord.status}).`
    try {
      const json = await antwoord.json()
      if (json.fout) boodschap = json.fout
      // Hoort de fout bij een veld dat op het scherm staat, dan komt ze onder dat veld met een
      // buzzer en niet meer bovenaan: de lege boodschap laat de melding van de pagina weg (Tom 8 dec).
      if (json.veld && meldVeldFout(String(json.veld), boodschap)) boodschap = ''
    } catch { /* geen json */ }
    throw new ApiFout(antwoord.status, boodschap)
  }
  if (antwoord.status === 204) return undefined as T
  return antwoord.json() as Promise<T>
}

// Bestanden (pdf's) downloaden met het token mee: een gewone <a href> stuurt
// geen Authorization header en botst op een 401.
async function download(pad: string) {
  const { data } = await supabase.auth.getSession()
  const token = data.session?.access_token
  const antwoord = await fetch(`/api/v1${pad}`, {
    headers: token ? { Authorization: `Bearer ${token}` } : {}
  })
  if (!antwoord.ok) throw new ApiFout(antwoord.status, `Download mislukt (${antwoord.status}).`)
  const blob = await antwoord.blob()
  const naam = antwoord.headers.get('Content-Disposition')
    ?.match(/filename\*?=(?:UTF-8'')?"?([^";]+)/i)?.[1]
  const url = URL.createObjectURL(blob)
  const a = document.createElement('a')
  a.href = url
  a.download = naam ? decodeURIComponent(naam) : 'document.pdf'
  document.body.appendChild(a)
  a.click()
  a.remove()
  setTimeout(() => URL.revokeObjectURL(url), 60_000)
}

// Pdf bekijken in een nieuw tabblad (Tom 7 dec). Het venster gaat meteen open, nog
// voor het ophalen, anders blokkeert de browser het als pop-up.
async function bekijk(pad: string) {
  const venster = window.open('', '_blank')
  try {
    const { data } = await supabase.auth.getSession()
    const token = data.session?.access_token
    const antwoord = await fetch(`/api/v1${pad}`, { headers: token ? { Authorization: `Bearer ${token}` } : {} })
    if (!antwoord.ok) throw new ApiFout(antwoord.status, `Openen mislukt (${antwoord.status}).`)
    const url = URL.createObjectURL(await antwoord.blob())
    if (venster) venster.location.href = url
    else window.location.href = url
    setTimeout(() => URL.revokeObjectURL(url), 300_000)
  } catch (f) {
    venster?.close()
    throw f
  }
}

export const api = {
  get: <T>(pad: string) => verzoek<T>(pad),
  download,
  bekijk,
  post: <T>(pad: string, body?: unknown) =>
    verzoek<T>(pad, { method: 'POST', body: body === undefined ? undefined : JSON.stringify(body) }),
  patch: <T>(pad: string, body: unknown) =>
    verzoek<T>(pad, { method: 'PATCH', body: JSON.stringify(body) }),
  put: <T>(pad: string, body: unknown) =>
    verzoek<T>(pad, { method: 'PUT', body: JSON.stringify(body) }),
  del: <T>(pad: string) => verzoek<T>(pad, { method: 'DELETE' }),
  formulier: <T>(pad: string, form: FormData) => verzoek<T>(pad, { method: 'POST', body: form })
}
