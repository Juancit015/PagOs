import { z } from 'zod'

export const PASSWORD_MIN_LENGTH = 8
export const PASSWORD_MAX_LENGTH = 128

const UPPERCASE_RE = /[A-Z]/
const LOWERCASE_RE = /[a-z]/
const DIGIT_RE = /[0-9]/

export type PasswordRequirementId =
  | 'minLength'
  | 'maxLength'
  | 'uppercase'
  | 'lowercase'
  | 'digit'
  | 'confirmation'

export interface PasswordRequirement {
  id: PasswordRequirementId
  label: string
  met: boolean
}

export function evaluatePasswordRequirements(
  password: string,
  confirmation = '',
): PasswordRequirement[] {
  const hasPassword = password.length > 0
  return [
    {
      id: 'minLength',
      label: `Al menos ${PASSWORD_MIN_LENGTH} caracteres`,
      met: password.length >= PASSWORD_MIN_LENGTH,
    },
    {
      id: 'maxLength',
      label: `Máximo ${PASSWORD_MAX_LENGTH} caracteres`,
      met: hasPassword && password.length <= PASSWORD_MAX_LENGTH,
    },
    {
      id: 'uppercase',
      label: 'Al menos una letra mayúscula',
      met: UPPERCASE_RE.test(password),
    },
    {
      id: 'lowercase',
      label: 'Al menos una letra minúscula',
      met: LOWERCASE_RE.test(password),
    },
    {
      id: 'digit',
      label: 'Al menos un número',
      met: DIGIT_RE.test(password),
    },
    {
      id: 'confirmation',
      label: 'Confirmar tu contraseña',
      met: confirmation.length > 0 && password === confirmation,
    },
  ]
}

export function validateNewPassword(
  password: string,
  subject = 'La contraseña',
): string | null {
  if (password.length < PASSWORD_MIN_LENGTH) {
    return `${subject} debe tener al menos ${PASSWORD_MIN_LENGTH} caracteres.`
  }
  if (password.length > PASSWORD_MAX_LENGTH) {
    return `${subject} no puede superar ${PASSWORD_MAX_LENGTH} caracteres.`
  }
  if (!UPPERCASE_RE.test(password)) {
    return `${subject} debe incluir al menos una letra mayúscula.`
  }
  if (!LOWERCASE_RE.test(password)) {
    return `${subject} debe incluir al menos una letra minúscula.`
  }
  if (!DIGIT_RE.test(password)) {
    return `${subject} debe incluir al menos un número.`
  }
  return null
}

export function newPasswordSchema(subject = 'La contraseña') {
  return z.string().superRefine((value, ctx) => {
    const message = validateNewPassword(value, subject)
    if (message) {
      ctx.addIssue({ code: 'custom', message })
    }
  })
}
