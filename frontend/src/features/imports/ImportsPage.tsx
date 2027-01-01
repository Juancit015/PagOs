import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { useRef, useState, type ChangeEvent, type FormEvent } from 'react'

import { ApiError, apiErrorMessage } from '../../shared/api/client'
import type { ImportDetail, ImportListItem, ImportStatus } from '../../shared/types'
import { Alert } from '../../shared/ui/Alert'
import {
  dangerButtonClass,
  inputClass,
  labelClass,
  primaryButtonClass,
  secondaryButtonClass,
} from '../../shared/ui/styles'
import {
  confirmImport,
  discardImport,
  fetchImport,
  fetchImports,
  uploadImport,
} from './api'
import ImportResult from './ImportResult'
import MappingStep from './MappingStep'
import PreviewStep from './PreviewStep'

const HISTORY_PAGE_SIZE = 10
const MAX_FILE_BYTES = 2 * 1024 * 1024

const STATUS_META: Record<ImportStatus, { label: string; className: string }> = {
  draft: { label: 'Borrador', className: 'bg-sky-100 text-sky-800' },
  confirmed: { label: 'Confirmada', className: 'bg-emerald-100 text-emerald-800' },
  discarded: { label: 'Descartada', className: 'bg-slate-200 text-slate-700' },
}

const dateTimeFormatter = new Intl.DateTimeFormat('es-PE', {
  dateStyle: 'short',
  timeStyle: 'short',
})

function formatDateTime(value: string): string {
  const date = new Date(value)
  return Number.isNaN(date.getTime()) ? value : dateTimeFormatter.format(date)
}

function validateFile(file: File): string | null {
  const name = file.name.toLowerCase()
  if (!name.endsWith('.csv') && !name.endsWith('.xlsx')) {
    return 'Formato no admitido. Selecciona un archivo .csv o .xlsx.'
  }
  if (file.size > MAX_FILE_BYTES) {
    return 'El archivo supera el máximo permitido de 2 MB.'
  }
  return null
}

function summaryText(item: ImportListItem): string {
  const { summary } = item
  const parts = [
    `${summary.total} filas`,
    `${summary.valid} válidas`,
    `${summary.duplicate} duplicadas`,
    `${summary.error} con error`,
  ]
  if (item.status === 'confirmed' || summary.imported > 0 || summary.skipped > 0) {
    parts.push(`${summary.imported} importadas`, `${summary.skipped} omitidas`)
  }
  return parts.join(' · ')
}

function detailKey(id: string) {
  return ['imports', 'detail', id] as const
}

export default function ImportsPage() {
  const queryClient = useQueryClient()
  const fileInputRef = useRef<HTMLInputElement>(null)

  const [file, setFile] = useState<File | null>(null)
  const [uploadError, setUploadError] = useState<string | null>(null)
  const [selectedId, setSelectedId] = useState<string | null>(null)
  const [editingMapping, setEditingMapping] = useState(false)
  const [historyOffset, setHistoryOffset] = useState(0)
  const [discardingId, setDiscardingId] = useState<string | null>(null)
  const [notice, setNotice] = useState<string | null>(null)

  const listQuery = useQuery({
    queryKey: ['imports', 'list', { limit: HISTORY_PAGE_SIZE, offset: historyOffset }],
    queryFn: () => fetchImports({ limit: HISTORY_PAGE_SIZE, offset: historyOffset }),
  })

  const detailQuery = useQuery({
    queryKey: ['imports', 'detail', selectedId],
    queryFn: () => fetchImport(selectedId ?? ''),
    enabled: Boolean(selectedId),
  })

  const uploadMutation = useMutation({
    mutationFn: uploadImport,
    onSuccess: (detail) => {
      queryClient.setQueryData(detailKey(detail.id), detail)
      setSelectedId(detail.id)
      setEditingMapping(false)
      setNotice('Archivo cargado. Revisa el mapeo y la vista previa.')
      setUploadError(null)
      setFile(null)
      if (fileInputRef.current) fileInputRef.current.value = ''
      void queryClient.invalidateQueries({ queryKey: ['imports', 'list'] })
    },
    onError: (error) => {
      setUploadError(
        apiErrorMessage(error, 'No se pudo subir el archivo. Inténtalo de nuevo.'),
      )
    },
  })

  const confirmMutation = useMutation({
    mutationFn: (id: string) => confirmImport(id),
    onSuccess: (updated) => {
      queryClient.setQueryData(detailKey(updated.id), updated)
      setNotice('Importación confirmada.')
      void queryClient.invalidateQueries({ queryKey: ['imports'] })
      void queryClient.invalidateQueries({ queryKey: ['payments'] })
      void queryClient.invalidateQueries({ queryKey: ['dashboard'] })
      void queryClient.invalidateQueries({ queryKey: ['stats'] })
      void queryClient.invalidateQueries({ queryKey: ['categories'] })
    },
    onError: (error) => {
      if (error instanceof ApiError && error.status === 409) {
        void queryClient.invalidateQueries({ queryKey: ['imports'] })
      }
    },
  })

  const discardMutation = useMutation({
    mutationFn: (id: string) => discardImport(id),
    onSuccess: (_data, id) => {
      setDiscardingId(null)
      setNotice('Borrador descartado.')
      if (selectedId === id) {
        setEditingMapping(false)
        confirmMutation.reset()
      }
      void queryClient.invalidateQueries({ queryKey: ['imports'] })
    },
    onError: (error) => {
      if (error instanceof ApiError && error.status === 409) {
        void queryClient.invalidateQueries({ queryKey: ['imports'] })
      }
    },
  })

  const handleFileChange = (event: ChangeEvent<HTMLInputElement>) => {
    setFile(event.target.files?.[0] ?? null)
    setUploadError(null)
    uploadMutation.reset()
  }

  const handleUpload = (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault()
    if (!file) {
      setUploadError('Selecciona un archivo CSV o XLSX.')
      return
    }
    const validationError = validateFile(file)
    if (validationError) {
      setUploadError(validationError)
      return
    }
    setUploadError(null)
    uploadMutation.mutate(file)
  }

  const openDetail = (id: string) => {
    setSelectedId(id)
    setEditingMapping(false)
    confirmMutation.reset()
    discardMutation.reset()
    setNotice(null)
  }

  const handleDetailUpdated = (updated: ImportDetail) => {
    queryClient.setQueryData(detailKey(updated.id), updated)
    void queryClient.invalidateQueries({ queryKey: ['imports', 'list'] })
    void queryClient.invalidateQueries({ queryKey: ['imports', 'rows', updated.id] })
  }

  const handleMappingSaved = (updated: ImportDetail) => {
    handleDetailUpdated(updated)
    setEditingMapping(false)
    setNotice('Mapeo actualizado.')
  }

  const items = listQuery.data?.items ?? []
  const historyTotal = listQuery.data?.total ?? 0
  const historyPage = Math.floor(historyOffset / HISTORY_PAGE_SIZE) + 1
  const historyTotalPages = Math.max(1, Math.ceil(historyTotal / HISTORY_PAGE_SIZE))
  const hasPreviousPage = historyOffset > 0
  const hasNextPage = historyOffset + HISTORY_PAGE_SIZE < historyTotal
  const detail = detailQuery.data

  return (
    <div className="space-y-6">
      <div>
        <p className="text-sm font-semibold uppercase tracking-wide text-emerald-700">
          Importaciones
        </p>
        <h1 className="mt-1 text-3xl font-bold tracking-tight text-slate-900">
          Importar ingresos
        </h1>
        <p className="mt-1 text-sm text-slate-600">
          Sube un CSV o XLSX, revisa cómo se interpretan las filas y confirma los ingresos.
        </p>
      </div>

      {notice && <Alert tone="success">{notice}</Alert>}

      <section
        aria-label="Subir archivo"
        className="rounded-2xl border border-slate-200 bg-white p-4 shadow-sm sm:p-6"
      >
        <h2 className="text-lg font-semibold text-slate-900">Subir archivo</h2>
        <p className="mt-1 text-sm text-slate-600">
          Archivo CSV o XLSX de hasta 2 MB, 5 000 filas y 50 columnas. Solo se guardan los
          datos procesados, no el archivo original.
        </p>
        <form onSubmit={handleUpload} noValidate className="mt-4 space-y-4">
          <div>
            <label htmlFor="import-file" className={labelClass}>
              Archivo CSV o XLSX
            </label>
            <input
              ref={fileInputRef}
              id="import-file"
              type="file"
              accept=".csv,.xlsx"
              className={`${inputClass} mt-1 file:mr-3 file:rounded-md file:border-0 file:bg-slate-100 file:px-3 file:py-1.5 file:text-sm file:font-semibold file:text-slate-700 hover:file:bg-slate-200`}
              disabled={uploadMutation.isPending}
              onChange={handleFileChange}
            />
            <p className="mt-1 text-xs text-slate-500">
              La primera fila del archivo debe contener los encabezados.
            </p>
          </div>
          {uploadError && <Alert tone="error">{uploadError}</Alert>}
          {uploadMutation.isError && !uploadError && (
            <Alert tone="error">
              {apiErrorMessage(
                uploadMutation.error,
                'No se pudo subir el archivo. Inténtalo de nuevo.',
              )}
            </Alert>
          )}
          <button
            type="submit"
            className={primaryButtonClass}
            disabled={uploadMutation.isPending || !file}
          >
            {uploadMutation.isPending ? 'Subiendo…' : 'Subir archivo'}
          </button>
        </form>
      </section>

      {selectedId && (
        <div className="space-y-4">
          {detailQuery.isLoading && (
            <section className="rounded-2xl border border-slate-200 bg-white p-6 shadow-sm">
              <p role="status" className="text-sm text-slate-600">
                Cargando importación…
              </p>
            </section>
          )}

          {detailQuery.isError && !detail && (
            <div className="space-y-3">
              <Alert tone="error">
                {apiErrorMessage(
                  detailQuery.error,
                  'No se pudo cargar la importación. Inténtalo de nuevo.',
                )}
              </Alert>
              <button
                type="button"
                className={secondaryButtonClass}
                onClick={() => void detailQuery.refetch()}
              >
                Reintentar
              </button>
            </div>
          )}

          {detail && (
            <>
              <section
                aria-label="Detalle de la importación"
                className="rounded-2xl border border-slate-200 bg-white p-4 shadow-sm sm:p-6"
              >
                <div className="flex flex-wrap items-start justify-between gap-3">
                  <div className="min-w-0">
                    <h2 className="break-all text-lg font-semibold text-slate-900">
                      {detail.original_filename}
                    </h2>
                    <p className="mt-1 text-sm text-slate-600">
                      Moneda {detail.currency_code} · Subida el{' '}
                      {formatDateTime(detail.created_at)}
                    </p>
                  </div>
                  <span
                    className={`inline-flex rounded-full px-2.5 py-0.5 text-xs font-semibold ${STATUS_META[detail.status].className}`}
                  >
                    {STATUS_META[detail.status].label}
                  </span>
                </div>
              </section>

              {confirmMutation.isError && (
                <Alert tone="error">
                  {apiErrorMessage(
                    confirmMutation.error,
                    'No se pudo confirmar la importación. Inténtalo de nuevo.',
                  )}
                </Alert>
              )}

              {detail.status === 'confirmed' && <ImportResult detail={detail} />}

              {detail.status === 'discarded' && (
                <Alert tone="info">
                  Esta importación fue descartada y no puede modificarse ni confirmarse.
                </Alert>
              )}

              {detail.status === 'draft' &&
                (editingMapping || detail.pending_mapping ? (
                  <MappingStep
                    key={detail.id}
                    detail={detail}
                    onSaved={handleMappingSaved}
                    onCancel={
                      editingMapping && !detail.pending_mapping
                        ? () => setEditingMapping(false)
                        : undefined
                    }
                  />
                ) : (
                  <PreviewStep
                    key={detail.id}
                    detail={detail}
                    onUpdated={handleDetailUpdated}
                    onEditMapping={() => setEditingMapping(true)}
                    onConfirm={() => confirmMutation.mutate(detail.id)}
                    isConfirming={confirmMutation.isPending}
                  />
                ))}

              {detail.status !== 'draft' && (
                <PreviewStep key={`snapshot-${detail.id}`} detail={detail} readOnly />
              )}
            </>
          )}
        </div>
      )}

      <section
        aria-label="Historial de importaciones"
        className="rounded-2xl border border-slate-200 bg-white p-4 shadow-sm sm:p-6"
      >
        <div>
          <h2 className="text-lg font-semibold text-slate-900">Historial</h2>
          <p className="mt-1 text-sm text-slate-600">
            Tus importaciones más recientes, incluidas las confirmadas y descartadas.
          </p>
        </div>

        {listQuery.isLoading && (
          <p role="status" className="py-6 text-center text-sm text-slate-600">
            Cargando importaciones…
          </p>
        )}

        {listQuery.isError && (
          <div className="mt-4 space-y-3">
            <Alert tone="error">
              {apiErrorMessage(
                listQuery.error,
                'No se pudo cargar el historial de importaciones.',
              )}
            </Alert>
            <button
              type="button"
              className={secondaryButtonClass}
              onClick={() => void listQuery.refetch()}
            >
              Reintentar
            </button>
          </div>
        )}

        {listQuery.data && items.length === 0 && (
          <div className="mt-4 rounded-xl border border-dashed border-slate-300 p-5">
            <p className="font-medium text-slate-900">Aún no tienes importaciones.</p>
            <p className="text-sm text-slate-600">
              Sube tu primer archivo CSV o XLSX para empezar.
            </p>
          </div>
        )}

        {listQuery.data && items.length > 0 && (
          <>
            <ul className="mt-4 divide-y divide-slate-100">
              {items.map((item) => (
                <li
                  key={item.id}
                  className="flex flex-wrap items-start justify-between gap-3 py-4"
                >
                  <div className="min-w-0 flex-1">
                    <div className="flex flex-wrap items-center gap-2">
                      <p className="break-all font-medium text-slate-900">
                        {item.original_filename}
                      </p>
                      <span
                        className={`inline-flex rounded-full px-2 py-0.5 text-xs font-semibold ${STATUS_META[item.status].className}`}
                      >
                        {STATUS_META[item.status].label}
                      </span>
                    </div>
                    <p className="mt-1 text-xs text-slate-500">
                      {formatDateTime(item.created_at)} · {item.currency_code}
                    </p>
                    <p className="mt-1 text-sm text-slate-600">{summaryText(item)}</p>
                  </div>

                  <div className="flex flex-wrap items-center gap-2">
                    {discardingId === item.id ? (
                      <div className="w-full rounded-lg border border-red-200 bg-red-50 p-3 text-sm text-red-800 sm:w-auto">
                        <p className="font-medium">
                          ¿Descartar este borrador? Sus filas no se importarán.
                        </p>
                        <div className="mt-2 flex flex-wrap gap-2">
                          <button
                            type="button"
                            className="inline-flex items-center justify-center rounded-lg bg-red-700 px-3 py-1.5 text-xs font-semibold text-white transition hover:bg-red-800 disabled:cursor-not-allowed disabled:opacity-60"
                            disabled={discardMutation.isPending}
                            onClick={() => discardMutation.mutate(item.id)}
                          >
                            {discardMutation.isPending ? 'Descartando…' : 'Sí, descartar'}
                          </button>
                          <button
                            type="button"
                            className={secondaryButtonClass}
                            disabled={discardMutation.isPending}
                            onClick={() => setDiscardingId(null)}
                          >
                            Cancelar
                          </button>
                        </div>
                      </div>
                    ) : (
                      <>
                        <button
                          type="button"
                          className={secondaryButtonClass}
                          onClick={() => openDetail(item.id)}
                        >
                          Ver detalle
                        </button>
                        {item.status === 'draft' && (
                          <button
                            type="button"
                            className={dangerButtonClass}
                            onClick={() => {
                              discardMutation.reset()
                              setDiscardingId(item.id)
                            }}
                          >
                            Descartar
                          </button>
                        )}
                      </>
                    )}
                  </div>
                </li>
              ))}
            </ul>

            {discardMutation.isError && (
              <div className="mt-4">
                <Alert tone="error">
                  {apiErrorMessage(
                    discardMutation.error,
                    'No se pudo descartar el borrador. Inténtalo de nuevo.',
                  )}
                </Alert>
              </div>
            )}

            <nav
              aria-label="Paginación del historial"
              className="mt-4 flex flex-wrap items-center justify-between gap-3 border-t border-slate-200 pt-4"
            >
              <p className="text-sm text-slate-600">
                Página {historyPage} de {historyTotalPages} · {historyTotal}{' '}
                {historyTotal === 1 ? 'importación' : 'importaciones'}
              </p>
              <div className="flex gap-2">
                <button
                  type="button"
                  className={secondaryButtonClass}
                  disabled={!hasPreviousPage}
                  onClick={() =>
                    setHistoryOffset(Math.max(0, historyOffset - HISTORY_PAGE_SIZE))
                  }
                >
                  Anterior
                </button>
                <button
                  type="button"
                  className={secondaryButtonClass}
                  disabled={!hasNextPage}
                  onClick={() => setHistoryOffset(historyOffset + HISTORY_PAGE_SIZE)}
                >
                  Siguiente
                </button>
              </div>
            </nav>
          </>
        )}
      </section>
    </div>
  )
}
