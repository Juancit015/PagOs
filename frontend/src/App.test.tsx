import { fireEvent, screen, waitFor } from '@testing-library/react'
import { afterEach, describe, expect, it, vi } from 'vitest'

import { APP_VERSION } from './shared/version'
import {
  dashboardRoutes,
  errorResponse,
  paymentsRoutes,
  renderApp,
  routesMock,
} from './test/apiMock'

afterEach(() => {
  vi.unstubAllGlobals()
  window.localStorage.clear()
})

describe('App', () => {
  it('redirige a iniciar sesión cuando no hay sesión activa en /', async () => {
    routesMock({
      'GET /api/v1/auth/me': () =>
        errorResponse(401, 'unauthenticated', 'Inicia sesión para continuar.'),
    })

    renderApp('/')

    expect(await screen.findByRole('heading', { name: 'Inicia sesión' })).toBeInTheDocument()
  })

  it('protege /payments y redirige a iniciar sesión sin sesión activa', async () => {
    routesMock({
      'GET /api/v1/auth/me': () =>
        errorResponse(401, 'unauthenticated', 'Inicia sesión para continuar.'),
    })

    renderApp('/payments')

    expect(await screen.findByRole('heading', { name: 'Inicia sesión' })).toBeInTheDocument()
  })

  it('muestra el dashboard con sesión iniciada', async () => {
    routesMock(dashboardRoutes())

    renderApp('/')

    expect(await screen.findByRole('heading', { name: 'Hola, Ana Pérez' })).toBeInTheDocument()
    expect(await screen.findByText(/Ingresos del mes/i)).toBeInTheDocument()
    expect(await screen.findByText('diciembre de 2026')).toBeInTheDocument()
    expect(fetch).toHaveBeenCalledWith(
      '/api/v1/dashboard/summary',
      expect.objectContaining({ credentials: 'include' }),
    )
  })

  it('muestra el menú lateral con módulos y créditos, sin enlace de GitHub, y lo colapsa', async () => {
    routesMock(dashboardRoutes())

    renderApp('/')

    await screen.findByRole('heading', { name: 'Hola, Ana Pérez' })
    const nav = screen.getByRole('navigation', { name: 'Módulos' })
    expect(nav).toBeInTheDocument()
    expect(screen.getByRole('link', { name: 'Inicio' })).toHaveAttribute('href', '/')
    expect(screen.getByRole('link', { name: 'Ingresos' })).toHaveAttribute('href', '/payments')
    expect(screen.getByRole('link', { name: 'Perfil' })).toHaveAttribute('href', '/profile')
    expect(screen.getByRole('link', { name: 'Acerca de' })).toHaveAttribute('href', '/about')
    expect(screen.getAllByText(`PagOs v${APP_VERSION} · Licencia MIT`).length).toBeGreaterThan(0)
    expect(screen.getAllByText('@ana').length).toBeGreaterThan(0)
    expect(screen.queryByRole('link', { name: /github/i })).not.toBeInTheDocument()
    expect(screen.queryByText(/github\.com/i)).not.toBeInTheDocument()

    fireEvent.click(screen.getByRole('button', { name: 'Cerrar menú lateral' }))
    expect(screen.getByRole('button', { name: 'Abrir menú lateral' })).toBeInTheDocument()
  })

  it('cierra la sesión y vuelve a iniciar sesión', async () => {
    routesMock(
      dashboardRoutes({
        'POST /api/v1/auth/logout': () => new Response(null, { status: 204 }),
      }),
    )

    renderApp('/')

    await screen.findByRole('heading', { name: 'Hola, Ana Pérez' })
    fireEvent.click(screen.getByRole('button', { name: 'Salir' }))

    await waitFor(() =>
      expect(screen.getByRole('heading', { name: 'Inicia sesión' })).toBeInTheDocument(),
    )
    expect(fetch).toHaveBeenCalledWith(
      '/api/v1/auth/logout',
      expect.objectContaining({ method: 'POST', credentials: 'include' }),
    )
  })

  it('navega a /payments desde el menú y muestra la página de ingresos', async () => {
    routesMock(paymentsRoutes())

    renderApp('/')

    await screen.findByRole('heading', { name: 'Hola, Ana Pérez' })
    fireEvent.click(screen.getByRole('link', { name: 'Ingresos' }))

    expect(await screen.findByRole('heading', { name: 'Ingresos' })).toBeInTheDocument()
    expect(await screen.findByText('Jornal de obra')).toBeInTheDocument()
  })
})
