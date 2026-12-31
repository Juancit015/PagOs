import { describe, expect, it } from 'vitest'

import {
  PASSWORD_MAX_LENGTH,
  evaluatePasswordRequirements,
  newPasswordSchema,
  validateNewPassword,
  type PasswordRequirementId,
} from './passwordPolicy'

function statusOf(password: string, confirmation = '') {
  return Object.fromEntries(
    evaluatePasswordRequirements(password, confirmation).map((requirement) => [
      requirement.id,
      requirement.met,
    ]),
  ) as Record<PasswordRequirementId, boolean>
}

describe('evaluatePasswordRequirements', () => {
  it('empieza con todos los requisitos pendientes y en orden', () => {
    const requirements = evaluatePasswordRequirements('')
    expect(requirements.map((requirement) => requirement.id)).toEqual([
      'minLength',
      'maxLength',
      'uppercase',
      'lowercase',
      'digit',
      'confirmation',
    ])
    expect(requirements.map((requirement) => requirement.label)).toEqual([
      'Al menos 8 caracteres',
      'Máximo 128 caracteres',
      'Al menos una letra mayúscula',
      'Al menos una letra minúscula',
      'Al menos un número',
      'Confirmar tu contraseña',
    ])
    expect(requirements.every((requirement) => !requirement.met)).toBe(true)
  })

  it('evalúa cada requisito de complejidad por separado', () => {
    expect(statusOf('Clave')).toMatchObject({
      minLength: false,
      maxLength: true,
      uppercase: true,
      lowercase: true,
      digit: false,
    })
    expect(statusOf('clavesegura')).toMatchObject({
      uppercase: false,
      lowercase: true,
      digit: false,
    })
    expect(statusOf('CLAVESEGURA')).toMatchObject({
      uppercase: true,
      lowercase: false,
      digit: false,
    })
    expect(statusOf('ClaveSegura')).toMatchObject({
      uppercase: true,
      lowercase: true,
      digit: false,
    })
    expect(statusOf('ClaveSegura1')).toMatchObject({
      minLength: true,
      maxLength: true,
      uppercase: true,
      lowercase: true,
      digit: true,
    })
  })

  it('marca la confirmación solo con ambos campos llenos e iguales', () => {
    expect(statusOf('ClaveSegura123', '').confirmation).toBe(false)
    expect(statusOf('', '').confirmation).toBe(false)
    expect(statusOf('ClaveSegura123', 'ClaveSegura123').confirmation).toBe(true)
    expect(statusOf('ClaveSegura123', 'ClaveSegura124').confirmation).toBe(false)
  })

  it('controla el límite máximo de 128 caracteres', () => {
    const atLimit = `A1a${'x'.repeat(PASSWORD_MAX_LENGTH - 3)}`
    const overLimit = `A1a${'x'.repeat(PASSWORD_MAX_LENGTH - 2)}`

    expect(atLimit).toHaveLength(PASSWORD_MAX_LENGTH)
    expect(overLimit).toHaveLength(PASSWORD_MAX_LENGTH + 1)
    expect(statusOf(atLimit).maxLength).toBe(true)
    expect(statusOf(overLimit).maxLength).toBe(false)
  })
})

describe('validateNewPassword', () => {
  it('acepta una contraseña que cumple todos los requisitos', () => {
    expect(validateNewPassword('ClaveSegura123')).toBeNull()
  })

  it('devuelve el mensaje específico del primer requisito incumplido', () => {
    expect(validateNewPassword('Corta1A')).toBe(
      'La contraseña debe tener al menos 8 caracteres.',
    )
    expect(validateNewPassword(`A1a${'x'.repeat(PASSWORD_MAX_LENGTH - 2)}`)).toBe(
      'La contraseña no puede superar 128 caracteres.',
    )
    expect(validateNewPassword('clavesegura123')).toBe(
      'La contraseña debe incluir al menos una letra mayúscula.',
    )
    expect(validateNewPassword('CLAVESEGURA123')).toBe(
      'La contraseña debe incluir al menos una letra minúscula.',
    )
    expect(validateNewPassword('ClaveSegura')).toBe(
      'La contraseña debe incluir al menos un número.',
    )
    expect(validateNewPassword('clavesegura', 'La nueva contraseña')).toBe(
      'La nueva contraseña debe incluir al menos una letra mayúscula.',
    )
  })

  it('expone la misma validación mediante Zod', () => {
    expect(newPasswordSchema().safeParse('ClaveSegura123').success).toBe(true)
    const result = newPasswordSchema().safeParse('clavesegura')
    expect(result.success).toBe(false)
    if (!result.success) {
      expect(result.error.issues[0]?.message).toBe(
        'La contraseña debe incluir al menos una letra mayúscula.',
      )
    }
  })
})
