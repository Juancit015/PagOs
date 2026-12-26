import { useEffect, useState, type ReactNode } from 'react'
import { NavLink, Outlet, useNavigate } from 'react-router-dom'

import logoPagOs from '../assets/logo-pagos.png'
import { useAuth } from '../features/auth/useAuth'
import { APP_VERSION } from '../shared/version'
import {
  ChevronLeftIcon,
  ChevronRightIcon,
  CloseIcon,
  GitHubIcon,
  HomeIcon,
  InfoIcon,
  LogoutIcon,
  MenuIcon,
  UserIcon,
} from './icons'

const GITHUB_URL = 'https://github.com/Juancit015/PagOs'
const GITHUB_LABEL = 'github.com/Juancit015/PagOs'
const ATTRIBUTION = `PagOs v${APP_VERSION} · Licencia MIT`
const SIDEBAR_STORAGE_KEY = 'pagos.sidebar.collapsed'

interface NavItem {
  to: string
  label: string
  icon: ReactNode
  end?: boolean
}

const NAV_ITEMS: NavItem[] = [
  { to: '/', label: 'Inicio', icon: <HomeIcon className="h-5 w-5 shrink-0" />, end: true },
  { to: '/profile', label: 'Perfil', icon: <UserIcon className="h-5 w-5 shrink-0" /> },
  { to: '/about', label: 'Acerca de', icon: <InfoIcon className="h-5 w-5 shrink-0" /> },
]

function readCollapsedPreference(): boolean {
  try {
    return window.localStorage.getItem(SIDEBAR_STORAGE_KEY) === 'true'
  } catch {
    return false
  }
}

function saveCollapsedPreference(value: boolean): void {
  try {
    window.localStorage.setItem(SIDEBAR_STORAGE_KEY, String(value))
  } catch {
    // Si el navegador bloquea el almacenamiento local, el estado sigue en memoria.
  }
}

function navLinkClass(isActive: boolean, collapsed: boolean): string {
  return `flex items-center gap-3 rounded-lg px-3 py-2 text-sm font-medium transition ${
    collapsed ? 'md:justify-center md:px-2' : ''
  } ${
    isActive
      ? 'bg-emerald-50 text-emerald-700'
      : 'text-slate-600 hover:bg-slate-100 hover:text-slate-900'
  }`
}

function Attribution({ compact = false }: { compact?: boolean }) {
  if (compact) {
    return (
      <div className="hidden border-t border-slate-200 px-2 py-3 text-center text-xs text-slate-500 md:block">
        <p className="font-semibold text-slate-600" title={ATTRIBUTION}>
          v{APP_VERSION}
        </p>
        <a
          href={GITHUB_URL}
          target="_blank"
          rel="noreferrer"
          aria-label={`GitHub de PagOs: ${GITHUB_LABEL}`}
          title={GITHUB_LABEL}
          className="mt-2 inline-flex text-slate-500 transition hover:text-emerald-700"
        >
          <GitHubIcon className="h-5 w-5" />
        </a>
      </div>
    )
  }

  return (
    <div>
      <p className="text-xs text-slate-500">{ATTRIBUTION}</p>
      <a
        href={GITHUB_URL}
        target="_blank"
        rel="noreferrer"
        className="mt-1.5 inline-flex items-center gap-1.5 text-xs font-medium text-slate-600 transition hover:text-emerald-700"
      >
        <GitHubIcon className="h-4 w-4 shrink-0" />
        <span>{GITHUB_LABEL}</span>
      </a>
    </div>
  )
}

export default function AppLayout() {
  const { user, logout } = useAuth()
  const navigate = useNavigate()
  const [collapsed, setCollapsed] = useState(readCollapsedPreference)
  const [mobileOpen, setMobileOpen] = useState(false)
  const [loggingOut, setLoggingOut] = useState(false)

  const profile = user?.profile
  const initials = (profile?.display_name ?? user?.email ?? 'U').trim().slice(0, 1).toUpperCase()

  useEffect(() => {
    if (!mobileOpen) return
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') setMobileOpen(false)
    }
    window.addEventListener('keydown', onKeyDown)
    return () => window.removeEventListener('keydown', onKeyDown)
  }, [mobileOpen])

  const toggleCollapsed = () => {
    setCollapsed((current) => {
      const next = !current
      saveCollapsedPreference(next)
      return next
    })
  }

  const onLogout = async () => {
    setLoggingOut(true)
    try {
      await logout()
    } catch {
      // La sesión local se limpia igualmente en AuthProvider.
    } finally {
      setLoggingOut(false)
      navigate('/login', { replace: true })
    }
  }

  return (
    <div className="flex min-h-screen">
      {mobileOpen && (
        <div
          role="presentation"
          className="fixed inset-0 z-30 bg-slate-900/40 md:hidden"
          onClick={() => setMobileOpen(false)}
        />
      )}

      <aside
        id="app-sidebar"
        aria-label="Menú lateral"
        className={`fixed inset-y-0 left-0 z-40 flex h-screen w-64 shrink-0 flex-col border-r border-slate-200 bg-white transition-[transform,width] duration-200 ease-out md:sticky md:top-0 md:z-auto md:translate-x-0 ${
          mobileOpen ? 'translate-x-0' : '-translate-x-full'
        } ${collapsed ? 'md:w-[4.75rem]' : 'md:w-64'}`}
      >
        <div
          className={`flex items-center justify-between gap-2 border-b border-slate-200 px-4 py-4 ${
            collapsed ? 'md:flex-col md:justify-center md:px-2' : ''
          }`}
        >
          <div className="flex min-w-0 items-center gap-2">
            <img
              src={logoPagOs}
              alt="PagOs"
              className={`h-9 w-auto ${collapsed ? 'md:hidden' : ''}`}
            />
            {collapsed && (
              <span
                aria-hidden="true"
                className="hidden h-10 w-10 items-center justify-center rounded-xl bg-emerald-600 text-lg font-bold text-white md:flex"
              >
                P
              </span>
            )}
          </div>

          <button
            type="button"
            onClick={toggleCollapsed}
            aria-label={collapsed ? 'Abrir menú lateral' : 'Cerrar menú lateral'}
            aria-expanded={!collapsed}
            title={collapsed ? 'Abrir menú lateral' : 'Cerrar menú lateral'}
            className="hidden h-9 w-9 shrink-0 items-center justify-center rounded-lg border border-slate-200 text-slate-600 transition hover:bg-slate-50 hover:text-slate-900 md:inline-flex"
          >
            {collapsed ? (
              <ChevronRightIcon className="h-4 w-4" />
            ) : (
              <ChevronLeftIcon className="h-4 w-4" />
            )}
          </button>

          <button
            type="button"
            onClick={() => setMobileOpen(false)}
            aria-label="Cerrar menú de navegación"
            className="inline-flex h-9 w-9 shrink-0 items-center justify-center rounded-lg border border-slate-200 text-slate-600 transition hover:bg-slate-50 md:hidden"
          >
            <CloseIcon className="h-4 w-4" />
          </button>
        </div>

        <nav aria-label="Módulos" className="flex-1 overflow-y-auto px-3 py-4">
          <p
            className={`px-3 pb-2 text-[11px] font-semibold uppercase tracking-wider text-slate-400 ${
              collapsed ? 'md:hidden' : ''
            }`}
          >
            Módulos
          </p>
          <ul className="space-y-1">
            {NAV_ITEMS.map((item) => (
              <li key={item.to}>
                <NavLink
                  to={item.to}
                  end={item.end}
                  aria-label={item.label}
                  title={item.label}
                  onClick={() => setMobileOpen(false)}
                  className={({ isActive }) => navLinkClass(isActive, collapsed)}
                >
                  {item.icon}
                  <span className={collapsed ? 'md:hidden' : ''}>{item.label}</span>
                </NavLink>
              </li>
            ))}
          </ul>
        </nav>

        <div className="border-t border-slate-200 p-3">
          <div
            className={`flex items-center gap-3 rounded-xl bg-slate-50 p-2 ${
              collapsed ? 'md:flex-col md:gap-0 md:bg-transparent md:p-0' : ''
            }`}
          >
            <span
              aria-hidden="true"
              className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full bg-emerald-100 text-sm font-bold text-emerald-700"
            >
              {initials}
            </span>
            <div className={`min-w-0 flex-1 ${collapsed ? 'md:hidden' : ''}`}>
              <p className="truncate text-sm font-semibold text-slate-900">
                {profile?.display_name ?? 'Usuario'}
              </p>
              <p className="truncate text-xs text-slate-500">{user?.email}</p>
            </div>
          </div>

          <button
            type="button"
            onClick={onLogout}
            disabled={loggingOut}
            aria-label="Salir"
            title="Salir"
            className="mt-2 inline-flex w-full items-center justify-center gap-2 rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm font-semibold text-slate-700 shadow-sm transition hover:bg-slate-50 focus:outline-none focus-visible:ring-2 focus-visible:ring-emerald-600 focus-visible:ring-offset-2 disabled:cursor-not-allowed disabled:opacity-60"
          >
            <LogoutIcon className="h-4 w-4 shrink-0" />
            <span className={collapsed ? 'md:hidden' : ''}>
              {loggingOut ? 'Saliendo…' : 'Salir'}
            </span>
          </button>
        </div>

        <div className={`border-t border-slate-200 px-4 py-3 ${collapsed ? 'md:hidden' : ''}`}>
          <Attribution />
        </div>
        {collapsed && <Attribution compact />}
      </aside>

      <div className="flex min-w-0 flex-1 flex-col">
        <header className="sticky top-0 z-20 flex items-center justify-between gap-3 border-b border-slate-200 bg-white px-4 py-3 md:hidden">
          <button
            type="button"
            onClick={() => setMobileOpen(true)}
            aria-label="Abrir menú de navegación"
            aria-controls="app-sidebar"
            aria-expanded={mobileOpen}
            className="inline-flex h-9 w-9 items-center justify-center rounded-lg border border-slate-200 text-slate-700 transition hover:bg-slate-50"
          >
            <MenuIcon className="h-5 w-5" />
          </button>
          <img src={logoPagOs} alt="PagOs" className="h-8 w-auto" />
          <a
            href={GITHUB_URL}
            target="_blank"
            rel="noreferrer"
            aria-label={`GitHub de PagOs: ${GITHUB_LABEL}`}
            title={GITHUB_LABEL}
            className="inline-flex h-9 w-9 items-center justify-center rounded-lg border border-slate-200 text-slate-600 transition hover:bg-slate-50 hover:text-slate-900"
          >
            <GitHubIcon className="h-4 w-4" />
          </a>
        </header>

        <main className="mx-auto w-full max-w-5xl flex-1 px-4 py-6 sm:px-6 sm:py-8">
          <Outlet />
        </main>

        <footer className="border-t border-slate-200 bg-white px-4 py-3 text-xs text-slate-500 md:hidden">
          <div className="flex flex-col items-center gap-1 text-center">
            <p>{ATTRIBUTION}</p>
            <a
              href={GITHUB_URL}
              target="_blank"
              rel="noreferrer"
              className="font-medium text-slate-600 transition hover:text-emerald-700"
            >
              {GITHUB_LABEL}
            </a>
          </div>
        </footer>
      </div>
    </div>
  )
}
