import { fireEvent, screen, waitFor, within } from '@testing-library/react'
import { afterEach, describe, expect, it, vi } from 'vitest'

import {
  ANA_PROFILE,
  ANA_USER,
  jsonResponse,
  profileRoutes,
  renderApp,
  routesMock,
} from '../../test/apiMock'

afterEach(() => {
  vi.unstubAllGlobals()
})

function findCall(pathSuffix: string, method: string) {
  return vi.mocked(fetch).mock.calls.find(([input, init]) => {
    const url = typeof input === 'string' ? input : input instanceof URL ? input.toString() : input.url
    return url.endsWith(pathSuffix) && (init?.method ?? 'GET').toUpperCase() === method
  })
}

describe('Perfil', () => {
  it('carga el perfil, valida «Otro» y guarda los cambios', async () => {
    const updated = {
      ...ANA_PROFILE,
      display_name: 'Ana María',
      occupation: 'Otro',
      occupation_custom: 'Diseñadora gráfica',
      currency_code: 'USD',
      timezone: 'America/Bogota',
      updated_at: '2026-12-26T13:00:00Z',
    }
    routesMock(
      profileRoutes({
        'PATCH /api/v1/profile': () => jsonResponse(updated),
      }),
    )

    renderApp('/profile')

    expect(await screen.findByRole('heading', { name: 'Tu perfil' })).toBeInTheDocument()
    await waitFor(() =>
      expect(screen.getByRole('option', { name: /USD/ })).toBeInTheDocument(),
    )

    fireEvent.change(screen.getByLabelText('Nombre visible'), {
      target: { value: 'Ana María' },
    })
    fireEvent.change(screen.getByLabelText('Oficio'), { target: { value: 'Otro' } })
    expect(screen.getByLabelText('Detalle del oficio')).toBeInTheDocument()

    fireEvent.click(screen.getByRole('button', { name: 'Guardar cambios' }))
    expect(
      await screen.findByText('Especifica tu oficio cuando eliges «Otro».'),
    ).toBeInTheDocument()
    expect(findCall('/profile', 'PATCH')).toBeUndefined()

    fireEvent.change(screen.getByLabelText('Detalle del oficio'), {
      target: { value: '  Diseñadora gráfica  ' },
    })
    fireEvent.change(screen.getByLabelText('Moneda'), { target: { value: 'USD' } })
    fireEvent.change(screen.getByLabelText('Zona horaria'), {
      target: { value: 'America/Bogota' },
    })
    fireEvent.click(screen.getByRole('button', { name: 'Guardar cambios' }))

    expect(await screen.findByText('Perfil guardado correctamente.')).toBeInTheDocument()
    const call = findCall('/profile', 'PATCH')
    if (!call) throw new Error('No se encontró la petición PATCH /profile')
    expect(JSON.parse(String((call[1] as RequestInit).body))).toEqual({
      display_name: 'Ana María',
      bio: null,
      occupation: 'Otro',
      occupation_custom: 'Diseñadora gráfica',
      currency_code: 'USD',
      timezone: 'America/Bogota',
      locale: 'es',
    })
  })

  it('muestra el error del servidor al guardar el perfil', async () => {
    routesMock(
      profileRoutes({
        'PATCH /api/v1/profile': () =>
          jsonResponse(
            { code: 'invalid_currency', message: 'La moneda seleccionada no es válida.' },
            422,
          ),
      }),
    )

    renderApp('/profile')

    await screen.findByRole('heading', { name: 'Tu perfil' })
    fireEvent.click(screen.getByRole('button', { name: 'Guardar cambios' }))

    expect(await screen.findByRole('alert')).toHaveTextContent(
      'La moneda seleccionada no es válida.',
    )
  })

  it('previsualiza, sube y quita la foto de perfil', async () => {
    let hasAvatar = false
    routesMock(
      profileRoutes({
        'PUT /api/v1/profile/avatar': () => {
          hasAvatar = true
          return jsonResponse({
            ...ANA_PROFILE,
            has_avatar: true,
            updated_at: '2026-12-26T14:00:00Z',
          })
        },
        'DELETE /api/v1/profile/avatar': () => {
          hasAvatar = false
          return new Response(null, { status: 204 })
        },
      }),
    )

    renderApp('/profile')

    await screen.findByRole('heading', { name: 'Tu perfil' })
    const sidebar = screen.getByRole('complementary', { name: 'Menú lateral' })
    expect(within(sidebar).getByText('A')).toBeInTheDocument()
    const input = screen.getByLabelText('Elegir foto') as HTMLInputElement

    const invalidFile = new File(['hola'], 'nota.txt', { type: 'text/plain' })
    fireEvent.change(input, { target: { files: [invalidFile] } })
    expect(await screen.findByText('La foto debe ser JPEG, PNG o WebP.')).toBeInTheDocument()
    expect(screen.queryByAltText('Vista previa de tu foto de perfil')).not.toBeInTheDocument()

    const photo = new File(['foto'], 'foto.png', { type: 'image/png' })
    fireEvent.change(input, { target: { files: [photo] } })

    const preview = await screen.findByAltText('Vista previa de tu foto de perfil')
    expect(preview).toHaveAttribute('src', 'blob:preview')

    fireEvent.click(screen.getByRole('button', { name: 'Subir foto' }))

    expect(await screen.findByText('Foto de perfil actualizada.')).toBeInTheDocument()
    const sidebarAvatar = within(sidebar).getByRole('img', { name: 'Ana Pérez' })
    expect(sidebarAvatar).toHaveAttribute(
      'src',
      '/api/v1/profile/avatar?v=2026-12-26T14%3A00%3A00Z',
    )
    expect(within(sidebar).queryByText('A')).not.toBeInTheDocument()
    const uploadCall = findCall('/profile/avatar', 'PUT')
    if (!uploadCall) throw new Error('No se encontró la petición PUT /profile/avatar')
    const init = uploadCall[1] as RequestInit
    expect(init.credentials).toBe('include')
    expect(init.body).toBeInstanceOf(FormData)
    expect((init.body as FormData).get('file')).toBe(photo)
    expect(hasAvatar).toBe(true)

    await screen.findByRole('button', { name: 'Quitar foto' })
    fireEvent.click(screen.getByRole('button', { name: 'Quitar foto' }))

    expect(await screen.findByText('Foto de perfil eliminada.')).toBeInTheDocument()
    expect(findCall('/profile/avatar', 'DELETE')).toBeTruthy()
    expect(hasAvatar).toBe(false)
    await waitFor(() =>
      expect(
        screen.queryByRole('button', { name: 'Quitar foto' }),
      ).not.toBeInTheDocument(),
    )
    await waitFor(() =>
      expect(
        within(sidebar).queryByRole('img', { name: 'Ana Pérez' }),
      ).not.toBeInTheDocument(),
    )
    expect(within(sidebar).getByText('A')).toBeInTheDocument()
  })

  it('cambia la contraseña validando la confirmación', async () => {
    routesMock(
      profileRoutes({
        'POST /api/v1/auth/change-password': () => new Response(null, { status: 204 }),
      }),
    )

    renderApp('/profile')

    await screen.findByRole('heading', { name: 'Tu perfil' })
    fireEvent.change(screen.getByLabelText('Contraseña actual'), {
      target: { value: 'ClaveSegura123' },
    })
    fireEvent.change(screen.getByLabelText('Nueva contraseña'), {
      target: { value: 'NuevaClave456' },
    })
    fireEvent.change(screen.getByLabelText('Repite la nueva contraseña'), {
      target: { value: 'NuevaClave789' },
    })
    fireEvent.click(screen.getByRole('button', { name: 'Cambiar contraseña' }))

    expect(await screen.findByText('Las contraseñas nuevas no coinciden.')).toBeInTheDocument()
    expect(findCall('/auth/change-password', 'POST')).toBeUndefined()

    fireEvent.change(screen.getByLabelText('Repite la nueva contraseña'), {
      target: { value: 'NuevaClave456' },
    })
    fireEvent.click(screen.getByRole('button', { name: 'Cambiar contraseña' }))

    expect(await screen.findByText('Contraseña actualizada correctamente.')).toBeInTheDocument()
    const call = findCall('/auth/change-password', 'POST')
    if (!call) throw new Error('No se encontró la petición POST /auth/change-password')
    expect(JSON.parse(String((call[1] as RequestInit).body))).toEqual({
      current_password: 'ClaveSegura123',
      new_password: 'NuevaClave456',
    })
    expect(screen.getByLabelText('Contraseña actual')).toHaveValue('')
  })

  it('muestra el error si la contraseña actual no es correcta', async () => {
    routesMock(
      profileRoutes({
        'POST /api/v1/auth/change-password': () =>
          jsonResponse(
            { code: 'invalid_current_password', message: 'La contraseña actual no es correcta.' },
            400,
          ),
      }),
    )

    renderApp('/profile')

    await screen.findByRole('heading', { name: 'Tu perfil' })
    fireEvent.change(screen.getByLabelText('Contraseña actual'), {
      target: { value: 'Equivocada123' },
    })
    fireEvent.change(screen.getByLabelText('Nueva contraseña'), {
      target: { value: 'NuevaClave456' },
    })
    fireEvent.change(screen.getByLabelText('Repite la nueva contraseña'), {
      target: { value: 'NuevaClave456' },
    })
    fireEvent.click(screen.getByRole('button', { name: 'Cambiar contraseña' }))

    expect(await screen.findByRole('alert')).toHaveTextContent(
      'La contraseña actual no es correcta.',
    )
  })
})

describe('Ruta protegida de perfil', () => {
  it('redirige a login si no hay sesión', async () => {
    routesMock({
      'GET /api/v1/auth/me': () =>
        jsonResponse({ code: 'unauthenticated', message: 'Inicia sesión para continuar.' }, 401),
    })

    renderApp('/profile')

    expect(await screen.findByRole('heading', { name: 'Inicia sesión' })).toBeInTheDocument()
  })

  it('la sesión de ejemplo tiene el perfil esperado', () => {
    expect(ANA_USER.profile.display_name).toBe('Ana Pérez')
  })
})
