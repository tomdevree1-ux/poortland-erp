import { Fragment, Suspense, useEffect, useState } from 'react'
import { Link, Outlet, useNavigate, useRouter, useRouterState } from '@tanstack/react-router'
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { clsx } from 'clsx'
import { ArrowLeft, Bell, CalendarDays, Clock, FolderOpen, HardHat, Users, Images, Inbox, ListTodo, Globe, Menu, Package, Receipt, Settings, LogOut, Wrench, X } from 'lucide-react'
import type { NotificatieRij } from './lib/types'
import { supabase } from './lib/supabase'
import { api } from './lib/api'
import MiniKlok from './MiniKlok'
import { EscBevestiging } from './ui'
import { persoon, relatieveTijd } from './lib/formaat'

/* Het vaste skelet uit de huisstijlgids blad 07: bosgroene sidebar (236),
   sticky topbar en het werkvlak op warm perkament. */

const navItems = [
  { naar: '/leads', label: 'Leads', icoon: Inbox },
  { naar: '/dossiers', label: 'Dossiers', icoon: FolderOpen },
  // { naar: '/werkschema', label: 'Werkschema', icoon: ListTodo }, // verborgen, mogelijk later terug
  { naar: '/planning', label: 'Planning', icoon: CalendarDays },
  { naar: '/veld', label: 'Werkbonnen', icoon: HardHat }, // was Veld (Tom 10 dec, TS-09 L04); /veld stays so links keep working
  { naar: '/service', label: 'Service', icoon: Wrench },
  { naar: '/tijd', label: 'Tijdsregistratie', icoon: Clock },
  { naar: '/facturatie', label: 'Facturatie', icoon: Receipt, rollen: ['boekhouding', 'verkoop', 'beheerder'] },
  { naar: '/artikelen', label: 'Artikelen', icoon: Package },
  { naar: '/klanten', label: 'Klanten', icoon: Users },
  { naar: '/website', label: 'Website', icoon: Globe, rollen: ['verkoop', 'beheerder'] },
  { naar: '/fotoberichten', label: 'Fotoberichten', icoon: Images },
  { naar: '/beheer', label: 'Beheer', icoon: Settings, rollen: ['beheerder'] }
]

export default function AppSchil() {
  const navigeer = useNavigate()
  const router = useRouter()
  const pad = useRouterState({ select: s => s.location.pathname })
  const { data: mij } = useQuery({
    queryKey: ['mij'],
    queryFn: () => api.get<{ medewerker: { naam: string; voornaam?: string }; rollen: string[] }>('/medewerkers/mij'),
    staleTime: 5 * 60 * 1000
  })
  const rollen = mij?.rollen ?? []

  // Mobiel: de zijbalk wordt een uitschuifpaneel dat opent via de hamburger
  // in de topbar en vanzelf sluit bij elke navigatie (audit 2026-08-11, K2).
  const [zijbalkOpen, zetZijbalkOpen] = useState(false)
  useEffect(() => { zetZijbalkOpen(false) }, [pad])
  useEffect(() => {
    if (!zijbalkOpen) return
    const opToets = (e: KeyboardEvent) => { if (e.key === 'Escape') zetZijbalkOpen(false) }
    document.addEventListener('keydown', opToets)
    return () => document.removeEventListener('keydown', opToets)
  }, [zijbalkOpen])

  // Notificatiebel: gereedmeldingen en toewijzingen, elke minuut ververst.
  const qc = useQueryClient()
  const [belOpen, zetBelOpen] = useState(false)
  const { data: meldingen } = useQuery({
    queryKey: ['notificaties'],
    queryFn: () => api.get<{ ongelezen: number; lijst: NotificatieRij[] }>('/notificaties'),
    refetchInterval: 60_000
  })
  // Teller bij Leads in het menu: zolang er leads in Nieuw staan (Tom 8 dec).
  const { data: nieuweLeads } = useQuery({
    queryKey: ['leads-teller-nieuw'],
    queryFn: () => api.get<{ aantal: number }>('/leads/teller-nieuw'),
    enabled: rollen.length > 0, // RLS bepaalt wat iemand mag zien
    refetchInterval: 60_000
  })
  const markeerGelezen = useMutation({
    mutationFn: (id: string) => api.post(`/notificaties/${id}/gelezen`, {}),
    onSuccess: () => qc.invalidateQueries({ queryKey: ['notificaties'] })
  })
  const allesGelezen = useMutation({
    mutationFn: () => api.post('/notificaties/alles-gelezen', {}),
    onSuccess: () => qc.invalidateQueries({ queryKey: ['notificaties'] })
  })
  function openMelding(n: NotificatieRij) {
    if (!n.gelezenOp) markeerGelezen.mutate(n.id)
    zetBelOpen(false)
    if (!n.entiteitId) return
    // Elke notificatiesoort opent het bijbehorende scherm.
    if (n.entiteitType === 'project')
      navigeer({ to: '/dossiers/$projectId', params: { projectId: n.entiteitId } })
    else if (n.entiteitType === 'offerte')
      navigeer({ to: '/offertes/$offerteId', params: { offerteId: n.entiteitId } })
    else if (n.entiteitType === 'lead')
      navigeer({ to: '/leads/$leadId', params: { leadId: n.entiteitId } })
    else if (n.entiteitType === 'klant')
      navigeer({ to: '/klanten/$klantId', params: { klantId: n.entiteitId } })
    else if (n.entiteitType === 'fotobericht')
      navigeer({ to: '/fotoberichten' })
  }

  async function uitloggen() {
    await supabase.auth.signOut()
    navigeer({ to: '/aanmelden' })
  }

  return (
    <div className="flex min-h-screen">
      {/* Achtergrond achter het uitschuifpaneel op mobiel */}
      {zijbalkOpen && (
        <button type="button" aria-label="Menu sluiten" onClick={() => zetZijbalkOpen(false)}
          className="fixed inset-0 z-40 bg-forest-950/50 lg:hidden" />
      )}
      <aside className={clsx(
        'fixed inset-y-0 left-0 z-50 w-[236px] flex-col bg-vlak-sunken text-inkt',
        'transition-transform lg:flex lg:translate-x-0',
        zijbalkOpen ? 'flex translate-x-0' : 'hidden -translate-x-full lg:flex'
      )}>
        <div className="flex items-center gap-3 px-5 py-5">
          <span className="flex h-9 w-9 items-center justify-center border-[1.4px] border-inkt/60 font-display text-xl">P</span>
          <div>
            <div className="text-sm font-semibold uppercase tracking-[0.3em]">Poortland</div>
            <div className="text-2xs uppercase tracking-[0.2em] text-inkt-muted">Operations</div>
          </div>
        </div>
        <nav className="mt-2 flex-1 space-y-0.5 px-3">
          {navItems
            .filter(item => !item.rollen || item.rollen.some(r => rollen.includes(r)) || rollen.includes('beheerder'))
            .map(item => {
              const actief = item.naar === '/' ? pad === '/' : pad.startsWith(item.naar)
              const Icoon = item.icoon
              return (
                <Fragment key={item.naar}>
                {/* A click in the menu always reloads the data of that screen, also when you are already on it (Tom 10 dec, TS-08 L19). */}
                <Link to={item.naar} onClick={() => qc.invalidateQueries()}
                  className={clsx('flex items-center gap-3 rounded-control px-3 py-2 text-sm transition',
                    actief
                      ? 'border-l-2 border-bronze-500 bg-vlak-canvas font-semibold text-forest-900 shadow-sm'
                      : 'text-inkt-muted hover:bg-stone2-100 hover:text-inkt')}>
                  <Icoon size={16} strokeWidth={1.8} />
                  {item.label}
                  {item.naar === '/leads' && (nieuweLeads?.aantal ?? 0) > 0 && (
                    <span title={`${nieuweLeads!.aantal} ${nieuweLeads!.aantal === 1 ? 'nieuwe lead' : 'nieuwe leads'}`}
                      className="cijfers ml-auto inline-flex h-5 min-w-[20px] items-center justify-center rounded-full bg-corten-500 px-1.5 text-2xs font-semibold text-white">
                      {nieuweLeads!.aantal}
                    </span>
                  )}
                </Link>
                {/* Beheer submenu (Tom 10 dec, TS-08 L15): Gebruikers and Toeleveranciers; more can follow. */}
                {item.naar === '/beheer' && actief && (
                  <div className="ml-9 mt-0.5 space-y-0.5">
                    {[{ naar: '/beheer', label: 'Gebruikers' }, { naar: '/beheer/toeleveranciers', label: 'Toeleveranciers' }].map(sub => {
                      const subActief = sub.naar === '/beheer' ? pad === '/beheer' || pad === '/beheer/' : pad.startsWith(sub.naar)
                      return (
                        <Link key={sub.naar} to={sub.naar}
                          className={clsx('block rounded-control px-3 py-1.5 text-[13px] transition',
                            subActief ? 'font-semibold text-forest-900' : 'text-inkt-muted hover:bg-stone2-100 hover:text-inkt')}>
                          {sub.label}
                        </Link>
                      )
                    })}
                  </div>
                )}
                </Fragment>
              )
            })}
        </nav>
        <MiniKlok />
        <div className="border-t border-inkt/10 px-5 py-4">
          <div className="text-sm font-semibold">{persoon(mij?.medewerker?.voornaam, mij?.medewerker?.naam) || '…'}</div>
          <div className="text-xs text-inkt-faint">{rollen.join(' · ') || 'geen rollen'}</div>
          <button onClick={uitloggen}
            className="focusring mt-3 flex items-center gap-2 text-xs text-inkt-muted hover:text-inkt">
            <LogOut size={14} /> Uitloggen
          </button>
        </div>
      </aside>
      <div className="min-w-0 flex-1 lg:ml-[236px]">
        <header className="sticky top-0 z-30 flex h-[56px] items-center justify-between border-b border-inkt/[.07] bg-vlak-canvas/90 px-4 backdrop-blur lg:px-8">
          <div className="flex items-center gap-2 lg:gap-4">
            <button type="button" onClick={() => zetZijbalkOpen(o => !o)} aria-label="Menu openen" aria-expanded={zijbalkOpen}
              className="focusring flex h-8 w-8 items-center justify-center rounded-control text-inkt-muted transition hover:text-inkt lg:hidden">
              {zijbalkOpen ? <X size={18} /> : <Menu size={18} />}
            </button>
            <button type="button" onClick={() => router.history.back()}
              className="focusring flex items-center gap-1.5 rounded-control px-2 py-1 text-xs font-semibold text-inkt-muted transition hover:text-inkt">
              <ArrowLeft size={15} strokeWidth={2} /> Terug
            </button>
          </div>
          <div className="hidden items-center gap-4">
            <div className="relative">
              <button type="button" onClick={() => zetBelOpen(o => !o)} aria-label="Notificaties"
                className="focusring relative flex h-8 w-8 items-center justify-center rounded-control text-inkt-muted transition hover:text-inkt">
                <Bell size={17} strokeWidth={1.8} />
                {(meldingen?.ongelezen ?? 0) > 0 && (
                  <span className="absolute -right-0.5 -top-0.5 flex h-4 min-w-4 items-center justify-center rounded-full bg-corten-500 px-1 text-[10px] font-bold text-stone2-50">
                    {meldingen!.ongelezen > 9 ? '9+' : meldingen!.ongelezen}
                  </span>
                )}
              </button>
              {belOpen && (
                <div className="absolute right-0 top-10 z-50 w-[min(24rem,calc(100vw-2rem))] rounded-card border border-inkt/10 bg-vlak-surface shadow-lg">
                  <div className="flex items-center justify-between border-b border-inkt/[.07] px-4 py-2.5">
                    <span className="text-xs font-bold uppercase tracking-[0.14em] text-inkt-muted">Notificaties</span>
                    {(meldingen?.ongelezen ?? 0) > 0 && (
                      <button type="button" onClick={() => allesGelezen.mutate()}
                        className="focusring text-xs font-semibold text-bronze-600 hover:underline">Alles gelezen</button>
                    )}
                  </div>
                  <div className="max-h-96 overflow-y-auto">
                    {(meldingen?.lijst ?? []).length === 0 ? (
                      <p className="px-4 py-6 text-sm text-inkt-muted">Geen notificaties.</p>
                    ) : (meldingen!.lijst.map(n => (
                      <button key={n.id} type="button" onClick={() => openMelding(n)}
                        className={clsx('focusring block w-full border-b border-inkt/[.05] px-4 py-2.5 text-left text-sm transition hover:bg-bronze-500/[.07]',
                          !n.gelezenOp && 'bg-bronze-500/[.05]')}>
                        <div className={clsx('leading-snug', !n.gelezenOp ? 'font-semibold text-inkt' : 'text-inkt-body')}>{n.titel}</div>
                        {n.boodschap && <div className="mt-0.5 text-xs leading-snug text-inkt-muted">{n.boodschap}</div>}
                        <div className="mt-1 text-xs text-inkt-faint">{relatieveTijd(n.aangemaaktOp)}</div>
                      </button>
                    )))}
                  </div>
                </div>
              )}
            </div>
            <div className="cijfers hidden text-xs text-inkt-muted sm:block">
              KW {Math.ceil((new Date().getMonth() + 1) / 3)} · {new Date().getFullYear()}
            </div>
          </div>
        </header>
        {/* Volle breedte: de lijsten met leads, artikelen en dossiers hebben
            veel kolommen en een harde grens van 1120 liet rechts een brede
            lege strook staan. Een ruime bovengrens houdt de leesbaarheid op
            een heel breed scherm intact. */}
        <main className="mx-auto w-full max-w-[1800px] px-6 py-8 xl:px-10">
          <Suspense fallback={<div className="py-16 text-center text-sm text-inkt-faint">Laden…</div>}>
            <Outlet />
          </Suspense>
        </main>
      </div>
      {/* Vraag bij Esc tijdens het bewerken (TS-05 L42); buiten de zijbalk, die een transform heeft. */}
      <EscBevestiging />
    </div>
  )
}
