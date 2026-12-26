import { fireEvent, screen, waitFor } from '@testing-library/react'
import { afterEach, describe, expect, it, vi } from 'vitest'

import {
  ANA_USER,
  errorResponse,
  jsonResponse,
  renderApp,
  routesMock,
} from '../../test/apiMock'
import { DEFAULT_PASSWORD } from './testConstants'

afterEach(() => {
  vi.unstubAllGlobals()
})

function findCall(pathSuffix: string, method: string) {
  return vi.mocked(fetch).mock.calls.find(([input, init]) => {
    const url = typeof input === 'string' ? input : input instanceof URL ? input.toString() : input.url
    return url.endsWith(pathSuffix) && (init?.method ?? 'GET').toUpperCase() === method
  })
}

describe('Inicio de sesión', () => {
  it('inicia sesión, guarda la sesión y navega al inicio', async () => {
    routesMock({
      'GET /api/v1/auth/me': () =>
        errorResponse(401, 'unauthenticated', 'Inicia sesión para continuar.'),
      'POST /api/v1/auth/login': () => jsonResponse(ANA_USER),
      'GET /api/v1/health': () =>
        jsonResponse({ status: 'ok', database: 'ok', version: '0.2.0' }),
    })

    renderApp('/login')

    await screen.findByRole('heading', { name: 'Inicia sesión' })
    fireEvent.change(screen.getByLabelText('Email'), {
      target: { value: 'ana@example.com' },
    })
    fireEvent.change(screen.getByLabelText('Contraseña'), {
      target: { value: 'ClaveSegura123' },
    })
    fireEvent.click(screen.getByRole('button', { name: 'Ingresar' }))

    expect(await screen.findByRole('heading', { name: 'Hola, Ana Pérez' })).toBeInTheDocument()
    const call = findCall('/auth/login', 'POST')
    expect(call).toBeTruthy()
    const init = call?.[1] as RequestInit
    expect(init.credentials).toBe('include')
    expect(JSON.parse(String(init.body))).toEqual({
      email: 'ana@example.com',
      password: 'ClaveSegura123',
    })
  })

  it('muestra el error genérico cuando las credenciales no son válidas', async () => {
    routesMock({
      'GET /api/v1/auth/me': () =>
        errorResponse(401, 'unauthenticated', 'Inicia sesión para continuar.'),
      'POST /api/v1/auth/login': () =>
        errorResponse(401, 'invalid_credentials', 'Credenciales inválidas.'),
    })

    renderApp('/login')

    await screen.findByRole('heading', { name: 'Inicia sesión' })
    fireEvent.change(screen.getByLabelText('Email'), {
      target: { value: 'ana@example.com' },
    })
    fireEvent.change(screen.getByLabelText('Contraseña'), {
      target: { value: 'OtraClave123' },
    })
    fireEvent.click(screen.getByRole('button', { name: 'Ingresar' }))

    expect(await screen.findByRole('alert')).toHaveTextContent('Credenciales inválidas.')
    expect(screen.getByRole('heading', { name: 'Inicia sesión' })).toBeInTheDocument()
  })

  it('valida los campos antes de enviar', async () => {
    routesMock({
      'GET /api/v1/auth/me': () =>
        errorResponse(401, 'unauthenticated', 'Inicia sesión para continuar.'),
    })

    renderApp('/login')

    await screen.findByRole('heading', { name: 'Inicia sesión' })
    fireEvent.click(screen.getByRole('button', { name: 'Ingresar' }))

    expect(await screen.findByText('Ingresa tu email.')).toBeInTheDocument()
    expect(screen.getByText('Ingresa tu contraseña.')).toBeInTheDocument()
    expect(findCall('/auth/login', 'POST')).toBeUndefined()
  })
})

describe('Registro', () => {
  it('crea la cuenta, no inicia sesión y avisa en el login', async () => {
    routesMock({
      'GET /api/v1/auth/me': () =>
        errorResponse(401, 'unauthenticated', 'Inicia sesión para continuar.'),
      'POST /api/v1/auth/register': () => jsonResponse(ANA_USER, 201),
    })

    renderApp('/register')

    await screen.findByRole('heading', { name: 'Crea tu cuenta' })
    fireEvent.change(screen.getByLabelText('Nombre visible'), {
      target: { value: 'Ana Pérez' },
    })
    fireEvent.change(screen.getByLabelText('Email'), {
      target: { value: 'ana@example.com' },
    })
    fireEvent.change(screen.getByLabelText('Contraseña'), {
      target: { value: DEFAULT_PASSWORD },
    })
    fireEvent.change(screen.getByLabelText('Repite la contraseña'), {
      target: { value: DEFAULT_PASSWORD },
    })
    fireEvent.click(screen.getByRole('button', { name: 'Crear cuenta' }))

    expect(await screen.findByRole('heading', { name: 'Inicia sesión' })).toBeInTheDocument()
    expect(
      screen.getByText('Cuenta creada correctamente. Ya puedes iniciar sesión.'),
    ).toBeInTheDocument()
    const call = findCall('/auth/register', 'POST')
    if (!call) throw new Error('No se encontró la petición POST /auth/register')
    expect(JSON.parse(String((call[1] as RequestInit).body))).toEqual({
      display_name: 'Ana Pérez',
      email: 'ana@example.com',
      password: DEFAULT_PASSWORD,
    })
  })

  it('valida la confirmación de contraseña antes de enviar', async () => {
    routesMock({
      'GET /api/v1/auth/me': () =>
        errorResponse(401, 'unauthenticated', 'Inicia sesión para continuar.'),
    })

    renderApp('/register')

    await screen.findByRole('heading', { name: 'Crea tu cuenta' })
    fireEvent.change(screen.getByLabelText('Nombre visible'), {
      target: { value: 'Ana Pérez' },
    })
    fireEvent.change(screen.getByLabelText('Email'), {
      target: { value: 'ana@example.com' },
    })
    fireEvent.change(screen.getByLabelText('Contraseña'), {
      target: { value: DEFAULT_PASSWORD },
    })
    fireEvent.change(screen.getByLabelText('Repite la contraseña'), {
      target: { value: 'OtraClaveDistinta1' },
    })
    fireEvent.click(screen.getByRole('button', { name: 'Crear cuenta' }))

    expect(await screen.findByText('Las contraseñas no coinciden.')).toBeInTheDocument()
    expect(findCall('/auth/register', 'POST')).toBeUndefined()
  })

  it('muestra el error del servidor si el email ya está registrado', async () => {
    routesMock({
      'GET /api/v1/auth/me': () =>
        errorResponse(401, 'unauthenticated', 'Inicia sesión para continuar.'),
      'POST /api/v1/auth/register': () =>
        errorResponse(409, 'email_taken', 'Ya existe una cuenta con ese email.'),
    })

    renderApp('/register')

    await screen.findByRole('heading', { name: 'Crea tu cuenta' })
    fireEvent.change(screen.getByLabelText('Nombre visible'), {
      target: { value: 'Ana Pérez' },
    })
    fireEvent.change(screen.getByLabelText('Email'), {
      target: { value: 'ana@example.com' },
    })
    fireEvent.change(screen.getByLabelText('Contraseña'), {
      target: { value: DEFAULT_PASSWORD },
    })
    fireEvent.change(screen.getByLabelText('Repite la contraseña'), {
      target: { value: DEFAULT_PASSWORD },
    })
    fireEvent.click(screen.getByRole('button', { name: 'Crear cuenta' }))

    expect(await screen.findByRole('alert')).toHaveTextContent(
      'Ya existe una cuenta con ese email.',
    )
    await waitFor(() => expect(findCall('/auth/register', 'POST')).toBeTruthy())
  })
})
