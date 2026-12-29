import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { useState, type FormEvent } from 'react'

import { apiErrorMessage } from '../../shared/api/client'
import type { Category } from '../../shared/types'
import { Alert } from '../../shared/ui/Alert'
import { errorClass, inputClass, labelClass, primaryButtonClass, secondaryButtonClass } from '../../shared/ui/styles'
import {
  createCategory,
  deleteCategory,
  fetchCategories,
  updateCategory,
} from './api'

function statusBadge(category: Category) {
  if (category.is_system) {
    return (
      <span className="rounded-full bg-slate-100 px-2 py-0.5 text-xs font-semibold text-slate-700">
        Del sistema
      </span>
    )
  }
  return category.is_active ? (
    <span className="rounded-full bg-emerald-100 px-2 py-0.5 text-xs font-semibold text-emerald-800">
      Activa
    </span>
  ) : (
    <span className="rounded-full bg-amber-100 px-2 py-0.5 text-xs font-semibold text-amber-800">
      Desactivada
    </span>
  )
}

function paymentCountLabel(count: number): string {
  return `${count} ${count === 1 ? 'ingreso' : 'ingresos'}`
}

function validateCategoryName(value: string): string | null {
  const trimmed = value.trim()
  if (!trimmed) return 'Ingresa un nombre para la categoría.'
  if (trimmed.length > 40) return 'El nombre no puede superar 40 caracteres.'
  return null
}

export default function CategoriesPanel() {
  const queryClient = useQueryClient()

  const [newName, setNewName] = useState('')
  const [newNameError, setNewNameError] = useState<string | null>(null)
  const [renamingId, setRenamingId] = useState<string | null>(null)
  const [renameValue, setRenameValue] = useState('')
  const [renameError, setRenameError] = useState<string | null>(null)
  const [confirmingId, setConfirmingId] = useState<string | null>(null)
  const [notice, setNotice] = useState<string | null>(null)

  const categoriesQuery = useQuery({
    queryKey: ['categories', { includeInactive: true }],
    queryFn: () => fetchCategories({ includeInactive: true }),
  })

  const invalidateCategoryViews = () => {
    void queryClient.invalidateQueries({ queryKey: ['categories'] })
    void queryClient.invalidateQueries({ queryKey: ['payments'] })
    void queryClient.invalidateQueries({ queryKey: ['dashboard'] })
    void queryClient.invalidateQueries({ queryKey: ['stats'] })
  }

  const createMutation = useMutation({
    mutationFn: createCategory,
    onSuccess: (created) => {
      invalidateCategoryViews()
      setNewName('')
      setNewNameError(null)
      setNotice(`Categoría «${created.name}» creada.`)
    },
  })

  const renameMutation = useMutation({
    mutationFn: ({ id, name }: { id: string; name: string }) =>
      updateCategory(id, { name }),
    onSuccess: (updated) => {
      invalidateCategoryViews()
      setRenamingId(null)
      setRenameValue('')
      setRenameError(null)
      setNotice(`Categoría renombrada a «${updated.name}».`)
    },
  })

  const deleteMutation = useMutation({
    mutationFn: deleteCategory,
    onSuccess: () => {
      invalidateCategoryViews()
      setConfirmingId(null)
    },
  })

  const onStartCreate = (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault()
    createMutation.reset()
    const validation = validateCategoryName(newName)
    if (validation) {
      setNewNameError(validation)
      return
    }
    setNotice(null)
    setNewNameError(null)
    createMutation.mutate({ name: newName.trim() })
  }

  const startRename = (category: Category) => {
    renameMutation.reset()
    deleteMutation.reset()
    setConfirmingId(null)
    setNotice(null)
    setRenameError(null)
    setRenamingId(category.id)
    setRenameValue(category.name)
  }

  const onSaveRename = (event: FormEvent<HTMLFormElement>, category: Category) => {
    event.preventDefault()
    renameMutation.reset()
    const validation = validateCategoryName(renameValue)
    if (validation) {
      setRenameError(validation)
      return
    }
    setNotice(null)
    setRenameError(null)
    renameMutation.mutate({ id: category.id, name: renameValue.trim() })
  }

  const startDelete = (category: Category) => {
    deleteMutation.reset()
    renameMutation.reset()
    setRenamingId(null)
    setNotice(null)
    setConfirmingId(category.id)
  }

  const confirmDelete = (category: Category) => {
    deleteMutation.mutate(category.id, {
      onSuccess: () => {
        setNotice(
          category.payment_count > 0
            ? `Categoría «${category.name}» desactivada; sus ingresos la conservan.`
            : `Categoría «${category.name}» eliminada.`,
        )
      },
    })
  }

  const items = categoriesQuery.data?.items ?? []
  const actionError = createMutation.error ?? renameMutation.error ?? deleteMutation.error

  return (
    <section
      id="categories-panel"
      aria-label="Categorías"
      className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm sm:p-6"
    >
      <div>
        <h2 className="text-lg font-semibold text-slate-900">Categorías</h2>
        <p className="mt-1 text-sm text-slate-600">
          Las categorías del sistema están disponibles siempre. Puedes crear las tuyas para
          clasificar tus ingresos.
        </p>
      </div>

      {notice && (
        <div className="mt-4">
          <Alert tone="success">{notice}</Alert>
        </div>
      )}

      {actionError && (
        <div className="mt-4">
          <Alert tone="error">
            {apiErrorMessage(actionError, 'No se pudo completar la acción. Inténtalo de nuevo.')}
          </Alert>
        </div>
      )}

      <form className="mt-4 flex flex-col gap-3 sm:flex-row sm:items-end" onSubmit={onStartCreate} noValidate>
        <div className="flex-1">
          <label htmlFor="new-category-name" className={labelClass}>
            Nueva categoría
          </label>
          <input
            id="new-category-name"
            type="text"
            maxLength={40}
            placeholder="Por ejemplo: Alquiler de equipo"
            className={`${inputClass} mt-1`}
            value={newName}
            aria-invalid={newNameError ? 'true' : 'false'}
            onChange={(event) => {
              setNewName(event.target.value)
              if (newNameError) setNewNameError(null)
            }}
          />
          {newNameError && <p className={errorClass}>{newNameError}</p>}
        </div>
        <button
          type="submit"
          className={`${primaryButtonClass} shrink-0`}
          disabled={createMutation.isPending}
        >
          {createMutation.isPending ? 'Creando…' : 'Crear categoría'}
        </button>
      </form>

      {categoriesQuery.isLoading && (
        <p role="status" className="mt-4 text-sm text-slate-600">
          Cargando categorías…
        </p>
      )}

      {categoriesQuery.isError && (
        <div className="mt-4 space-y-3">
          <Alert tone="error">
            {apiErrorMessage(
              categoriesQuery.error,
              'No se pudieron cargar las categorías. Inténtalo de nuevo.',
            )}
          </Alert>
          <button
            type="button"
            className={secondaryButtonClass}
            onClick={() => void categoriesQuery.refetch()}
          >
            Reintentar
          </button>
        </div>
      )}

      {categoriesQuery.data && (
        <ul className="mt-4 divide-y divide-slate-100 border-t border-slate-200">
          {items.map((category) => {
            const isRenaming = renamingId === category.id
            const isConfirming = confirmingId === category.id
            const countLabel = paymentCountLabel(category.payment_count)

            return (
              <li key={category.id} className="py-3">
                {isRenaming ? (
                  <form
                    className="flex flex-col gap-2 sm:flex-row sm:items-start"
                    onSubmit={(event) => onSaveRename(event, category)}
                    noValidate
                  >
                    <div className="flex-1">
                      <label htmlFor={`rename-category-${category.id}`} className="sr-only">
                        Nuevo nombre para {category.name}
                      </label>
                      <input
                        id={`rename-category-${category.id}`}
                        type="text"
                        maxLength={40}
                        className={inputClass}
                        value={renameValue}
                        aria-invalid={renameError ? 'true' : 'false'}
                        onChange={(event) => {
                          setRenameValue(event.target.value)
                          if (renameError) setRenameError(null)
                        }}
                      />
                      {renameError && <p className={errorClass}>{renameError}</p>}
                    </div>
                    <div className="flex flex-wrap gap-2">
                      <button
                        type="submit"
                        className={primaryButtonClass}
                        disabled={renameMutation.isPending}
                      >
                        {renameMutation.isPending ? 'Guardando…' : 'Guardar'}
                      </button>
                      <button
                        type="button"
                        className={secondaryButtonClass}
                        disabled={renameMutation.isPending}
                        onClick={() => {
                          setRenamingId(null)
                          setRenameError(null)
                          renameMutation.reset()
                        }}
                      >
                        Cancelar
                      </button>
                    </div>
                  </form>
                ) : (
                  <div className="flex flex-col gap-2 sm:flex-row sm:items-center sm:justify-between">
                    <div className="flex flex-wrap items-center gap-2">
                      <p className="font-medium text-slate-900">{category.name}</p>
                      {statusBadge(category)}
                      {!category.is_system && (
                        <span className="text-xs text-slate-500">{countLabel}</span>
                      )}
                      {category.is_system && (
                        <span className="text-xs text-slate-500">Sin acciones</span>
                      )}
                    </div>

                    {!category.is_system && (
                      <div className="flex flex-wrap items-center gap-2">
                        {!isConfirming && (
                          <>
                            <button
                              type="button"
                              className={secondaryButtonClass}
                              onClick={() => startRename(category)}
                            >
                              Renombrar
                            </button>
                            {category.is_active && (
                              <button
                                type="button"
                                className="inline-flex items-center justify-center rounded-lg border border-red-200 bg-white px-3 py-2 text-sm font-semibold text-red-700 shadow-sm transition hover:bg-red-50 focus:outline-none focus-visible:ring-2 focus-visible:ring-red-600 focus-visible:ring-offset-2 disabled:cursor-not-allowed disabled:opacity-60"
                                onClick={() => startDelete(category)}
                              >
                                {category.payment_count > 0 ? 'Desactivar' : 'Eliminar'}
                              </button>
                            )}
                          </>
                        )}
                      </div>
                    )}
                  </div>
                )}

                {!isRenaming && isConfirming && (
                  <div className="mt-3 rounded-lg border border-red-200 bg-red-50 p-3 text-sm text-red-800">
                    <p className="font-medium">
                      {category.payment_count > 0
                        ? `¿Desactivar la categoría «${category.name}»? Tiene ${countLabel} asociados, así que se desactivará y dejará de aparecer al registrar ingresos; los ingresos existentes la conservarán.`
                        : `¿Eliminar la categoría «${category.name}»? No tiene ingresos asociados y se eliminará definitivamente.`}
                    </p>
                    <div className="mt-2 flex flex-wrap gap-2">
                      <button
                        type="button"
                        className="inline-flex items-center justify-center rounded-lg bg-red-700 px-3 py-1.5 text-xs font-semibold text-white transition hover:bg-red-800 disabled:cursor-not-allowed disabled:opacity-60"
                        disabled={deleteMutation.isPending}
                        onClick={() => confirmDelete(category)}
                      >
                        {deleteMutation.isPending
                          ? 'Procesando…'
                          : category.payment_count > 0
                            ? 'Sí, desactivar'
                            : 'Sí, eliminar'}
                      </button>
                      <button
                        type="button"
                        className={secondaryButtonClass}
                        disabled={deleteMutation.isPending}
                        onClick={() => {
                          setConfirmingId(null)
                          deleteMutation.reset()
                        }}
                      >
                        Cancelar
                      </button>
                    </div>
                  </div>
                )}
              </li>
            )
          })}
        </ul>
      )}
    </section>
  )
}
