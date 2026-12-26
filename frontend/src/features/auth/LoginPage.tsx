import { zodResolver } from '@hookform/resolvers/zod'
import { useState } from 'react'
import { useForm } from 'react-hook-form'
import { Link, useLocation, useNavigate } from 'react-router-dom'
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
import { useAuth } from './useAuth'

const loginSchema = z.object({
  email: z
    .string()
    .trim()
    .min(1, 'Ingresa tu email.')
    .regex(/^[^\s@]+@[^\s@]+\.[^\s@]+$/, 'Ingresa un email válido.'),
  password: z.string().min(1, 'Ingresa tu contraseña.'),
})

type LoginFormValues = z.infer<typeof loginSchema>

interface LoginLocationState {
  registered?: boolean
  from?: string
}

export default function LoginPage() {
  const { login } = useAuth()
  const navigate = useNavigate()
  const location = useLocation()
  const state = location.state as LoginLocationState | null
  const [serverError, setServerError] = useState<string | null>(null)

  const {
    register,
    handleSubmit,
    formState: { errors, isSubmitting },
  } = useForm<LoginFormValues>({
    resolver: zodResolver(loginSchema),
    defaultValues: { email: '', password: '' },
  })

  const onSubmit = handleSubmit(async (values) => {
    setServerError(null)
    try {
      await login({ email: values.email, password: values.password })
      const destination =
        state?.from && state.from !== '/login' && state.from !== '/register'
          ? state.from
          : '/'
      navigate(destination, { replace: true })
    } catch (error) {
      setServerError(
        error instanceof ApiError
          ? error.message
          : 'No se pudo iniciar sesión. Inténtalo de nuevo.',
      )
    }
  })

  return (
    <AuthShell
      title="Inicia sesión"
      subtitle="Entra para registrar tus ingresos y ver tus números."
      footer={
        <>
          ¿Aún no tienes cuenta?{' '}
          <Link
            to="/register"
            className="font-semibold text-emerald-700 hover:underline"
          >
            Crear cuenta
          </Link>
        </>
      }
    >
      <form className="space-y-4" onSubmit={onSubmit} noValidate>
        {state?.registered && (
          <Alert tone="success">
            Cuenta creada correctamente. Ya puedes iniciar sesión.
          </Alert>
        )}
        {serverError && <Alert tone="error">{serverError}</Alert>}

        <div>
          <label htmlFor="login-email" className={labelClass}>
            Email
          </label>
          <input
            id="login-email"
            type="email"
            autoComplete="email"
            className={`${inputClass} mt-1`}
            aria-invalid={errors.email ? 'true' : 'false'}
            {...register('email')}
          />
          {errors.email && <p className={errorClass}>{errors.email.message}</p>}
        </div>

        <div>
          <label htmlFor="login-password" className={labelClass}>
            Contraseña
          </label>
          <input
            id="login-password"
            type="password"
            autoComplete="current-password"
            className={`${inputClass} mt-1`}
            aria-invalid={errors.password ? 'true' : 'false'}
            {...register('password')}
          />
          {errors.password && (
            <p className={errorClass}>{errors.password.message}</p>
          )}
        </div>

        <button type="submit" className={`${primaryButtonClass} w-full`} disabled={isSubmitting}>
          {isSubmitting ? 'Ingresando…' : 'Ingresar'}
        </button>
      </form>
    </AuthShell>
  )
}
