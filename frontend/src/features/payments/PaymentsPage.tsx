import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { useEffect, useRef, useState, type FormEvent } from 'react'
import { useSearchParams } from 'react-router-dom'

import { WarningIcon } from '../../app/icons'
import { apiErrorMessage } from '../../shared/api/client'
import { formatLocalDate, formatMoney } from '../../shared/format'
import type { Payment, PaymentSort } from '../../shared/types'
import { Alert } from '../../shared/ui/Alert'
import Modal from '../../shared/ui/Modal'
import SelectMenu, { type SelectOption } from '../../shared/ui/SelectMenu'
import {
  dangerSolidButtonClass,
  errorClass,
  inputClass,
  labelClass,
  primaryButtonClass,
  secondaryButtonClass,
} from '../../shared/ui/styles'
import { useAuth } from '../auth/useAuth'
import { fetchCategories } from '../categories/api'
import CategoriesPanel from '../categories/CategoriesPanel'
import {
  createPayment,
  deletePayment,
  fetchPayments,
  updatePayment,
  type PaymentInput,
  type PaymentUpdateInput,
} from './api'
import PaymentForm from './PaymentForm'

const PAGE_SIZE = 20
const DEFAULT_SORT: PaymentSort = 'date_desc'
const SORT_OPTIONS: PaymentSort[] = ['date_desc', 'date_asc', 'amount_desc', 'amount_asc']
const SORT_LABELS: Record<PaymentSort, string> = {
  date_desc: 'Más recientes primero',
  date_asc: 'Más antiguos primero',
  amount_desc: 'Mayor monto primero',
  amount_asc: 'Menor monto primero',
}

interface FilterDraft {
  from: string
  to: string
  categoryId: string
  q: string
  sort: PaymentSort
}

interface AppliedFilters {
  from?: string
  to?: string
  categoryId?: string
  q?: string
  sort: PaymentSort
}

const EMPTY_DRAFT: FilterDraft = {
  from: '',
  to: '',
  categoryId: '',
  q: '',
  sort: DEFAULT_SORT,
}

export default function PaymentsPage() {
  const { user } = useAuth()
  const queryClient = useQueryClient()
  const [searchParams, setSearchParams] = useSearchParams()

  const [offset, setOffset] = useState(0)
  const [formOpen, setFormOpen] = useState(() => searchParams.get('nuevo') === '1')
  const [editing, setEditing] = useState<Payment | null>(null)
  const [deletingId, setDeletingId] = useState<string | null>(null)
  const cancelDeleteRef = useRef<HTMLButtonElement>(null)
  const [categoriesOpen, setCategoriesOpen] = useState(false)
  const [notice, setNotice] = useState<string | null>(null)
  const [draft, setDraft] = useState<FilterDraft>(EMPTY_DRAFT)
  const [applied, setApplied] = useState<AppliedFilters>({ sort: DEFAULT_SORT })
  const [filterError, setFilterError] = useState<string | null>(null)

  const profile = user?.profile
  const currencyCode = profile?.currency_code ?? 'USD'
  const timezone = profile?.timezone ?? 'America/Lima'

  const paymentsQuery = useQuery({
    queryKey: [
      'payments',
      {
        limit: PAGE_SIZE,
        offset,
        currency: currencyCode,
        from: applied.from,
        to: applied.to,
        categoryId: applied.categoryId,
        q: applied.q,
        sort: applied.sort,
      },
    ],
    queryFn: () =>
      fetchPayments({
        limit: PAGE_SIZE,
        offset,
        from: applied.from,
        to: applied.to,
        categoryId: applied.categoryId,
        q: applied.q,
        sort: applied.sort,
      }),
    enabled: Boolean(user),
  })

  const activeCategoriesQuery = useQuery({
    queryKey: ['categories', { includeInactive: false }],
    queryFn: () => fetchCategories(),
    enabled: Boolean(user),
  })

  const filterCategoriesQuery = useQuery({
    queryKey: ['categories', { includeInactive: true }],
    queryFn: () => fetchCategories({ includeInactive: true }),
    enabled: Boolean(user),
  })

  useEffect(() => {
    if (searchParams.get('nuevo') !== '1') return
    const next = new URLSearchParams(searchParams)
    next.delete('nuevo')
    setSearchParams(next, { replace: true })
  }, [searchParams, setSearchParams])

  const invalidatePaymentViews = () => {
    void queryClient.invalidateQueries({ queryKey: ['payments'] })
    void queryClient.invalidateQueries({ queryKey: ['dashboard'] })
    void queryClient.invalidateQueries({ queryKey: ['categories'] })
    void queryClient.invalidateQueries({ queryKey: ['stats'] })
  }

  const createMutation = useMutation({
    mutationFn: createPayment,
    onSuccess: () => {
      invalidatePaymentViews()
      setFormOpen(false)
      setEditing(null)
      setOffset(0)
      setNotice('Ingreso registrado.')
    },
  })

  const updateMutation = useMutation({
    mutationFn: ({ id, input }: { id: string; input: PaymentUpdateInput }) =>
      updatePayment(id, input),
    onSuccess: () => {
      invalidatePaymentViews()
      setFormOpen(false)
      setEditing(null)
      setNotice('Ingreso actualizado.')
    },
  })

  const deleteMutation = useMutation({
    mutationFn: deletePayment,
    onSuccess: () => {
      invalidatePaymentViews()
      setDeletingId(null)
      setNotice('Ingreso eliminado.')
    },
  })

  if (!user) return null

  const data = paymentsQuery.data
  const items = data?.items ?? []
  const deletingPayment = deletingId
    ? (items.find((payment) => payment.id === deletingId) ?? null)
    : null
  const total = data?.total ?? 0
  const page = Math.floor(offset / PAGE_SIZE) + 1
  const totalPages = Math.max(1, Math.ceil(total / PAGE_SIZE))
  const hasPrevious = offset > 0
  const hasNext = offset + PAGE_SIZE < total
  const filterCategories = filterCategoriesQuery.data?.items ?? []
  const hasActiveFilters = Boolean(
    applied.from || applied.to || applied.categoryId || applied.q || applied.sort !== DEFAULT_SORT,
  )
  const selectedCategoryName =
    filterCategories.find((category) => category.id === applied.categoryId)?.name ??
    'Categoría seleccionada'
  const filterCategoryOptions: SelectOption[] = [
    { value: '', label: 'Todas las categorías' },
    ...filterCategories.map((category) => ({
      value: category.id,
      label: category.is_active
        ? category.name
        : `${category.name} (desactivada)`,
    })),
  ]
  const sortOptions: SelectOption[] = SORT_OPTIONS.map((sort) => ({
    value: sort,
    label: SORT_LABELS[sort],
  }))

  const applyFilters = (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault()
    if (draft.from && draft.to && draft.from > draft.to) {
      setFilterError('La fecha «Desde» no puede ser posterior a «Hasta».')
      return
    }
    setFilterError(null)
    const trimmedQuery = draft.q.trim()
    setApplied({
      from: draft.from || undefined,
      to: draft.to || undefined,
      categoryId: draft.categoryId || undefined,
      q: trimmedQuery || undefined,
      sort: draft.sort,
    })
    setOffset(0)
  }

  const clearFilters = () => {
    setDraft(EMPTY_DRAFT)
    setApplied({ sort: DEFAULT_SORT })
    setFilterError(null)
    setOffset(0)
  }

  const openCreate = () => {
    createMutation.reset()
    updateMutation.reset()
    deleteMutation.reset()
    setEditing(null)
    setDeletingId(null)
    setNotice(null)
    setFormOpen(true)
  }

  const openEdit = (payment: Payment) => {
    createMutation.reset()
    updateMutation.reset()
    deleteMutation.reset()
    setDeletingId(null)
    setNotice(null)
    setEditing(payment)
    setFormOpen(true)
  }

  const closeForm = () => {
    createMutation.reset()
    updateMutation.reset()
    setFormOpen(false)
    setEditing(null)
  }

  const submitForm = (input: PaymentInput) => {
    if (editing) {
      updateMutation.mutate({
        id: editing.id,
        input: {
          amount_cents: input.amount_cents,
          paid_on: input.paid_on,
          description: input.description,
          category_id: input.category_id,
        },
      })
    } else {
      createMutation.mutate(input)
    }
  }

  const startDeleteConfirmation = (payment: Payment) => {
    deleteMutation.reset()
    setDeletingId(payment.id)
  }

  const closeDeleteModal = () => {
    if (!deleteMutation.isPending) setDeletingId(null)
  }

  const confirmDelete = (payment: Payment) => {
    const wasLastOnPage = items.length === 1 && offset > 0
    deleteMutation.mutate(payment.id, {
      onSuccess: () => {
        if (wasLastOnPage) setOffset(Math.max(0, offset - PAGE_SIZE))
      },
    })
  }

  const formError = editing ? updateMutation.error : createMutation.error
  const isSubmitting = createMutation.isPending || updateMutation.isPending

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-start justify-between gap-4">
        <div>
          <p className="text-sm font-semibold uppercase tracking-wide text-emerald-700">
            Movimientos
          </p>
          <h1 className="mt-1 text-3xl font-bold tracking-tight text-slate-900">Ingresos</h1>
          <p className="mt-1 text-sm text-slate-600">
            Registra tus cobros del día a día y mantén tus categorías al orden.
          </p>
        </div>
        <div className="flex flex-wrap gap-2">
          <button type="button" className={primaryButtonClass} onClick={openCreate}>
            Registrar ingreso
          </button>
          <button
            type="button"
            className={secondaryButtonClass}
            aria-expanded={categoriesOpen}
            aria-controls="categories-panel"
            onClick={() => setCategoriesOpen((current) => !current)}
          >
            Categorías
          </button>
        </div>
      </div>

      {notice && <Alert tone="success">{notice}</Alert>}

      <section
        aria-label="Filtros de ingresos"
        className="rounded-2xl border border-slate-200 bg-white p-4 shadow-sm sm:p-6"
      >
        <form onSubmit={applyFilters} noValidate className="space-y-4">
          <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
            <div>
              <label htmlFor="filter-from" className={labelClass}>
                Desde
              </label>
              <input
                id="filter-from"
                type="date"
                className={`${inputClass} mt-1`}
                value={draft.from}
                onChange={(event) => {
                  setDraft((current) => ({ ...current, from: event.target.value }))
                  if (filterError) setFilterError(null)
                }}
              />
            </div>
            <div>
              <label htmlFor="filter-to" className={labelClass}>
                Hasta
              </label>
              <input
                id="filter-to"
                type="date"
                className={`${inputClass} mt-1`}
                value={draft.to}
                onChange={(event) => {
                  setDraft((current) => ({ ...current, to: event.target.value }))
                  if (filterError) setFilterError(null)
                }}
              />
            </div>
            <div>
              <label htmlFor="filter-category" className={labelClass}>
                Categoría
              </label>
              <SelectMenu
                id="filter-category"
                className="mt-1"
                value={draft.categoryId}
                options={filterCategoryOptions}
                onChange={(next) =>
                  setDraft((current) => ({ ...current, categoryId: next }))
                }
              />
            </div>
            <div>
              <label htmlFor="filter-q" className={labelClass}>
                Buscar en descripción
              </label>
              <input
                id="filter-q"
                type="search"
                maxLength={200}
                placeholder="Texto en la descripción"
                className={`${inputClass} mt-1`}
                value={draft.q}
                onChange={(event) =>
                  setDraft((current) => ({ ...current, q: event.target.value }))
                }
              />
            </div>
            <div>
              <label htmlFor="filter-sort" className={labelClass}>
                Orden
              </label>
              <SelectMenu
                id="filter-sort"
                className="mt-1"
                value={draft.sort}
                options={sortOptions}
                onChange={(next) =>
                  setDraft((current) => ({ ...current, sort: next as PaymentSort }))
                }
              />
            </div>
          </div>

          {filterError && (
            <p role="alert" className={errorClass}>
              {filterError}
            </p>
          )}

          <div className="flex flex-wrap gap-2">
            <button type="submit" className={primaryButtonClass}>
              Aplicar filtros
            </button>
            <button type="button" className={secondaryButtonClass} onClick={clearFilters}>
              Limpiar filtros
            </button>
          </div>
        </form>

        {hasActiveFilters && (
          <div
            role="region"
            aria-label="Filtros activos"
            className="mt-4 flex flex-wrap items-center gap-2 border-t border-slate-200 pt-4 text-sm"
          >
            <span className="font-semibold text-slate-700">Filtros activos:</span>
            <ul className="flex flex-wrap gap-2">
              {applied.from && (
                <li className="rounded-full bg-emerald-50 px-2.5 py-1 text-xs font-medium text-emerald-800">
                  Desde {formatLocalDate(applied.from)}
                </li>
              )}
              {applied.to && (
                <li className="rounded-full bg-emerald-50 px-2.5 py-1 text-xs font-medium text-emerald-800">
                  Hasta {formatLocalDate(applied.to)}
                </li>
              )}
              {applied.categoryId && (
                <li className="rounded-full bg-emerald-50 px-2.5 py-1 text-xs font-medium text-emerald-800">
                  Categoría: {selectedCategoryName}
                </li>
              )}
              {applied.q && (
                <li className="rounded-full bg-emerald-50 px-2.5 py-1 text-xs font-medium text-emerald-800">
                  Texto: «{applied.q}»
                </li>
              )}
              {applied.sort !== DEFAULT_SORT && (
                <li className="rounded-full bg-emerald-50 px-2.5 py-1 text-xs font-medium text-emerald-800">
                  Orden: {SORT_LABELS[applied.sort]}
                </li>
              )}
            </ul>
          </div>
        )}
      </section>

      {formOpen && (
        <section
          aria-label={editing ? 'Editar ingreso' : 'Nuevo ingreso'}
          className="rounded-2xl border border-slate-200 bg-white p-6 shadow-sm"
        >
          <div className="mb-4">
            <h2 className="text-lg font-semibold text-slate-900">
              {editing ? 'Editar ingreso' : 'Registrar ingreso'}
            </h2>
            <p className="mt-1 text-sm text-slate-600">
              {editing
                ? 'Corrige los datos del ingreso seleccionado.'
                : 'Completa el monto, la fecha y, si quieres, una descripción o categoría.'}
            </p>
          </div>
          {activeCategoriesQuery.isError && (
            <div className="mb-4">
              <Alert tone="error">
                {apiErrorMessage(
                  activeCategoriesQuery.error,
                  'No se pudieron cargar las categorías.',
                )}
              </Alert>
            </div>
          )}
          <PaymentForm
            key={editing?.id ?? 'new'}
            payment={editing}
            categories={activeCategoriesQuery.data?.items ?? []}
            timezone={timezone}
            currencyCode={currencyCode}
            isSubmitting={isSubmitting}
            serverError={apiErrorMessage(
              formError,
              'No se pudo guardar el ingreso. Inténtalo de nuevo.',
            )}
            onSubmit={submitForm}
            onCancel={closeForm}
          />
        </section>
      )}

      {categoriesOpen && <CategoriesPanel />}

      {data && data.other_currency_count > 0 && (
        <Alert tone="info">
          Tienes {data.other_currency_count}{' '}
          {data.other_currency_count === 1 ? 'ingreso' : 'ingresos'} en otra moneda que no se{' '}
          {data.other_currency_count === 1 ? 'muestra' : 'muestran'} en esta lista. Cambia la
          moneda de tu perfil para verlos.
        </Alert>
      )}

      <section
        aria-label="Listado de ingresos"
        className="rounded-2xl border border-slate-200 bg-white p-4 shadow-sm sm:p-6"
      >
        {paymentsQuery.isLoading && (
          <p role="status" className="py-8 text-center text-sm text-slate-600">
            Cargando tus ingresos…
          </p>
        )}

        {paymentsQuery.isError && (
          <div className="space-y-3">
            <Alert tone="error">
              {apiErrorMessage(
                paymentsQuery.error,
                'No se pudieron cargar tus ingresos. Inténtalo de nuevo.',
              )}
            </Alert>
            <button
              type="button"
              className={secondaryButtonClass}
              onClick={() => void paymentsQuery.refetch()}
            >
              Reintentar
            </button>
          </div>
        )}

        {data && items.length === 0 && (
          <div className="rounded-xl border border-dashed border-slate-300 p-6">
            {hasActiveFilters ? (
              <>
                <p className="font-medium text-slate-900">No hay ingresos con estos filtros.</p>
                <p className="text-sm text-slate-600">
                  Prueba con otro rango de fechas o quita algún filtro.
                </p>
                <button
                  type="button"
                  className={`${secondaryButtonClass} mt-3`}
                  onClick={clearFilters}
                >
                  Limpiar filtros
                </button>
              </>
            ) : (
              <>
                <p className="font-medium text-slate-900">
                  {offset > 0
                    ? 'No hay más ingresos en esta página.'
                    : 'Aún no tienes ingresos.'}
                </p>
                <p className="text-sm text-slate-600">
                  {offset > 0
                    ? 'Vuelve a la página anterior para ver tus ingresos registrados.'
                    : 'Registra tu primer cobro para empezar a ver tu mes en el dashboard.'}
                </p>
              </>
            )}
          </div>
        )}

        {data && items.length > 0 && (
          <>
            <div className="hidden border-b border-slate-200 pb-2 text-xs font-semibold uppercase tracking-wide text-slate-500 md:grid md:grid-cols-[7.5rem_1fr_9rem_11rem] md:items-center md:gap-3">
              <span>Fecha</span>
              <span>Descripción y categoría</span>
              <span className="text-right">Monto</span>
              <span className="text-right">Acciones</span>
            </div>

            <ul className="divide-y divide-slate-100">
              {items.map((payment) => (
                <li
                  key={payment.id}
                  className="grid grid-cols-1 gap-2 py-4 md:grid-cols-[7.5rem_1fr_9rem_11rem] md:items-center md:gap-3"
                >
                  <p className="text-sm text-slate-700">
                    <span className="mr-1 text-xs font-semibold uppercase text-slate-500 md:hidden">
                      Fecha:
                    </span>
                    {formatLocalDate(payment.paid_on)}
                  </p>

                  <div className="min-w-0">
                    <p className="truncate font-medium text-slate-900">
                      {payment.description ?? 'Sin descripción'}
                    </p>
                    <p className="text-xs text-slate-500">
                      {payment.category ? payment.category.name : 'Sin categoría'}
                    </p>
                  </div>

                  <p className="font-semibold text-slate-900 md:text-right">
                    {formatMoney(payment.amount_cents, payment.currency_code)}
                  </p>

                  <div className="flex flex-nowrap items-center gap-2 md:justify-end">
                    <button
                      type="button"
                      className={`${secondaryButtonClass} whitespace-nowrap`}
                      onClick={() => openEdit(payment)}
                    >
                      Editar
                    </button>
                    <button
                      type="button"
                      className="inline-flex items-center justify-center whitespace-nowrap rounded-lg border border-red-200 bg-white px-3 py-2 text-sm font-semibold text-red-700 shadow-sm transition hover:bg-red-50 focus:outline-none focus-visible:ring-2 focus-visible:ring-red-600 focus-visible:ring-offset-2 disabled:cursor-not-allowed disabled:opacity-60"
                      onClick={() => startDeleteConfirmation(payment)}
                    >
                      Eliminar
                    </button>
                  </div>
                </li>
              ))}
            </ul>

            {deleteMutation.isError && !deletingPayment && (
              <div className="mt-4">
                <Alert tone="error">
                  {apiErrorMessage(
                    deleteMutation.error,
                    'No se pudo eliminar el ingreso. Inténtalo de nuevo.',
                  )}
                </Alert>
              </div>
            )}

            <nav
              aria-label="Paginación de ingresos"
              className="mt-4 flex flex-wrap items-center justify-between gap-3 border-t border-slate-200 pt-4"
            >
              <p className="text-sm text-slate-600">
                Página {page} de {totalPages} · {total} {total === 1 ? 'ingreso' : 'ingresos'}
              </p>
              <div className="flex gap-2">
                <button
                  type="button"
                  className={secondaryButtonClass}
                  disabled={!hasPrevious}
                  onClick={() => setOffset(Math.max(0, offset - PAGE_SIZE))}
                >
                  Anterior
                </button>
                <button
                  type="button"
                  className={secondaryButtonClass}
                  disabled={!hasNext}
                  onClick={() => setOffset(offset + PAGE_SIZE)}
                >
                  Siguiente
                </button>
              </div>
            </nav>
          </>
        )}
      </section>

      {deletingPayment && (
        <Modal
          title="¿Eliminar este ingreso?"
          icon={
            <div className="flex h-12 w-12 items-center justify-center rounded-full bg-red-100 text-red-700">
              <WarningIcon className="h-6 w-6" />
            </div>
          }
          centered
          onClose={closeDeleteModal}
          closeDisabled={deleteMutation.isPending}
          initialFocusRef={cancelDeleteRef}
          footer={
            <div className="mt-6 flex flex-col gap-3 sm:flex-row sm:justify-center">
              <button
                ref={cancelDeleteRef}
                type="button"
                className={`${secondaryButtonClass} w-full sm:w-32`}
                disabled={deleteMutation.isPending}
                onClick={closeDeleteModal}
              >
                Cancelar
              </button>
              <button
                type="button"
                className={`${dangerSolidButtonClass} w-full sm:w-32`}
                disabled={deleteMutation.isPending}
                onClick={() => confirmDelete(deletingPayment)}
              >
                {deleteMutation.isPending ? 'Eliminando…' : 'Sí, eliminar'}
              </button>
            </div>
          }
        >
          <p className="text-sm text-slate-600">
            Vas a eliminar el ingreso del{' '}
            <span className="font-medium text-slate-900">
              {formatLocalDate(deletingPayment.paid_on)}
            </span>
            , de la categoría{' '}
            <span className="font-medium text-slate-900">
              {deletingPayment.category ? deletingPayment.category.name : 'Sin categoría'}
            </span>
            , por{' '}
            <span className="font-medium text-slate-900">
              {formatMoney(deletingPayment.amount_cents, deletingPayment.currency_code)}
            </span>
            .
          </p>
          <p className="mt-2 text-sm font-medium text-red-700">
            Esta acción no se puede deshacer.
          </p>
          {deleteMutation.isError && (
            <div className="mt-4">
              <Alert tone="error">
                {apiErrorMessage(
                  deleteMutation.error,
                  'No se pudo eliminar el ingreso. Inténtalo de nuevo.',
                )}
              </Alert>
            </div>
          )}
        </Modal>
      )}
    </div>
  )
}
