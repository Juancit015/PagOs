import { useQuery } from '@tanstack/react-query'
import { Link } from 'react-router-dom'

import { apiErrorMessage } from '../../shared/api/client'
import { formatLocalDate, formatMoney, monthLabel } from '../../shared/format'
import { Alert } from '../../shared/ui/Alert'
import { primaryButtonClass, secondaryButtonClass } from '../../shared/ui/styles'
import { useAuth } from '../auth/useAuth'
import { fetchDashboardSummary } from './api'

export default function DashboardPage() {
  const { user } = useAuth()
  const query = useQuery({
    queryKey: ['dashboard', 'summary'],
    queryFn: () => fetchDashboardSummary(),
  })

  if (!user) return null

  const { profile } = user
  const data = query.data

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-start justify-between gap-4">
        <div>
          <p className="text-sm font-semibold uppercase tracking-wide text-emerald-700">
            Tu mes en un vistazo
          </p>
          <h1 className="mt-1 text-3xl font-bold tracking-tight text-slate-900">
            Hola, {profile.display_name}
          </h1>
          {data && (
            <p className="mt-1 text-sm capitalize text-slate-600">{monthLabel(data.month)}</p>
          )}
        </div>
        <Link to="/payments?nuevo=1" className={primaryButtonClass}>
          Registrar ingreso
        </Link>
      </div>

      {query.isLoading && (
        <p
          role="status"
          className="rounded-2xl border border-slate-200 bg-white p-6 text-sm text-slate-600 shadow-sm"
        >
          Cargando tu resumen…
        </p>
      )}

      {query.isError && (
        <div className="space-y-3">
          <Alert tone="error">
            {apiErrorMessage(
              query.error,
              'No se pudo cargar el resumen. Inténtalo de nuevo.',
            )}
          </Alert>
          <button
            type="button"
            className={secondaryButtonClass}
            onClick={() => void query.refetch()}
          >
            Reintentar
          </button>
        </div>
      )}

      {data && (
        <>
          {data.other_currency_count > 0 && (
            <Alert tone="info">
              Tienes {data.other_currency_count}{' '}
              {data.other_currency_count === 1 ? 'ingreso' : 'ingresos'} en otra moneda que no
              se incluyen en estos totales. Cambia la moneda de tu perfil para verlos.
            </Alert>
          )}

          <section aria-label="Resumen del mes" className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
            <article className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm">
              <h2 className="text-sm font-semibold uppercase tracking-wide text-slate-500">
                Ingresos del mes
              </h2>
              <p className="mt-2 text-2xl font-bold text-slate-900">
                {formatMoney(data.income_cents, data.currency_code)}
              </p>
              <p className="mt-1 text-xs text-slate-500">Moneda {data.currency_code}</p>
            </article>

            <article className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm">
              <h2 className="text-sm font-semibold uppercase tracking-wide text-slate-500">
                Ingresos registrados
              </h2>
              <p className="mt-2 text-2xl font-bold text-slate-900">{data.payment_count}</p>
              <p className="mt-1 text-xs text-slate-500">
                {data.payment_count === 1 ? 'ingreso en el mes' : 'ingresos en el mes'}
              </p>
            </article>

            <article className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm">
              <h2 className="text-sm font-semibold uppercase tracking-wide text-slate-500">
                Promedio diario
              </h2>
              <p className="mt-2 text-2xl font-bold text-slate-900">
                {formatMoney(data.average_daily_cents, data.currency_code)}
              </p>
              <p className="mt-1 text-xs text-slate-500">
                Durante {data.elapsed_days} de {data.days_in_month} días
              </p>
            </article>

            <article className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm">
              <div className="flex flex-wrap items-center gap-2">
                <h2 className="text-sm font-semibold uppercase tracking-wide text-slate-500">
                  Proyección mensual
                </h2>
                <span className="rounded-full bg-amber-100 px-2 py-0.5 text-xs font-semibold text-amber-800">
                  Estimación
                </span>
              </div>
              <p className="mt-2 text-2xl font-bold text-slate-900">
                {data.projection_cents === null
                  ? '—'
                  : formatMoney(data.projection_cents, data.currency_code)}
              </p>
              <p className="mt-1 text-xs text-slate-500">
                Estimación lineal según tu ritmo actual; no es un dato real.
              </p>
            </article>
          </section>

          <section
            aria-label="Actividad reciente"
            className="rounded-2xl border border-slate-200 bg-white p-6 shadow-sm"
          >
            <div className="flex flex-wrap items-center justify-between gap-2">
              <h2 className="text-lg font-semibold text-slate-900">Actividad reciente</h2>
              <Link
                to="/payments"
                className="text-sm font-semibold text-emerald-700 hover:underline"
              >
                Ver todos
              </Link>
            </div>

            {data.recent_payments.length === 0 ? (
              <div className="mt-4 flex flex-col items-start gap-3 rounded-xl border border-dashed border-slate-300 p-5">
                <p className="text-sm text-slate-600">
                  Aún no has registrado ingresos este mes.
                </p>
                <Link to="/payments?nuevo=1" className={primaryButtonClass}>
                  Registrar ingreso
                </Link>
              </div>
            ) : (
              <ul className="mt-3 divide-y divide-slate-100">
                {data.recent_payments.map((payment) => (
                  <li
                    key={payment.id}
                    className="flex flex-wrap items-center justify-between gap-2 py-3"
                  >
                    <div className="min-w-0">
                      <p className="font-medium text-slate-900">
                        {payment.description ??
                          payment.category?.name ??
                          'Ingreso sin descripción'}
                      </p>
                      <p className="text-xs text-slate-500">
                        {formatLocalDate(payment.paid_on)}
                        {payment.description && payment.category
                          ? ` · ${payment.category.name}`
                          : ''}
                      </p>
                    </div>
                    <p className="font-semibold text-slate-900">
                      {formatMoney(payment.amount_cents, payment.currency_code)}
                    </p>
                  </li>
                ))}
              </ul>
            )}
          </section>
        </>
      )}
    </div>
  )
}
