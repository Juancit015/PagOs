import { fireEvent, screen, waitFor, within } from '@testing-library/react'
import { afterEach, describe, expect, it, vi } from 'vitest'

import {
  ANA_USER,
  DASHBOARD_SUMMARY,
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
  it('inicia sesión con usuario, muestra la contraseña y navega al inicio', async () => {
    routesMock({
      'GET /api/v1/auth/me': () =>
        errorResponse(401, 'unauthenticated', 'Inicia sesión para continuar.'),
      'POST /api/v1/auth/login': () => jsonResponse(ANA_USER),
      'GET /api/v1/dashboard/summary': () => jsonResponse(DASHBOARD_SUMMARY),
    })

    renderApp('/login')

    await screen.findByRole('heading', { name: 'Inicia sesión' })
    const usernameInput = screen.getByLabelText('Usuario')
    const passwordInput = screen.getByLabelText('Contraseña')
    expect(usernameInput).toHaveAttribute('placeholder', 'Tu usuario')
    expect(usernameInput).toHaveAttribute('autocomplete', 'username')
    expect(passwordInput).toHaveAttribute('placeholder', 'Tu contraseña')
    expect(passwordInput).toHaveAttribute('type', 'password')

    fireEvent.click(screen.getByRole('button', { name: 'Mostrar contraseña' }))
    expect(passwordInput).toHaveAttribute('type', 'text')
    expect(
      screen.getByRole('button', { name: 'Ocultar contraseña' }),
    ).toHaveAttribute('aria-pressed', 'true')
    fireEvent.click(screen.getByRole('button', { name: 'Ocultar contraseña' }))
    expect(passwordInput).toHaveAttribute('type', 'password')

    fireEvent.change(usernameInput, { target: { value: 'Ana' } })
    fireEvent.change(passwordInput, { target: { value: 'ClaveSegura123' } })
    fireEvent.click(screen.getByRole('button', { name: 'Ingresar' }))

    expect(
      await screen.findByRole('heading', { name: 'Hola, Ana Pérez 👋' }),
    ).toBeInTheDocument()
    const call = findCall('/auth/login', 'POST')
    expect(call).toBeTruthy()
    const init = call?.[1] as RequestInit
    expect(init.credentials).toBe('include')
    expect(JSON.parse(String(init.body))).toEqual({
      username: 'ana',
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
    fireEvent.change(screen.getByLabelText('Usuario'), {
      target: { value: 'ana' },
    })
    fireEvent.change(screen.getByLabelText('Contraseña'), {
      target: { value: 'OtraClave123' },
    })
    fireEvent.click(screen.getByRole('button', { name: 'Ingresar' }))

    expect(await screen.findByRole('alert')).toHaveTextContent('Credenciales inválidas.')
    expect(screen.getByRole('heading', { name: 'Inicia sesión' })).toBeInTheDocument()
  })

  it('usa la fotografía optimizada como fondo del panel lateral con el degradado verde encima', async () => {
    routesMock({
      'GET /api/v1/auth/me': () =>
        errorResponse(401, 'unauthenticated', 'Inicia sesión para continuar.'),
    })

    renderApp('/login')

    await screen.findByRole('heading', { name: 'Inicia sesión' })
    const aside = document.querySelector('aside')
    const hero = aside?.querySelector<HTMLImageElement>('img[aria-hidden="true"]')
    const overlay = aside?.querySelector<HTMLDivElement>(
      'div[aria-hidden="true"].bg-gradient-to-br',
    )
    expect(hero).not.toBeNull()
    expect(hero?.getAttribute('src')).toContain('auth-finanzas')
    expect(hero).toHaveClass('object-cover')
    expect(overlay).not.toBeNull()
    expect(overlay).toHaveClass('from-emerald-950/90', 'via-emerald-800/80', 'to-teal-950/90')
  })

  it('valida los campos antes de enviar', async () => {
    routesMock({
      'GET /api/v1/auth/me': () =>
        errorResponse(401, 'unauthenticated', 'Inicia sesión para continuar.'),
    })

    renderApp('/login')

    await screen.findByRole('heading', { name: 'Inicia sesión' })
    fireEvent.click(screen.getByRole('button', { name: 'Ingresar' }))

    expect(await screen.findByText('Ingresa tu usuario.')).toBeInTheDocument()
    expect(screen.getByText('Ingresa tu contraseña.')).toBeInTheDocument()
    expect(findCall('/auth/login', 'POST')).toBeUndefined()
  })
})

describe('Registro', () => {
  it('crea la cuenta con nombre y usuario, no inicia sesión y prefija el login', async () => {
    routesMock({
      'GET /api/v1/auth/me': () =>
        errorResponse(401, 'unauthenticated', 'Inicia sesión para continuar.'),
      'POST /api/v1/auth/register': () => jsonResponse(ANA_USER, 201),
    })

    renderApp('/register')

    await screen.findByRole('heading', { name: 'Crea tu cuenta' })
    const nameInput = screen.getByLabelText('Nombre')
    const usernameInput = screen.getByLabelText('Usuario')
    const passwordInput = screen.getByLabelText('Contraseña')
    expect(nameInput).toHaveAttribute('placeholder', 'Tu nombre')
    expect(usernameInput).toHaveAttribute('placeholder', 'Elige un usuario')
    expect(passwordInput).toHaveAttribute('placeholder', 'Mínimo 8 caracteres')
    expect(passwordInput).toHaveAttribute('autocomplete', 'new-password')

    fireEvent.change(nameInput, { target: { value: '  Ana Pérez  ' } })
    fireEvent.change(usernameInput, { target: { value: 'Ana' } })
    fireEvent.change(passwordInput, { target: { value: DEFAULT_PASSWORD } })
    fireEvent.change(screen.getByLabelText('Repite la contraseña'), {
      target: { value: DEFAULT_PASSWORD },
    })
    fireEvent.click(screen.getByRole('button', { name: 'Crear cuenta' }))

    expect(await screen.findByRole('heading', { name: 'Inicia sesión' })).toBeInTheDocument()
    expect(
      screen.getByText('Cuenta creada correctamente. Ya puedes iniciar sesión.'),
    ).toBeInTheDocument()
    expect(screen.getByLabelText('Usuario')).toHaveValue('ana')
    const call = findCall('/auth/register', 'POST')
    if (!call) throw new Error('No se encontró la petición POST /auth/register')
    expect(JSON.parse(String((call[1] as RequestInit).body))).toEqual({
      display_name: 'Ana Pérez',
      username: 'ana',
      password: DEFAULT_PASSWORD,
    })
  })

  it('muestra y actualiza la checklist de requisitos de contraseña', async () => {
    routesMock({
      'GET /api/v1/auth/me': () =>
        errorResponse(401, 'unauthenticated', 'Inicia sesión para continuar.'),
    })

    renderApp('/register')

    await screen.findByRole('heading', { name: 'Crea tu cuenta' })
    const passwordInput = screen.getByLabelText('Contraseña')
    const confirmInput = screen.getByLabelText('Repite la contraseña')
    const list = screen.getByRole('list', { name: 'Requisitos de contraseña' })
    const itemFor = (label: string) =>
      within(list).getByText(label).closest('li') as HTMLElement

    expect(passwordInput).toHaveAttribute(
      'aria-describedby',
      'register-password-requirements',
    )
    expect(list).toHaveAttribute('id', 'register-password-requirements')
    expect(within(list).getAllByRole('listitem')).toHaveLength(6)
    expect(
      within(list)
        .getAllByRole('listitem')
        .every((item) => item.dataset.met === 'false'),
    ).toBe(true)

    fireEvent.change(passwordInput, { target: { value: 'Clave' } })
    expect(itemFor('Al menos una letra mayúscula')).toHaveAttribute('data-met', 'true')
    expect(itemFor('Al menos una letra mayúscula')).toHaveTextContent('Cumplido')
    expect(itemFor('Al menos una letra minúscula')).toHaveAttribute('data-met', 'true')
    expect(itemFor('Al menos 8 caracteres')).toHaveAttribute('data-met', 'false')
    expect(itemFor('Al menos un número')).toHaveAttribute('data-met', 'false')
    expect(itemFor('Confirmar tu contraseña')).toHaveAttribute('data-met', 'false')

    fireEvent.change(confirmInput, { target: { value: 'Clave' } })
    expect(itemFor('Confirmar tu contraseña')).toHaveAttribute('data-met', 'true')
    expect(itemFor('Confirmar tu contraseña')).toHaveTextContent('Cumplido')

    fireEvent.change(confirmInput, { target: { value: 'OtraClave' } })
    expect(itemFor('Confirmar tu contraseña')).toHaveAttribute('data-met', 'false')
    expect(itemFor('Confirmar tu contraseña')).toHaveTextContent('Pendiente')
  })

  it('bloquea el registro si la contraseña no cumple la complejidad', async () => {
    routesMock({
      'GET /api/v1/auth/me': () =>
        errorResponse(401, 'unauthenticated', 'Inicia sesión para continuar.'),
    })

    renderApp('/register')

    await screen.findByRole('heading', { name: 'Crea tu cuenta' })
    fireEvent.change(screen.getByLabelText('Nombre'), {
      target: { value: 'Ana Pérez' },
    })
    fireEvent.change(screen.getByLabelText('Usuario'), {
      target: { value: 'ana' },
    })
    fireEvent.change(screen.getByLabelText('Contraseña'), {
      target: { value: 'clavesegura' },
    })
    fireEvent.change(screen.getByLabelText('Repite la contraseña'), {
      target: { value: 'clavesegura' },
    })
    fireEvent.click(screen.getByRole('button', { name: 'Crear cuenta' }))

    expect(
      await screen.findByText('La contraseña debe incluir al menos una letra mayúscula.'),
    ).toBeInTheDocument()
    expect(findCall('/auth/register', 'POST')).toBeUndefined()
  })

  it('valida el usuario y la confirmación de contraseña antes de enviar', async () => {
    routesMock({
      'GET /api/v1/auth/me': () =>
        errorResponse(401, 'unauthenticated', 'Inicia sesión para continuar.'),
    })

    renderApp('/register')

    await screen.findByRole('heading', { name: 'Crea tu cuenta' })
    fireEvent.change(screen.getByLabelText('Nombre'), {
      target: { value: 'Ana Pérez' },
    })
    fireEvent.change(screen.getByLabelText('Usuario'), {
      target: { value: 'a' },
    })
    fireEvent.change(screen.getByLabelText('Contraseña'), {
      target: { value: DEFAULT_PASSWORD },
    })
    fireEvent.change(screen.getByLabelText('Repite la contraseña'), {
      target: { value: 'OtraClaveDistinta1' },
    })
    fireEvent.click(screen.getByRole('button', { name: 'Crear cuenta' }))

    expect(
      await screen.findByText(
        'El usuario debe tener entre 3 y 30 caracteres y usar solo letras, números, punto, guion o guion bajo.',
      ),
    ).toBeInTheDocument()
    expect(screen.getByText('Las contraseñas no coinciden.')).toBeInTheDocument()
    expect(findCall('/auth/register', 'POST')).toBeUndefined()
  })

  it('muestra el error del servidor si el usuario ya está en uso', async () => {
    routesMock({
      'GET /api/v1/auth/me': () =>
        errorResponse(401, 'unauthenticated', 'Inicia sesión para continuar.'),
      'POST /api/v1/auth/register': () =>
        errorResponse(409, 'username_taken', 'Ese nombre de usuario ya está en uso.'),
    })

    renderApp('/register')

    await screen.findByRole('heading', { name: 'Crea tu cuenta' })
    fireEvent.change(screen.getByLabelText('Nombre'), {
      target: { value: 'Ana Pérez' },
    })
    fireEvent.change(screen.getByLabelText('Usuario'), {
      target: { value: 'ana' },
    })
    fireEvent.change(screen.getByLabelText('Contraseña'), {
      target: { value: DEFAULT_PASSWORD },
    })
    fireEvent.change(screen.getByLabelText('Repite la contraseña'), {
      target: { value: DEFAULT_PASSWORD },
    })
    fireEvent.click(screen.getByRole('button', { name: 'Crear cuenta' }))

    expect(await screen.findByRole('alert')).toHaveTextContent(
      'Ese nombre de usuario ya está en uso.',
    )
    await waitFor(() => expect(findCall('/auth/register', 'POST')).toBeTruthy())
  })
})
