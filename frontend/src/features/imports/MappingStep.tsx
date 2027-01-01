import { useMutation } from '@tanstack/react-query'
import { useState, type FormEvent } from 'react'

import { apiErrorMessage } from '../../shared/api/client'
import type { ImportDetail } from '../../shared/types'
import { Alert } from '../../shared/ui/Alert'
import SelectMenu, { type SelectOption } from '../../shared/ui/SelectMenu'
import {
  errorClass,
  labelClass,
  primaryButtonClass,
  secondaryButtonClass,
} from '../../shared/ui/styles'
import { updateImportMapping } from './api'

interface MappingStepProps {
  detail: ImportDetail
  onSaved: (detail: ImportDetail) => void
  onCancel?: () => void
}

interface MappingErrors {
  date?: string
  amount?: string
}

function mappingValue(value: number | null): string {
  return value === null ? '' : String(value)
}

export default function MappingStep({ detail, onSaved, onCancel }: MappingStepProps) {
  const [date, setDate] = useState(() => mappingValue(detail.mapping.date))
  const [amount, setAmount] = useState(() => mappingValue(detail.mapping.amount))
  const [description, setDescription] = useState(() =>
    mappingValue(detail.mapping.description),
  )
  const [category, setCategory] = useState(() => mappingValue(detail.mapping.category))
  const [errors, setErrors] = useState<MappingErrors>({})

  const mutation = useMutation({
    mutationFn: () =>
      updateImportMapping(detail.id, {
        mapping: {
          date: date === '' ? null : Number(date),
          amount: amount === '' ? null : Number(amount),
          description: description === '' ? null : Number(description),
          category: category === '' ? null : Number(category),
        },
      }),
    onSuccess: (updated) => {
      onSaved(updated)
    },
  })

  const columnOptions: SelectOption[] = detail.columns.map((column, index) => ({
    value: String(index),
    label: `${index + 1}. ${column || 'Sin encabezado'}`,
  }))
  const optionalOptions: SelectOption[] = [
    { value: '', label: 'Sin columna' },
    ...columnOptions,
  ]

  const handleSubmit = (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault()
    const nextErrors: MappingErrors = {}
    if (date === '') nextErrors.date = 'Selecciona la columna de fecha.'
    if (amount === '') nextErrors.amount = 'Selecciona la columna de monto.'
    setErrors(nextErrors)
    if (nextErrors.date || nextErrors.amount) return
    mutation.mutate()
  }

  return (
    <section
      aria-label="Mapeo de columnas"
      className="rounded-2xl border border-slate-200 bg-white p-4 shadow-sm sm:p-6"
    >
      <div>
        <h2 className="text-lg font-semibold text-slate-900">Mapeo de columnas</h2>
        <p className="mt-1 text-sm text-slate-600">
          Indica qué columna del archivo corresponde a cada dato. Fecha y monto son
          obligatorios.
        </p>
      </div>

      {detail.pending_mapping && (
        <div className="mt-4">
          <Alert tone="info">
            No se detectaron automáticamente las columnas obligatorias. Selecciona fecha y
            monto para ver la vista previa.
          </Alert>
        </div>
      )}

      <form onSubmit={handleSubmit} noValidate className="mt-4 space-y-4">
        <div className="grid gap-4 sm:grid-cols-2">
          <div>
            <label htmlFor="mapping-date" className={labelClass}>
              Fecha
            </label>
            <SelectMenu
              id="mapping-date"
              className="mt-1"
              value={date}
              options={columnOptions}
              placeholder="Selecciona una columna"
              invalid={Boolean(errors.date)}
              describedBy={errors.date ? 'mapping-date-error' : undefined}
              disabled={mutation.isPending}
              onChange={(next) => {
                setDate(next)
                if (errors.date) setErrors((current) => ({ ...current, date: undefined }))
              }}
            />
            {errors.date && (
              <p id="mapping-date-error" role="alert" className={errorClass}>
                {errors.date}
              </p>
            )}
          </div>

          <div>
            <label htmlFor="mapping-amount" className={labelClass}>
              Monto
            </label>
            <SelectMenu
              id="mapping-amount"
              className="mt-1"
              value={amount}
              options={columnOptions}
              placeholder="Selecciona una columna"
              invalid={Boolean(errors.amount)}
              describedBy={errors.amount ? 'mapping-amount-error' : undefined}
              disabled={mutation.isPending}
              onChange={(next) => {
                setAmount(next)
                if (errors.amount) {
                  setErrors((current) => ({ ...current, amount: undefined }))
                }
              }}
            />
            {errors.amount && (
              <p id="mapping-amount-error" role="alert" className={errorClass}>
                {errors.amount}
              </p>
            )}
          </div>

          <div>
            <label htmlFor="mapping-description" className={labelClass}>
              Descripción
            </label>
            <SelectMenu
              id="mapping-description"
              className="mt-1"
              value={description}
              options={optionalOptions}
              disabled={mutation.isPending}
              onChange={setDescription}
            />
          </div>

          <div>
            <label htmlFor="mapping-category" className={labelClass}>
              Categoría
            </label>
            <SelectMenu
              id="mapping-category"
              className="mt-1"
              value={category}
              options={optionalOptions}
              disabled={mutation.isPending}
              onChange={setCategory}
            />
          </div>
        </div>

        {mutation.isError && (
          <Alert tone="error">
            {apiErrorMessage(
              mutation.error,
              'No se pudo guardar el mapeo. Inténtalo de nuevo.',
            )}
          </Alert>
        )}

        <div className="flex flex-wrap gap-2">
          <button type="submit" className={primaryButtonClass} disabled={mutation.isPending}>
            {mutation.isPending ? 'Guardando…' : 'Guardar mapeo'}
          </button>
          {onCancel && (
            <button
              type="button"
              className={secondaryButtonClass}
              disabled={mutation.isPending}
              onClick={onCancel}
            >
              Cancelar
            </button>
          )}
        </div>
      </form>
    </section>
  )
}
