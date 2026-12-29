import { useQuery } from '@tanstack/react-query'
import { useState, type FormEvent } from 'react'
import {
  Bar,
  BarChart,
  CartesianGrid,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts'

import { apiErrorMessage } from '../../shared/api/client'
import {
  formatDateRangeIso,
  formatLocalDate,
  formatMoney,
  formatPercentHundredths,
  formatSignedMoney,
  inclusiveDayCountIso,
  last30DaysIso,
  monthBoundsIso,
  monthLabel,
  previousMonthBoundsIso,
  todayInTimeZone,
  yearBoundsIso,
} from '../../shared/format'
import type { SeriesBucket, StatsGranularity } from '../../shared/types'
import { Alert } from '../../shared/ui/Alert'
import {
  errorClass,
  inputClass,
  labelClass,
  primaryButtonClass,
  secondaryButtonClass,
} from '../../shared/ui/styles'
import { useAuth } from '../auth/useAuth'
import { fetchStatsOverview } from './api'

type PeriodPreset = 'this_month' | 'previous_month' | 'last_30_days' | 'this_year' | 'custom'

const PERIOD_OPTIONS: Array<{ value: PeriodPreset; label: string }> = [
  { value: 'this_month', label: 'Este mes' },
  { value: 'previous_month', label: 'Mes pasado' },
  { value: 'last_30_days', label: 'Últimos 30 días' },
  { value: 'this_year', label: 'Este año' },
  { value: 'custom', label: 'Personalizado' },
]

const GRANULARITY_OPTIONS: Array<{ value: StatsGranularity; label: string }> = [
  { value: 'day', label: 'Día' },
  { value: 'week', label: 'Semana' },
  { value: 'month', label: 'Mes' },
]

const GRANULARITY_TEXT: Record<StatsGranularity, string> = {
  day: 'por día',
  week: 'por semana',
  month: 'por mes',
}

function toggleButtonClass(active: boolean): string {
  return `rounded-lg border px-3 py-1.5 text-sm font-semibold transition focus:outline-none focus-visible:ring-2 focus-visible:ring-emerald-600 focus-visible:ring-offset-2 ${
    active
      ? 'border-emerald-700 bg-emerald-700 text-white shadow-sm'
      : 'border-slate-300 bg-white text-slate-700 hover:bg-slate-50'
  }`
}

function paymentCountLabel(count: number): string {
  return `${count} ${count === 1 ? 'pago' : 'pagos'}`
}

function periodRange(
  preset: PeriodPreset,
  today: string,
  custom: { from: string; to: string } | null,
): { from: string; to: string } {
  switch (preset) {
    case 'this_month':
      return monthBoundsIso(today)
    case 'previous_month':
      return previousMonthBoundsIso(today)
    case 'last_30_days':
      return last30DaysIso(today)
    case 'this_year':
      return yearBoundsIso(today)
    case 'custom':
      return custom ?? monthBoundsIso(today)
  }
}

interface ChartPoint {
  label: string
  rangeLabel: string
  income: number
  income_cents: number
  payment_count: number
}

function bucketLabels(
  bucket: SeriesBucket,
  granularity: StatsGranularity,
): { axisLabel: string; rangeLabel: string } {
  if (granularity === 'week') {
    return {
      axisLabel: formatLocalDate(bucket.start),
      rangeLabel: formatDateRangeIso(bucket.start, bucket.end),
    }
  }
  if (granularity === 'month') {
    const label = monthLabel(bucket.start.slice(0, 7))
    return { axisLabel: label, rangeLabel: label }
  }
  return {
    axisLabel: formatLocalDate(bucket.start).slice(0, 5),
    rangeLabel: formatLocalDate(bucket.start),
  }
}

function buildChartData(series: SeriesBucket[], granularity: StatsGranularity): ChartPoint[] {
  return series.map((bucket) => {
    const labels = bucketLabels(bucket, granularity)
    return {
      label: labels.axisLabel,
      rangeLabel: labels.rangeLabel,
      income: bucket.income_cents / 100,
      income_cents: bucket.income_cents,
      payment_count: bucket.payment_count,
    }
  })
}

interface SeriesTooltipProps {
  active?: boolean
  payload?: ReadonlyArray<{ payload?: ChartPoint }>
  currencyCode: string
}

function SeriesTooltip({ active, payload, currencyCode }: SeriesTooltipProps) {
  if (!active || !payload || payload.length === 0) return null
  const point = payload[0]?.payload
  if (!point) return null
  return (
    <div className="rounded-lg border border-slate-200 bg-white px-3 py-2 text-xs shadow-md">
      <p className="font-semibold text-slate-900">{point.rangeLabel}</p>
      <p className="mt-1 text-slate-700">
        Ingresos: {formatMoney(point.income_cents, currencyCode)}
      </p>
      <p className="text-slate-600">Pagos: {point.payment_count}</p>
    </div>
  )
}

export default function StatsPage() {
  const { user } = useAuth()
  const [period, setPeriod] = useState<PeriodPreset>('this_month')
  const [granularity, setGranularity] = useState<StatsGranularity>('day')
  const [customFrom, setCustomFrom] = useState('')
  const [customTo, setCustomTo] = useState('')
  const [appliedCustom, setAppliedCustom] = useState<{ from: string; to: string } | null>(null)
  const [rangeError, setRangeError] = useState<string | null>(null)

  const profile = user?.profile
  const currencyCode = profile?.currency_code ?? 'USD'
  const timezone = profile?.timezone ?? 'America/Lima'
  const today = todayInTimeZone(timezone)
  const range = periodRange(period, today, appliedCustom)

  const statsQuery = useQuery({
    queryKey: [
      'stats',
      'overview',
      { from: range.from, to: range.to, granularity, currency: currencyCode, timezone },
    ],
    queryFn: () =>
      fetchStatsOverview({ from: range.from, to: range.to, granularity }),
    enabled: Boolean(user),
  })

  if (!user) return null

  const data = statsQuery.data
  const chartData = data ? buildChartData(data.series, data.granularity) : []
  const isEmpty = data !== undefined && data.payment_count === 0
  const differenceTone =
    data && data.comparison.difference_cents > 0
      ? 'text-emerald-700'
      : data && data.comparison.difference_cents < 0
        ? 'text-red-700'
        : 'text-slate-900'

  const selectPeriod = (next: PeriodPreset) => {
    setRangeError(null)
    setPeriod(next)
    if (next === 'custom') {
      const seed = appliedCustom ?? range
      setCustomFrom(seed.from)
      setCustomTo(seed.to)
    }
  }

  const applyCustomPeriod = (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault()
    if (!customFrom || !customTo) {
      setRangeError('Elige la fecha «Desde» y «Hasta».')
      return
    }
    if (customFrom > customTo) {
      setRangeError('La fecha «Desde» no puede ser posterior a «Hasta».')
      return
    }
    const dayCount = inclusiveDayCountIso(customFrom, customTo)
    if (dayCount === null) {
      setRangeError('Elige una fecha válida para «Desde» y «Hasta».')
      return
    }
    if (dayCount > 366) {
      setRangeError('El rango máximo es de 366 días.')
      return
    }
    setRangeError(null)
    setAppliedCustom({ from: customFrom, to: customTo })
  }

  return (
    <div className="space-y-6">
      <div>
        <p className="text-sm font-semibold uppercase tracking-wide text-emerald-700">
          Tus ingresos en el tiempo
        </p>
        <h1 className="mt-1 text-3xl font-bold tracking-tight text-slate-900">Estadísticas</h1>
        <p className="mt-1 text-sm text-slate-600">
          Periodo: {formatDateRangeIso(range.from, range.to)}
        </p>
      </div>

      <section
        aria-label="Filtros de estadísticas"
        className="rounded-2xl border border-slate-200 bg-white p-4 shadow-sm sm:p-6"
      >
        <div className="flex flex-wrap gap-x-8 gap-y-4">
          <div>
            <p className="text-sm font-medium text-slate-700">Periodo</p>
            <div role="group" aria-label="Periodo" className="mt-2 flex flex-wrap gap-2">
              {PERIOD_OPTIONS.map((option) => (
                <button
                  key={option.value}
                  type="button"
                  aria-pressed={period === option.value}
                  className={toggleButtonClass(period === option.value)}
                  onClick={() => selectPeriod(option.value)}
                >
                  {option.label}
                </button>
              ))}
            </div>
          </div>

          <div>
            <p className="text-sm font-medium text-slate-700">Granularidad</p>
            <div role="group" aria-label="Granularidad" className="mt-2 flex flex-wrap gap-2">
              {GRANULARITY_OPTIONS.map((option) => (
                <button
                  key={option.value}
                  type="button"
                  aria-pressed={granularity === option.value}
                  className={toggleButtonClass(granularity === option.value)}
                  onClick={() => setGranularity(option.value)}
                >
                  {option.label}
                </button>
              ))}
            </div>
          </div>
        </div>

        {period === 'custom' && (
          <form
            onSubmit={applyCustomPeriod}
            noValidate
            aria-label="Periodo personalizado"
            className="mt-4 border-t border-slate-200 pt-4"
          >
            <div className="flex flex-wrap items-end gap-3">
              <div>
                <label htmlFor="stats-from" className={labelClass}>
                  Desde
                </label>
                <input
                  id="stats-from"
                  type="date"
                  className={`${inputClass} mt-1 sm:w-44`}
                  value={customFrom}
                  onChange={(event) => {
                    setCustomFrom(event.target.value)
                    if (rangeError) setRangeError(null)
                  }}
                />
              </div>
              <div>
                <label htmlFor="stats-to" className={labelClass}>
                  Hasta
                </label>
                <input
                  id="stats-to"
                  type="date"
                  className={`${inputClass} mt-1 sm:w-44`}
                  value={customTo}
                  onChange={(event) => {
                    setCustomTo(event.target.value)
                    if (rangeError) setRangeError(null)
                  }}
                />
              </div>
              <button type="submit" className={primaryButtonClass}>
                Aplicar periodo
              </button>
            </div>
            {rangeError && (
              <p role="alert" className={`${errorClass} mt-2`}>
                {rangeError}
              </p>
            )}
          </form>
        )}
      </section>

      {statsQuery.isLoading && (
        <p
          role="status"
          className="rounded-2xl border border-slate-200 bg-white p-6 text-sm text-slate-600 shadow-sm"
        >
          Cargando estadísticas…
        </p>
      )}

      {statsQuery.isError && (
        <div className="space-y-3">
          <Alert tone="error">
            {apiErrorMessage(
              statsQuery.error,
              'No se pudieron cargar las estadísticas. Inténtalo de nuevo.',
            )}
          </Alert>
          <button
            type="button"
            className={secondaryButtonClass}
            onClick={() => void statsQuery.refetch()}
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
              {data.other_currency_count === 1 ? 'ingreso' : 'ingresos'} en otra moneda que no se
              incluyen en estas estadísticas. Cambia la moneda de tu perfil para verlos.
            </Alert>
          )}

          {isEmpty && <Alert tone="info">No hay ingresos en este periodo.</Alert>}

          <section aria-label="Totales del periodo" className="grid gap-4 sm:grid-cols-3">
            <article className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm">
              <h2 className="text-sm font-semibold uppercase tracking-wide text-slate-500">
                Ingresos
              </h2>
              <p className="mt-2 text-2xl font-bold text-slate-900">
                {formatMoney(data.income_cents, data.currency_code)}
              </p>
              <p className="mt-1 text-xs text-slate-500">Moneda {data.currency_code}</p>
            </article>

            <article className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm">
              <h2 className="text-sm font-semibold uppercase tracking-wide text-slate-500">
                Pagos registrados
              </h2>
              <p className="mt-2 text-2xl font-bold text-slate-900">{data.payment_count}</p>
              <p className="mt-1 text-xs text-slate-500">
                {data.payment_count === 1 ? 'pago en el periodo' : 'pagos en el periodo'}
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
                Durante {data.elapsed_days} {data.elapsed_days === 1 ? 'día' : 'días'}
              </p>
            </article>
          </section>

          <section aria-label="Mejores periodos" className="space-y-3">
            <h2 className="text-lg font-semibold text-slate-900">Mejores periodos</h2>
            <div className="grid gap-4 sm:grid-cols-3">
              <article className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm">
                <h3 className="text-sm font-semibold uppercase tracking-wide text-slate-500">
                  Mejor día
                </h3>
                {data.best_day ? (
                  <>
                    <p className="mt-2 text-2xl font-bold text-slate-900">
                      {formatMoney(data.best_day.income_cents, data.currency_code)}
                    </p>
                    <p className="mt-1 text-xs text-slate-500">
                      {formatLocalDate(data.best_day.date)} ·{' '}
                      {paymentCountLabel(data.best_day.payment_count)}
                    </p>
                  </>
                ) : (
                  <p className="mt-2 text-lg font-semibold text-slate-500">Sin ingresos</p>
                )}
              </article>

              <article className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm">
                <h3 className="text-sm font-semibold uppercase tracking-wide text-slate-500">
                  Mejor semana
                </h3>
                {data.best_week ? (
                  <>
                    <p className="mt-2 text-2xl font-bold text-slate-900">
                      {formatMoney(data.best_week.income_cents, data.currency_code)}
                    </p>
                    <p className="mt-1 text-xs text-slate-500">
                      {formatDateRangeIso(data.best_week.start, data.best_week.end)} · Semana ISO{' '}
                      {data.best_week.iso_week} de {data.best_week.iso_year} ·{' '}
                      {paymentCountLabel(data.best_week.payment_count)}
                    </p>
                  </>
                ) : (
                  <p className="mt-2 text-lg font-semibold text-slate-500">Sin ingresos</p>
                )}
              </article>

              <article className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm">
                <h3 className="text-sm font-semibold uppercase tracking-wide text-slate-500">
                  Mejor mes
                </h3>
                {data.best_month ? (
                  <>
                    <p className="mt-2 text-2xl font-bold text-slate-900">
                      {formatMoney(data.best_month.income_cents, data.currency_code)}
                    </p>
                    <p className="mt-1 text-xs text-slate-500">
                      {monthLabel(data.best_month.month)} ·{' '}
                      {paymentCountLabel(data.best_month.payment_count)}
                    </p>
                  </>
                ) : (
                  <p className="mt-2 text-lg font-semibold text-slate-500">Sin ingresos</p>
                )}
              </article>
            </div>
          </section>

          <section
            aria-label="Comparación con el periodo anterior"
            className="rounded-2xl border border-slate-200 bg-white p-6 shadow-sm"
          >
            <div className="flex flex-wrap items-baseline justify-between gap-2">
              <h2 className="text-lg font-semibold text-slate-900">
                Comparación con el periodo anterior
              </h2>
              <p className="text-xs text-slate-500">
                {formatDateRangeIso(data.comparison.from, data.comparison.to)}
              </p>
            </div>
            <dl className="mt-4 grid gap-4 sm:grid-cols-3">
              <div>
                <dt className="text-xs font-semibold uppercase tracking-wide text-slate-500">
                  Ingresos anteriores
                </dt>
                <dd className="mt-1 text-xl font-bold text-slate-900">
                  {formatMoney(data.comparison.income_cents, data.currency_code)}
                </dd>
                <p className="mt-1 text-xs text-slate-500">
                  {paymentCountLabel(data.comparison.payment_count)}
                </p>
              </div>
              <div>
                <dt className="text-xs font-semibold uppercase tracking-wide text-slate-500">
                  Diferencia
                </dt>
                <dd className={`mt-1 text-xl font-bold ${differenceTone}`}>
                  {formatSignedMoney(data.comparison.difference_cents, data.currency_code)}
                </dd>
              </div>
              <div>
                <dt className="text-xs font-semibold uppercase tracking-wide text-slate-500">
                  Variación
                </dt>
                <dd className={`mt-1 text-xl font-bold ${differenceTone}`}>
                  {data.comparison.percentage_hundredths === null
                    ? 'Sin base de comparación'
                    : formatPercentHundredths(data.comparison.percentage_hundredths, {
                        signed: true,
                      })}
                </dd>
              </div>
            </dl>
          </section>

          <section
            aria-label="Serie temporal"
            className="rounded-2xl border border-slate-200 bg-white p-6 shadow-sm"
          >
            <h2 className="text-lg font-semibold text-slate-900">Serie temporal</h2>

            {isEmpty ? (
              <div className="mt-4 rounded-xl border border-dashed border-slate-300 p-5">
                <p className="text-sm text-slate-600">Sin datos para graficar en este periodo.</p>
              </div>
            ) : (
              <>
                <div
                  role="img"
                  aria-label={`Gráfico de ingresos ${GRANULARITY_TEXT[data.granularity]}`}
                  className="mt-4 h-72 w-full"
                >
                  <ResponsiveContainer width="100%" height="100%">
                    <BarChart
                      data={chartData}
                      margin={{ top: 8, right: 8, left: 0, bottom: 0 }}
                    >
                      <CartesianGrid strokeDasharray="3 3" vertical={false} stroke="#e2e8f0" />
                      <XAxis
                        dataKey="label"
                        tick={{ fontSize: 11, fill: '#475569' }}
                        interval="preserveStartEnd"
                        minTickGap={12}
                      />
                      <YAxis
                        width={96}
                        tick={{ fontSize: 11, fill: '#475569' }}
                        tickFormatter={(value) =>
                          formatMoney(Math.round(Number(value) * 100), data.currency_code)
                        }
                      />
                      <Tooltip
                        content={<SeriesTooltip currencyCode={data.currency_code} />}
                      />
                      <Bar
                        dataKey="income"
                        name="Ingresos"
                        fill="#047857"
                        radius={[4, 4, 0, 0]}
                        maxBarSize={48}
                      />
                    </BarChart>
                  </ResponsiveContainer>
                </div>

                <details className="mt-4">
                  <summary className="cursor-pointer text-sm font-semibold text-emerald-700">
                    Ver datos de la serie
                  </summary>
                  <div className="mt-3 overflow-x-auto">
                    <table className="w-full text-left text-sm">
                      <caption className="sr-only">Datos de la serie</caption>
                      <thead>
                        <tr className="border-b border-slate-200 text-xs uppercase tracking-wide text-slate-500">
                          <th scope="col" className="py-2 pr-4 font-semibold">
                            Periodo
                          </th>
                          <th scope="col" className="py-2 pr-4 text-right font-semibold">
                            Ingresos
                          </th>
                          <th scope="col" className="py-2 text-right font-semibold">
                            Pagos
                          </th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-slate-100">
                        {chartData.map((point, index) => (
                          <tr key={`${point.rangeLabel}-${index}`}>
                            <td className="py-2 pr-4 text-slate-700">{point.rangeLabel}</td>
                            <td className="py-2 pr-4 text-right font-medium text-slate-900">
                              {formatMoney(point.income_cents, data.currency_code)}
                            </td>
                            <td className="py-2 text-right text-slate-700">
                              {point.payment_count}
                            </td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                </details>
              </>
            )}
          </section>

          <section
            aria-label="Desglose por categoría"
            className="rounded-2xl border border-slate-200 bg-white p-6 shadow-sm"
          >
            <h2 className="text-lg font-semibold text-slate-900">Desglose por categoría</h2>
            {data.categories.length === 0 ? (
              <div className="mt-4 rounded-xl border border-dashed border-slate-300 p-5">
                <p className="text-sm text-slate-600">
                  Sin ingresos por categoría en este periodo.
                </p>
              </div>
            ) : (
              <div className="mt-4 overflow-x-auto">
                <table className="w-full text-left text-sm">
                  <caption className="sr-only">Desglose por categoría</caption>
                  <thead>
                    <tr className="border-b border-slate-200 text-xs uppercase tracking-wide text-slate-500">
                      <th scope="col" className="py-2 pr-4 font-semibold">
                        Categoría
                      </th>
                      <th scope="col" className="py-2 pr-4 text-right font-semibold">
                        Ingresos
                      </th>
                      <th scope="col" className="py-2 text-right font-semibold">
                        Porcentaje
                      </th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100">
                    {data.categories.map((category, index) => (
                      <tr key={category.category_id ?? `sin-categoria-${index}`}>
                        <td className="py-2.5 pr-4 font-medium text-slate-900">
                          {category.category_name}
                        </td>
                        <td className="py-2.5 pr-4 text-right text-slate-900">
                          {formatMoney(category.income_cents, data.currency_code)}
                        </td>
                        <td className="py-2.5 text-right text-slate-700">
                          {formatPercentHundredths(category.percentage_hundredths)}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </section>
        </>
      )}
    </div>
  )
}
