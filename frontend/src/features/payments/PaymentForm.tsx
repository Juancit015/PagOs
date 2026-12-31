import { zodResolver } from '@hookform/resolvers/zod'
import { Controller, useForm, useWatch } from 'react-hook-form'
import { z } from 'zod'

import { centsToInputValue, parseAmountToCents, todayInTimeZone } from '../../shared/format'
import { Alert } from '../../shared/ui/Alert'
import SelectMenu, { type SelectOption } from '../../shared/ui/SelectMenu'
import { errorClass, inputClass, labelClass, primaryButtonClass, secondaryButtonClass } from '../../shared/ui/styles'
import type { Category, Payment } from '../../shared/types'
import type { PaymentInput } from './api'

interface PaymentFormProps {
  payment?: Payment | null
  categories: Category[]
  timezone: string
  currencyCode: string
  isSubmitting: boolean
  serverError: string | null
  onSubmit: (input: PaymentInput) => void
  onCancel: () => void
}

function buildSchema(maxDate: string) {
  return z.object({
    amount: z.string().superRefine((value, ctx) => {
      if (parseAmountToCents(value) === null) {
        ctx.addIssue({
          code: 'custom',
          message: 'Ingresa un monto válido mayor que 0 (máximo 2 decimales).',
        })
      }
    }),
    paid_on: z
      .string()
      .min(1, 'Elige la fecha.')
      .refine((value) => /^\d{4}-\d{2}-\d{2}$/.test(value), 'Elige una fecha válida.')
      .refine((value) => value <= maxDate, 'La fecha no puede ser posterior a hoy.'),
    description: z.string().max(200, 'La descripción no puede superar 200 caracteres.'),
    category_id: z.string(),
  })
}

type PaymentFormValues = z.infer<ReturnType<typeof buildSchema>>

export default function PaymentForm({
  payment,
  categories,
  timezone,
  currencyCode,
  isSubmitting,
  serverError,
  onSubmit,
  onCancel,
}: PaymentFormProps) {
  const maxDate = todayInTimeZone(timezone)
  const schema = buildSchema(maxDate)
  const {
    register,
    handleSubmit,
    control,
    formState: { errors },
  } = useForm<PaymentFormValues>({
    resolver: zodResolver(schema),
    defaultValues: {
      amount: payment ? centsToInputValue(payment.amount_cents) : '',
      paid_on: payment?.paid_on ?? maxDate,
      description: payment?.description ?? '',
      category_id: payment?.category?.id ?? '',
    },
  })

  const descriptionValue = useWatch({ control, name: 'description' }) ?? ''
  const currentCategory = payment?.category ?? null
  const showInactiveCurrent =
    currentCategory !== null && !categories.some((item) => item.id === currentCategory.id)
  const categoryOptions: SelectOption[] = [
    { value: '', label: 'Sin categoría' },
    ...categories.map((category) => ({ value: category.id, label: category.name })),
    ...(showInactiveCurrent && currentCategory
      ? [
          {
            value: currentCategory.id,
            label: `${currentCategory.name} (desactivada)`,
          },
        ]
      : []),
  ]

  const submit = handleSubmit((values) => {
    const amountCents = parseAmountToCents(values.amount)
    if (amountCents === null) return
    onSubmit({
      amount_cents: amountCents,
      paid_on: values.paid_on,
      description: values.description.trim() || null,
      category_id: values.category_id || null,
    })
  })

  return (
    <form className="space-y-4" onSubmit={submit} noValidate>
      {serverError && <Alert tone="error">{serverError}</Alert>}

      <div className="grid gap-4 sm:grid-cols-2">
        <div>
          <label htmlFor="payment-amount" className={labelClass}>
            Monto
            <span className="ml-2 text-xs font-normal text-slate-500">{currencyCode}</span>
          </label>
          <input
            id="payment-amount"
            type="text"
            inputMode="decimal"
            autoComplete="off"
            placeholder="0.00"
            autoFocus
            className={`${inputClass} mt-1`}
            aria-invalid={errors.amount ? 'true' : 'false'}
            {...register('amount')}
          />
          {errors.amount && <p className={errorClass}>{errors.amount.message}</p>}
        </div>

        <div>
          <label htmlFor="payment-date" className={labelClass}>
            Fecha
          </label>
          <input
            id="payment-date"
            type="date"
            max={maxDate}
            className={`${inputClass} mt-1`}
            aria-invalid={errors.paid_on ? 'true' : 'false'}
            {...register('paid_on')}
          />
          {errors.paid_on && <p className={errorClass}>{errors.paid_on.message}</p>}
        </div>
      </div>

      <div className="grid gap-4 sm:grid-cols-2">
        <div>
          <label htmlFor="payment-description" className={labelClass}>
            Descripción <span className="font-normal text-slate-500">(opcional)</span>
          </label>
          <textarea
            id="payment-description"
            rows={2}
            maxLength={200}
            placeholder="Por ejemplo: Jornal de obra"
            className={`${inputClass} mt-1 resize-y`}
            aria-invalid={errors.description ? 'true' : 'false'}
            {...register('description')}
          />
          <div className="mt-1 flex items-start justify-between gap-3">
            <div>
              {errors.description && (
                <p className={errorClass + ' mt-0'}>{errors.description.message}</p>
              )}
            </div>
            <span className="shrink-0 text-xs text-slate-500">
              {descriptionValue.length}/200
            </span>
          </div>
        </div>

        <div>
          <label htmlFor="payment-category" className={labelClass}>
            Categoría
          </label>
          <Controller
            control={control}
            name="category_id"
            render={({ field }) => (
              <SelectMenu
                id="payment-category"
                className="mt-1"
                value={field.value}
                options={categoryOptions}
                onChange={field.onChange}
                onBlur={field.onBlur}
              />
            )}
          />
        </div>
      </div>

      <div className="flex flex-wrap justify-end gap-2">
        <button
          type="button"
          className={secondaryButtonClass}
          onClick={onCancel}
          disabled={isSubmitting}
        >
          Cancelar
        </button>
        <button type="submit" className={primaryButtonClass} disabled={isSubmitting}>
          {isSubmitting
            ? 'Guardando…'
            : payment
              ? 'Guardar cambios'
              : 'Guardar ingreso'}
        </button>
      </div>
    </form>
  )
}
