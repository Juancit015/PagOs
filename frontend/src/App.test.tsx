import { fireEvent, screen } from '@testing-library/react'
import { afterEach, describe, expect, it, vi } from 'vitest'

import { ANA_USER, errorResponse, jsonResponse, renderApp, routesMock } from './test/apiMock'

afterEach(() => {
  vi.unstubAllGlobals()
})

describe('App', () => {
  it('redirige a iniciar sesión cuando no hay sesión activa', async () => {
    routesMock({
      'GET /api/v1/auth/me': () =>
        errorResponse(401, 'unauthenticated', 'Inicia sesión para continuar.'),
    })

    renderApp('/')

    expect(await screen.findByRole('heading', { name: 'Inicia sesión' })).toBeInTheDocument()
  })

  it('muestra la bienvenida y el estado de la API con sesión iniciada', async () => {
    routesMock({
      'GET /api/v1/auth/me': () => jsonResponse(ANA_USER),
      'GET /api/v1/health': () =>
        jsonResponse({ status: 'ok', database: 'ok', version: '0.2.0' }),
    })

    renderApp('/')

    expect(await screen.findByRole('heading', { name: 'Hola, Ana Pérez' })).toBeInTheDocument()
    expect(await screen.findByText(/API conectada/)).toBeInTheDocument()
    expect(screen.getByText(/versión 0\.2\.0/)).toBeInTheDocument()
    expect(fetch).toHaveBeenCalledWith(
      '/api/v1/health',
      expect.objectContaining({ credentials: 'include' }),
    )
  })

  it('informa cuando la API no está disponible', async () => {
    routesMock({
      'GET /api/v1/auth/me': () => jsonResponse(ANA_USER),
      'GET /api/v1/health': () => {
        throw new TypeError('Failed to fetch')
      },
    })

    renderApp('/')

    expect(await screen.findByText('API no disponible')).toBeInTheDocument()
    expect(screen.getByText(/No se pudo conectar con la API/)).toBeInTheDocument()
  })

  it('cierra la sesión y vuelve a iniciar sesión', async () => {
    routesMock({
      'GET /api/v1/auth/me': () => jsonResponse(ANA_USER),
      'GET /api/v1/health': () =>
        jsonResponse({ status: 'ok', database: 'ok', version: '0.2.0' }),
      'POST /api/v1/auth/logout': () => new Response(null, { status: 204 }),
    })

    renderApp('/')

    await screen.findByRole('heading', { name: 'Hola, Ana Pérez' })
    fireEvent.click(screen.getByRole('button', { name: 'Salir' }))

    expect(await screen.findByRole('heading', { name: 'Inicia sesión' })).toBeInTheDocument()
    expect(fetch).toHaveBeenCalledWith(
      '/api/v1/auth/logout',
      expect.objectContaining({ method: 'POST', credentials: 'include' }),
    )
  })
})
