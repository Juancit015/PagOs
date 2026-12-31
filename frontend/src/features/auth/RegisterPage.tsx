import { zodResolver } from '@hookform/resolvers/zod'
import { useState } from 'react'
import { useForm, useWatch } from 'react-hook-form'
import { Link, useNavigate } from 'react-router-dom'
import { z } from 'zod'

import { ApiError } from '../../shared/api/client'
import { Alert } from '../../shared/ui/Alert'
import { PasswordInput } from '../../shared/ui/PasswordInput'
import PasswordRequirements from '../../shared/ui/PasswordRequirements'
import {
  errorClass,
  inputClass,
  labelClass,
  primaryButtonClass,
} from '../../shared/ui/styles'
import { AuthShell } from './AuthShell'
import { registerUser } from './api'
import { evaluatePasswordRequirements, newPasswordSchema } from './passwordPolicy'

const registerSchema = z
  .object({
    display_name: z
      .string()
      .trim()
      .min(1, 'Ingresa tu nombre.')
      .max(60, 'El nombre no puede superar 60 caracteres.'),
    username: z
      .string()
      .trim()
      .min(1, 'Ingresa un usuario.')
      .regex(
        /^[a-zA-Z0-9][a-zA-Z0-9._-]{2,29}$/,
        'El usuario debe tener entre 3 y 30 caracteres y usar solo letras, números, punto, guion o guion bajo.',
      ),
    password: newPasswordSchema(),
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
    control,
    register,
    handleSubmit,
    formState: { errors, isSubmitting },
  } = useForm<RegisterFormValues>({
    resolver: zodResolver(registerSchema),
    defaultValues: {
      display_name: '',
      username: '',
      password: '',
      confirm_password: '',
    },
  })

  const passwordValue = useWatch({ control, name: 'password' })
  const confirmPasswordValue = useWatch({ control, name: 'confirm_password' })
  const passwordRequirements = evaluatePasswordRequirements(
    passwordValue ?? '',
    confirmPasswordValue ?? '',
  )

  const onSubmit = handleSubmit(async (values) => {
    setServerError(null)
    const username = values.username.toLowerCase()
    try {
      await registerUser({
        display_name: values.display_name,
        username,
        password: values.password,
      })
      navigate('/login', { replace: true, state: { registered: true, username } })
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
            Nombre
          </label>
          <input
            id="register-name"
            type="text"
            autoComplete="name"
            placeholder="Tu nombre"
            maxLength={60}
            autoFocus
            className={`${inputClass} mt-1`}
            aria-invalid={errors.display_name ? 'true' : 'false'}
            {...register('display_name')}
          />
          {errors.display_name && (
            <p className={errorClass}>{errors.display_name.message}</p>
          )}
        </div>

        <div>
          <label htmlFor="register-username" className={labelClass}>
            Usuario
          </label>
          <input
            id="register-username"
            type="text"
            autoComplete="username"
            autoCapitalize="none"
            autoCorrect="off"
            spellCheck={false}
            placeholder="Elige un usuario"
            maxLength={30}
            className={`${inputClass} mt-1`}
            aria-describedby="register-username-help"
            aria-invalid={errors.username ? 'true' : 'false'}
            {...register('username')}
          />
          <p id="register-username-help" className="mt-1 text-xs text-slate-500">
            De 3 a 30 caracteres: letras, números, punto, guion o guion bajo.
          </p>
          {errors.username && <p className={errorClass}>{errors.username.message}</p>}
        </div>

        <div>
          <label htmlFor="register-password" className={labelClass}>
            Contraseña
          </label>
          <PasswordInput
            id="register-password"
            autoComplete="new-password"
            placeholder="Mínimo 8 caracteres"
            className="mt-1"
            aria-describedby="register-password-requirements"
            aria-invalid={errors.password ? 'true' : 'false'}
            {...register('password')}
          />
          <PasswordRequirements
            id="register-password-requirements"
            requirements={passwordRequirements}
          />
          {errors.password && (
            <p className={errorClass}>{errors.password.message}</p>
          )}
        </div>

        <div>
          <label htmlFor="register-confirm" className={labelClass}>
            Repite la contraseña
          </label>
          <PasswordInput
            id="register-confirm"
            autoComplete="new-password"
            placeholder="Escribe la contraseña otra vez"
            className="mt-1"
            aria-describedby="register-password-requirements"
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
