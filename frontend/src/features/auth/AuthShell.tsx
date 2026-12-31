import type { ReactNode } from 'react'

import authFinanzas from '../../assets/auth-finanzas.avif'
import logoPagOs from '../../assets/logo-pagos.png'

const highlights = [
  'Registra tus ingresos en segundos.',
  'Mira cómo va tu mes de un vistazo.',
  'Tus datos son privados y solo tuyos.',
]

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
    <div className="flex min-h-screen bg-slate-50">
      <aside className="relative hidden w-1/2 flex-col justify-between overflow-hidden bg-emerald-950 p-10 text-white lg:flex xl:p-14">
        <img
          src={authFinanzas}
          alt=""
          aria-hidden="true"
          decoding="async"
          className="pointer-events-none absolute inset-0 h-full w-full object-cover object-[62%_50%]"
        />
        <div
          aria-hidden="true"
          className="pointer-events-none absolute inset-0 bg-gradient-to-br from-emerald-950/90 via-emerald-800/80 to-teal-950/90"
        />
        <div
          aria-hidden="true"
          className="pointer-events-none absolute -right-24 -top-24 h-80 w-80 rounded-full bg-emerald-500/20 blur-3xl"
        />
        <div
          aria-hidden="true"
          className="pointer-events-none absolute -bottom-32 -left-20 h-96 w-96 rounded-full bg-teal-400/20 blur-3xl"
        />

        <div className="relative inline-flex w-fit rounded-2xl bg-white p-3 shadow-lg shadow-emerald-950/20">
          <img src={logoPagOs} alt="PagOs" className="h-11 w-auto" />
        </div>

        <div className="relative max-w-md">
          <p className="text-xs font-semibold uppercase tracking-[0.2em] text-emerald-200">
            Gestión de ingresos personales
          </p>
          <h2 className="mt-4 text-4xl font-bold leading-tight tracking-tight">
            Tus ingresos claros, día a día.
          </h2>
          <p className="mt-4 text-base leading-relaxed text-emerald-50/90">
            PagOs está pensado para trabajadores independientes y pequeños emprendedores
            que cobran día a día.
          </p>
          <ul className="mt-8 space-y-3 text-sm text-emerald-50">
            {highlights.map((item) => (
              <li key={item} className="flex items-start gap-3">
                <span
                  aria-hidden="true"
                  className="mt-1.5 inline-block h-2 w-2 shrink-0 rounded-full bg-emerald-300"
                />
                <span>{item}</span>
              </li>
            ))}
          </ul>
        </div>

        <p className="relative text-xs text-emerald-100/80">
          PagOs · Licencia MIT · Software libre
        </p>
      </aside>

      <main className="flex flex-1 flex-col">
        <header className="px-6 py-5 lg:hidden">
          <img src={logoPagOs} alt="PagOs" className="h-10 w-auto" />
        </header>

        <div className="flex flex-1 items-start justify-center px-4 pb-12 pt-2 sm:items-center sm:px-6 sm:pt-0">
          <div className="w-full max-w-md rounded-2xl border border-slate-200 bg-white p-6 shadow-lg shadow-slate-200/60 sm:p-8">
            <div className="mb-6 h-1 w-12 rounded-full bg-emerald-600" />
            <h1 className="text-2xl font-bold tracking-tight text-slate-900">{title}</h1>
            <p className="mt-2 text-sm text-slate-600">{subtitle}</p>
            <div className="mt-6">{children}</div>
            {footer && (
              <div className="mt-6 border-t border-slate-100 pt-4 text-center text-sm text-slate-600">
                {footer}
              </div>
            )}
          </div>
        </div>

        <footer className="px-6 py-5 text-center text-xs text-slate-500 lg:hidden">
          PagOs · Tus ingresos claros · Licencia MIT
        </footer>
      </main>
    </div>
  )
}
