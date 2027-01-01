import { useEffect, useState, type ReactNode } from 'react'
import { NavLink, Outlet, useNavigate } from 'react-router-dom'

import logoPagOs from '../assets/logo-pagos.png'
import { useAuth } from '../features/auth/useAuth'
import { avatarUrl } from '../features/profile/api'
import { APP_VERSION } from '../shared/version'
import {
  ChevronLeftIcon,
  ChevronRightIcon,
  CloseIcon,
  HomeIcon,
  ImportIcon,
  InfoIcon,
  LogoutIcon,
  MenuIcon,
  PaymentsIcon,
  StatsIcon,
  UserIcon,
} from './icons'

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
  {
    to: '/payments',
    label: 'Ingresos',
    icon: <PaymentsIcon className="h-5 w-5 shrink-0" />,
  },
  {
    to: '/stats',
    label: 'Estadísticas',
    icon: <StatsIcon className="h-5 w-5 shrink-0" />,
  },
  {
    to: '/imports',
    label: 'Importar',
    icon: <ImportIcon className="h-5 w-5 shrink-0" />,
  },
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
      </div>
    )
  }

  return (
    <div>
      <p className="text-xs text-slate-500">{ATTRIBUTION}</p>
    </div>
  )
}

export default function AppLayout() {
  const { user, logout } = useAuth()
  const navigate = useNavigate()
  const [collapsed, setCollapsed] = useState(readCollapsedPreference)
  const [mobileOpen, setMobileOpen] = useState(false)
  const [loggingOut, setLoggingOut] = useState(false)
  const [failedAvatarUrl, setFailedAvatarUrl] = useState<string | null>(null)

  const profile = user?.profile
  const displayName = profile?.display_name ?? 'Usuario'
  const initials = (profile?.display_name ?? user?.username ?? 'U').trim().slice(0, 1).toUpperCase()
  const avatarSrc = profile?.has_avatar ? avatarUrl(profile) : null
  const showAvatar = avatarSrc !== null && avatarSrc !== failedAvatarUrl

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
              <img src="/favicon-32x32.png" alt="PagOs" className="hidden h-10 w-10 md:block" />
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
            {showAvatar && avatarSrc ? (
              <img
                src={avatarSrc}
                alt={displayName}
                onError={() => setFailedAvatarUrl(avatarSrc)}
                className="h-9 w-9 shrink-0 rounded-full object-cover"
              />
            ) : (
              <span
                aria-hidden="true"
                className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full bg-emerald-100 text-sm font-bold text-emerald-700"
              >
                {initials}
              </span>
            )}
            <div className={`min-w-0 flex-1 ${collapsed ? 'md:hidden' : ''}`}>
              <p className="truncate text-sm font-semibold text-slate-900">{displayName}</p>
              <p className="truncate text-xs text-slate-500">@{user?.username}</p>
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
        <header className="relative sticky top-0 z-20 flex items-center justify-center border-b border-slate-200 bg-white px-4 py-3 md:hidden">
          <button
            type="button"
            onClick={() => setMobileOpen(true)}
            aria-label="Abrir menú de navegación"
            aria-controls="app-sidebar"
            aria-expanded={mobileOpen}
            className="absolute left-4 top-1/2 inline-flex h-9 w-9 -translate-y-1/2 items-center justify-center rounded-lg border border-slate-200 text-slate-700 transition hover:bg-slate-50"
          >
            <MenuIcon className="h-5 w-5" />
          </button>
          <img src={logoPagOs} alt="PagOs" className="h-8 w-auto" />
        </header>

        <main className="mx-auto w-full max-w-5xl flex-1 px-4 py-6 sm:px-6 sm:py-8">
          <Outlet />
        </main>

        <footer className="border-t border-slate-200 bg-white px-4 py-3 text-center text-xs text-slate-500 md:hidden">
          {ATTRIBUTION}
        </footer>
      </div>
    </div>
  )
}
