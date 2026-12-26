import type { ReactNode } from 'react'

import logoPagOs from '../../assets/logo-pagos.png'

export function AuthShell({
  title,
  subtitle,
  children,
  footer,
}: {
  title: string
  subtitle: string
  children: ReactNode
  footer?: ReactNode
}) {
  return (
    <div className="flex min-h-screen flex-col bg-gradient-to-br from-emerald-50 via-white to-sky-50">
      <header className="px-6 py-5">
        <img src={logoPagOs} alt="PagOs" className="h-11 w-auto" />
      </header>
      <main className="flex flex-1 items-start justify-center px-4 pb-16 pt-4 sm:items-center sm:pt-0">
        <div className="w-full max-w-md rounded-2xl border border-slate-200 bg-white p-6 shadow-sm sm:p-8">
          <h1 className="text-2xl font-bold tracking-tight text-slate-900">{title}</h1>
          <p className="mt-2 text-sm text-slate-600">{subtitle}</p>
          <div className="mt-6">{children}</div>
          {footer && (
            <div className="mt-6 border-t border-slate-100 pt-4 text-center text-sm text-slate-600">
              {footer}
            </div>
          )}
        </div>
      </main>
      <footer className="px-6 py-5 text-center text-xs text-slate-500">
        PagOs · Tus ingresos claros · Licencia MIT
      </footer>
    </div>
  )
}
