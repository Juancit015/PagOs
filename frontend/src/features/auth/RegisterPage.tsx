import { zodResolver } from '@hookform/resolvers/zod'
import { useState } from 'react'
import { useForm } from 'react-hook-form'
import { Link, useNavigate } from 'react-router-dom'
import { z } from 'zod'

import { ApiError } from '../../shared/api/client'
import { Alert } from '../../shared/ui/Alert'
import {
  errorClass,
  inputClass,
  labelClass,
  primaryButtonClass,
} from '../../shared/ui/styles'
import { AuthShell } from './AuthShell'
import { registerUser } from './api'

const registerSchema = z
  .object({
    display_name: z
      .string()
      .trim()
      .min(1, 'Ingresa tu nombre.')
      .max(60, 'El nombre no puede superar 60 caracteres.'),
    email: z
      .string()
      .trim()
      .min(1, 'Ingresa tu email.')
      .regex(/^[^\s@]+@[^\s@]+\.[^\s@]+$/, 'Ingresa un email válido.'),
    password: z
      .string()
      .min(8, 'La contraseña debe tener al menos 8 caracteres.')
      .max(128, 'La contraseña no puede superar 128 caracteres.'),
    confirm_password: z.string().min(1, 'Repite tu contraseña.'),
  })
  .refine((values) => values.password === values.confirm_password, {
    message: 'Las contraseñas no coinciden.',
    path: ['confirm_password'],
  })

type RegisterFormValues = z.infer<typeof registerSchema>

export default function RegisterPage() {
  const navigate = useNavigate()
  const [serverError, setServerError] = useState<string | null>(null)

  const {
    register,
    handleSubmit,
    formState: { errors, isSubmitting },
  } = useForm<RegisterFormValues>({
    resolver: zodResolver(registerSchema),
    defaultValues: {
      display_name: '',
      email: '',
      password: '',
      confirm_password: '',
    },
  })

  const onSubmit = handleSubmit(async (values) => {
    setServerError(null)
    try {
      await registerUser({
        display_name: values.display_name,
        email: values.email,
        password: values.password,
      })
      navigate('/login', { replace: true, state: { registered: true } })
    } catch (error) {
      setServerError(
        error instanceof ApiError
          ? error.message
          : 'No se pudo crear la cuenta. Inténtalo de nuevo.',
      )
    }
  })

  return (
    <AuthShell
      title="Crea tu cuenta"
      subtitle="Empieza a llevar tus ingresos de forma clara y privada."
      footer={
        <>
          ¿Ya tienes cuenta?{' '}
          <Link
            to="/login"
            className="font-semibold text-emerald-700 hover:underline"
          >
            Iniciar sesión
          </Link>
        </>
      }
    >
      <form className="space-y-4" onSubmit={onSubmit} noValidate>
        {serverError && <Alert tone="error">{serverError}</Alert>}

        <div>
          <label htmlFor="register-name" className={labelClass}>
            Nombre visible
          </label>
          <input
            id="register-name"
            type="text"
            autoComplete="name"
            className={`${inputClass} mt-1`}
            aria-invalid={errors.display_name ? 'true' : 'false'}
            {...register('display_name')}
          />
          {errors.display_name && (
            <p className={errorClass}>{errors.display_name.message}</p>
          )}
        </div>

        <div>
          <label htmlFor="register-email" className={labelClass}>
            Email
          </label>
          <input
            id="register-email"
            type="email"
            autoComplete="email"
            className={`${inputClass} mt-1`}
            aria-invalid={errors.email ? 'true' : 'false'}
            {...register('email')}
          />
          {errors.email && <p className={errorClass}>{errors.email.message}</p>}
        </div>

        <div>
          <label htmlFor="register-password" className={labelClass}>
            Contraseña
          </label>
          <input
            id="register-password"
            type="password"
            autoComplete="new-password"
            className={`${inputClass} mt-1`}
            aria-invalid={errors.password ? 'true' : 'false'}
            {...register('password')}
          />
          <p className="mt-1 text-xs text-slate-500">
            Entre 8 y 128 caracteres.
          </p>
          {errors.password && (
            <p className={errorClass}>{errors.password.message}</p>
          )}
        </div>

        <div>
          <label htmlFor="register-confirm" className={labelClass}>
            Repite la contraseña
          </label>
          <input
            id="register-confirm"
            type="password"
            autoComplete="new-password"
            className={`${inputClass} mt-1`}
            aria-invalid={errors.confirm_password ? 'true' : 'false'}
            {...register('confirm_password')}
          />
          {errors.confirm_password && (
            <p className={errorClass}>{errors.confirm_password.message}</p>
          )}
        </div>

        <button type="submit" className={`${primaryButtonClass} w-full`} disabled={isSubmitting}>
          {isSubmitting ? 'Creando cuenta…' : 'Crear cuenta'}
        </button>
      </form>
    </AuthShell>
  )
}
