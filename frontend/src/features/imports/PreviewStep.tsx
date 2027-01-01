import { useMutation, useQuery } from '@tanstack/react-query'
import { useState } from 'react'

import { apiErrorMessage } from '../../shared/api/client'
import { formatLocalDate, formatMoney } from '../../shared/format'
import type { ImportDetail, ImportRow, ImportRowStatus } from '../../shared/types'
import { Alert } from '../../shared/ui/Alert'
import {
  primaryButtonClass,
  secondaryButtonClass,
} from '../../shared/ui/styles'
import { fetchImportRows, updateImportMapping } from './api'

const ROWS_PAGE_SIZE = 20

const STATUS_META: Record<ImportRowStatus, { label: string; className: string }> = {
  valid: { label: 'Válida', className: 'bg-emerald-100 text-emerald-800' },
  error: { label: 'Con error', className: 'bg-red-100 text-red-800' },
  duplicate: { label: 'Duplicada', className: 'bg-amber-100 text-amber-800' },
  imported: { label: 'Importada', className: 'bg-emerald-100 text-emerald-800' },
  skipped: { label: 'Omitida', className: 'bg-slate-200 text-slate-700' },
}

function summaryCards(detail: ImportDetail) {
  const { summary } = detail
  return [
    { label: 'Total', value: summary.total },
    { label: 'Válidas', value: summary.valid },
    { label: 'Con error', value: summary.error },
    { label: 'Duplicadas', value: summary.duplicate },
    { label: 'Importadas', value: summary.imported },
    { label: 'Omitidas', value: summary.skipped },
  ]
}

function rowInterpretation(row: ImportRow, currencyCode: string) {
  const hasValues =
    row.parsed_date !== null ||
    row.parsed_amount_cents !== null ||
    row.parsed_description !== null ||
    row.parsed_category_name !== null
  if (!hasValues) {
    return <span className="text-slate-500">Sin interpretar</span>
  }
  return (
    <div className="min-w-44 space-y-0.5 text-sm">
      {row.parsed_date && (
        <p className="text-slate-700">{formatLocalDate(row.parsed_date)}</p>
      )}
      {row.parsed_amount_cents !== null && (
        <p className="font-semibold text-slate-900">
          {formatMoney(row.parsed_amount_cents, currencyCode)}
        </p>
      )}
      <p className="text-slate-600">{row.parsed_description ?? 'Sin descripción'}</p>
      <p className="text-xs text-slate-500">{row.category_name ?? 'Sin categoría'}</p>
    </div>
  )
}

function rowMessages(row: ImportRow) {
  const hasMessage = Boolean(row.error_message || row.warning)
  const duplicateMessage =
    row.status === 'duplicate' && !hasMessage
      ? row.duplicate_of_payment_id
        ? 'Coincide con un pago existente.'
        : 'Coincide con otra fila del archivo.'
      : null
  return (
    <div className="min-w-44 space-y-1">
      {row.error_message && <p className="text-sm text-red-700">{row.error_message}</p>}
      {row.warning && <p className="text-sm text-amber-800">{row.warning}</p>}
      {duplicateMessage && <p className="text-sm text-amber-800">{duplicateMessage}</p>}
      {!row.error_message && !row.warning && !duplicateMessage && (
        <span className="text-slate-400">—</span>
      )}
    </div>
  )
}

interface PreviewStepProps {
  detail: ImportDetail
  readOnly?: boolean
  onUpdated?: (detail: ImportDetail) => void
  onEditMapping?: () => void
  onConfirm?: () => void
  isConfirming?: boolean
}

export default function PreviewStep({
  detail,
  readOnly = false,
  onUpdated,
  onEditMapping,
  onConfirm,
  isConfirming = false,
}: PreviewStepProps) {
  const [offset, setOffset] = useState(0)
  const canModify = !readOnly && detail.status === 'draft'

  const skipMutation = useMutation({
    mutationFn: (skipDuplicates: boolean) =>
      updateImportMapping(detail.id, {
        mapping: detail.mapping,
        skip_duplicates: skipDuplicates,
      }),
    onSuccess: (updated) => {
      onUpdated?.(updated)
    },
  })

  const rowsQuery = useQuery({
    queryKey: ['imports', 'rows', detail.id, { limit: ROWS_PAGE_SIZE, offset }],
    queryFn: () => fetchImportRows(detail.id, { limit: ROWS_PAGE_SIZE, offset }),
  })

  const rowsData = rowsQuery.data
  const rows = rowsData?.items ?? []
  const totalRows = rowsData?.total ?? 0
  const page = Math.floor(offset / ROWS_PAGE_SIZE) + 1
  const totalPages = Math.max(1, Math.ceil(totalRows / ROWS_PAGE_SIZE))
  const hasPrevious = offset > 0
  const hasNext = offset + ROWS_PAGE_SIZE < totalRows

  return (
    <section aria-label="Vista previa de la importación" className="space-y-4">
      <div className="rounded-2xl border border-slate-200 bg-white p-4 shadow-sm sm:p-6">
        <div className="flex flex-wrap items-start justify-between gap-3">
          <div>
            <h2 className="text-lg font-semibold text-slate-900">Vista previa</h2>
            <p className="mt-1 text-sm text-slate-600">
              Revisa cómo se interpretaron las filas antes de confirmar la importación.
            </p>
          </div>
          {canModify && onEditMapping && (
            <button type="button" className={secondaryButtonClass} onClick={onEditMapping}>
              Editar mapeo
            </button>
          )}
        </div>

        <div
          role="group"
          aria-label="Resumen de la importación"
          className="mt-4 grid gap-3 sm:grid-cols-3 xl:grid-cols-6"
        >
          {summaryCards(detail).map((card) => (
            <div
              key={card.label}
              className="rounded-xl border border-slate-200 bg-slate-50 px-3 py-2"
            >
              <p className="text-xs font-semibold uppercase tracking-wide text-slate-500">
                {card.label}
              </p>
              <p className="mt-1 text-xl font-bold text-slate-900">{card.value}</p>
            </div>
          ))}
        </div>

        <div className="mt-4 rounded-xl border border-slate-200 p-4">
          <label
            htmlFor="import-skip-duplicates"
            className="flex items-start gap-3 text-sm text-slate-700"
          >
            <input
              id="import-skip-duplicates"
              type="checkbox"
              className="mt-0.5 h-4 w-4 accent-emerald-700 disabled:cursor-not-allowed disabled:opacity-60"
              checked={!detail.skip_duplicates}
              disabled={!canModify || skipMutation.isPending}
              onChange={(event) => skipMutation.mutate(!event.target.checked)}
            />
            <span>
              <span className="font-medium text-slate-900">Importar duplicadas</span>
              <span className="mt-0.5 block text-xs text-slate-500">
                Si está desactivado, las filas duplicadas se omiten al confirmar.
              </span>
            </span>
          </label>
          {skipMutation.isPending && (
            <p role="status" className="mt-2 text-xs text-slate-600">
              Actualizando vista previa…
            </p>
          )}
          {skipMutation.isError && (
            <div className="mt-3">
              <Alert tone="error">
                {apiErrorMessage(
                  skipMutation.error,
                  'No se pudo actualizar la opción de duplicados.',
                )}
              </Alert>
            </div>
          )}
        </div>

        {detail.status === 'draft' && onConfirm && (
          <div className="mt-4 flex flex-wrap gap-2">
            <button
              type="button"
              className={primaryButtonClass}
              disabled={isConfirming || skipMutation.isPending}
              onClick={onConfirm}
            >
              {isConfirming ? 'Confirmando…' : 'Confirmar importación'}
            </button>
          </div>
        )}
      </div>

      <div className="rounded-2xl border border-slate-200 bg-white p-4 shadow-sm sm:p-6">
        <h3 className="text-base font-semibold text-slate-900">Filas</h3>

        {rowsQuery.isLoading && (
          <p role="status" className="py-6 text-center text-sm text-slate-600">
            Cargando filas…
          </p>
        )}

        {rowsQuery.isError && (
          <div className="mt-4 space-y-3">
            <Alert tone="error">
              {apiErrorMessage(
                rowsQuery.error,
                'No se pudieron cargar las filas de la importación.',
              )}
            </Alert>
            <button
              type="button"
              className={secondaryButtonClass}
              onClick={() => void rowsQuery.refetch()}
            >
              Reintentar
            </button>
          </div>
        )}

        {rowsData && rows.length === 0 && (
          <p className="mt-4 rounded-xl border border-dashed border-slate-300 p-4 text-sm text-slate-600">
            No hay filas para mostrar.
          </p>
        )}

        {rowsData && rows.length > 0 && (
          <>
            <div className="mt-3 overflow-x-auto">
              <table className="w-full min-w-[44rem] border-collapse text-left">
                <caption className="sr-only">Filas de la importación</caption>
                <thead>
                  <tr className="border-b border-slate-200 text-xs font-semibold uppercase tracking-wide text-slate-500">
                    <th scope="col" className="whitespace-nowrap px-2 py-2">
                      Fila
                    </th>
                    <th scope="col" className="px-2 py-2">
                      Interpretación
                    </th>
                    <th scope="col" className="px-2 py-2">
                      Estado
                    </th>
                    <th scope="col" className="px-2 py-2">
                      Mensaje
                    </th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {rows.map((row) => {
                    const meta = STATUS_META[row.status]
                    return (
                      <tr key={`${detail.id}-${row.row_number}`} className="align-top">
                        <td className="whitespace-nowrap px-2 py-3 text-sm font-medium text-slate-700">
                          {row.row_number}
                        </td>
                        <td className="px-2 py-3">
                          {rowInterpretation(row, detail.currency_code)}
                        </td>
                        <td className="whitespace-nowrap px-2 py-3">
                          <span
                            className={`inline-flex rounded-full px-2 py-0.5 text-xs font-semibold ${meta.className}`}
                          >
                            {meta.label}
                          </span>
                        </td>
                        <td className="px-2 py-3">{rowMessages(row)}</td>
                      </tr>
                    )
                  })}
                </tbody>
              </table>
            </div>

            <nav
              aria-label="Paginación de filas"
              className="mt-4 flex flex-wrap items-center justify-between gap-3 border-t border-slate-200 pt-4"
            >
              <p className="text-sm text-slate-600">
                Página {page} de {totalPages} · {totalRows}{' '}
                {totalRows === 1 ? 'fila' : 'filas'}
              </p>
              <div className="flex gap-2">
                <button
                  type="button"
                  className={secondaryButtonClass}
                  disabled={!hasPrevious}
                  onClick={() => setOffset(Math.max(0, offset - ROWS_PAGE_SIZE))}
                >
                  Anterior
                </button>
                <button
                  type="button"
                  className={secondaryButtonClass}
                  disabled={!hasNext}
                  onClick={() => setOffset(offset + ROWS_PAGE_SIZE)}
                >
                  Siguiente
                </button>
              </div>
            </nav>
          </>
        )}
      </div>
    </section>
  )
}
