import { useState } from 'react'
import { NavLink, Outlet, useNavigate } from 'react-router-dom'

import logoPagOs from '../assets/logo-pagos.png'
import { useAuth } from '../features/auth/useAuth'
import { secondaryButtonClass } from '../shared/ui/styles'
import { APP_VERSION } from '../shared/version'

function navLinkClass({ isActive }: { isActive: boolean }): string {
  return `rounded-lg px-3 py-1.5 text-sm font-medium transition ${
    isActive
      ? 'bg-emerald-50 text-emerald-700'
      : 'text-slate-600 hover:bg-slate-100 hover:text-slate-900'
  }`
}

export default function AppLayout() {
  const { user, logout } = useAuth()
  const navigate = useNavigate()
  const [loggingOut, setLoggingOut] = useState(false)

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
    <div className="flex min-h-screen flex-col">
      <header className="border-b border-slate-200 bg-white">
        <div className="mx-auto flex max-w-5xl flex-wrap items-center justify-between gap-3 px-4 py-3 sm:px-6">
          <NavLink to="/" aria-label="PagOs, ir al inicio" className="shrink-0">
            <img src={logoPagOs} alt="PagOs" className="h-10 w-auto" />
          </NavLink>

          <nav aria-label="Navegación principal" className="flex items-center gap-1">
            <NavLink to="/" end className={navLinkClass}>
              Inicio
            </NavLink>
            <NavLink to="/profile" className={navLinkClass}>
              Perfil
            </NavLink>
            <NavLink to="/about" className={navLinkClass}>
              Acerca de
            </NavLink>
          </nav>

          <div className="flex items-center gap-2">
            <span className="hidden max-w-48 truncate text-sm text-slate-600 md:inline">
              {user?.email}
            </span>
            <button
              type="button"
              className={`${secondaryButtonClass} px-3 py-1.5`}
              onClick={onLogout}
              disabled={loggingOut}
            >
              {loggingOut ? 'Saliendo…' : 'Salir'}
            </button>
          </div>
        </div>
      </header>

      <main className="mx-auto w-full max-w-5xl flex-1 px-4 py-6 sm:px-6 sm:py-8">
        <Outlet />
      </main>

      <footer className="border-t border-slate-200 bg-white">
        <div className="mx-auto flex max-w-5xl flex-wrap items-center justify-between gap-2 px-4 py-4 text-sm text-slate-500 sm:px-6">
          <span>PagOs v{APP_VERSION} · Licencia MIT</span>
          <a
            className="font-medium text-emerald-700 hover:underline"
            href="https://github.com/Juancit015/PagOs"
            target="_blank"
            rel="noreferrer"
          >
            github.com/Juancit015/PagOs
          </a>
        </div>
      </footer>
    </div>
  )
}
