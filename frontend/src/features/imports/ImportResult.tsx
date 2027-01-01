import { Link } from 'react-router-dom'

import type { ImportDetail } from '../../shared/types'
import { primaryButtonClass } from '../../shared/ui/styles'

export default function ImportResult({ detail }: { detail: ImportDetail }) {
  const { summary } = detail
  return (
    <section
      aria-label="Resultado de la importación"
      className="rounded-2xl border border-emerald-200 bg-emerald-50 p-4 shadow-sm sm:p-6"
    >
      <h2 className="text-lg font-semibold text-emerald-900">Importación completada</h2>
      <p className="mt-1 text-sm text-emerald-900">
        Se importaron {summary.imported}{' '}
        {summary.imported === 1 ? 'ingreso' : 'ingresos'} y se omitieron {summary.skipped}{' '}
        {summary.skipped === 1 ? 'fila' : 'filas'}.
      </p>
      <dl className="mt-4 grid gap-3 sm:grid-cols-4">
        <div className="rounded-xl border border-emerald-200 bg-white/70 px-3 py-2">
          <dt className="text-xs font-semibold uppercase tracking-wide text-emerald-800">
            Importadas
          </dt>
          <dd className="mt-1 text-xl font-bold text-emerald-950">{summary.imported}</dd>
        </div>
        <div className="rounded-xl border border-emerald-200 bg-white/70 px-3 py-2">
          <dt className="text-xs font-semibold uppercase tracking-wide text-emerald-800">
            Omitidas
          </dt>
          <dd className="mt-1 text-xl font-bold text-emerald-950">{summary.skipped}</dd>
        </div>
        <div className="rounded-xl border border-emerald-200 bg-white/70 px-3 py-2">
          <dt className="text-xs font-semibold uppercase tracking-wide text-emerald-800">
            Con error
          </dt>
          <dd className="mt-1 text-xl font-bold text-emerald-950">{summary.error}</dd>
        </div>
        <div className="rounded-xl border border-emerald-200 bg-white/70 px-3 py-2">
          <dt className="text-xs font-semibold uppercase tracking-wide text-emerald-800">
            Total
          </dt>
          <dd className="mt-1 text-xl font-bold text-emerald-950">{summary.total}</dd>
        </div>
      </dl>
      <Link to="/payments" className={`${primaryButtonClass} mt-4`}>
        Ver ingresos
      </Link>
    </section>
  )
}
