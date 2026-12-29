import { fireEvent, screen, waitFor, within } from '@testing-library/react'
import type { ReactNode } from 'react'
import { afterEach, describe, expect, it, vi } from 'vitest'

import { APP_VERSION } from './shared/version'
import {
  ANA_PROFILE,
  ANA_USER,
  dashboardRoutes,
  errorResponse,
  jsonResponse,
  paymentsRoutes,
  renderApp,
  routesMock,
  statsRoutes,
} from './test/apiMock'

vi.mock('recharts', () => ({
  ResponsiveContainer: ({ children }: { children?: ReactNode }) => <div>{children}</div>,
  BarChart: ({ children }: { children?: ReactNode }) => <div>{children}</div>,
  Bar: () => null,
  CartesianGrid: () => null,
  XAxis: () => null,
  YAxis: () => null,
  Tooltip: () => null,
}))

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

  it('protege /stats y redirige a iniciar sesión sin sesión activa', async () => {
    routesMock({
      'GET /api/v1/auth/me': () =>
        errorResponse(401, 'unauthenticated', 'Inicia sesión para continuar.'),
    })

    renderApp('/stats')

    expect(await screen.findByRole('heading', { name: 'Inicia sesión' })).toBeInTheDocument()
  })

  it('muestra el dashboard con sesión iniciada', async () => {
    routesMock(dashboardRoutes())

    renderApp('/')

    expect(
      await screen.findByRole('heading', { name: 'Hola, Ana Pérez 👋' }),
    ).toBeInTheDocument()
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

    await screen.findByRole('heading', { name: 'Hola, Ana Pérez 👋' })
    const nav = screen.getByRole('navigation', { name: 'Módulos' })
    expect(nav).toBeInTheDocument()
    expect(screen.getByRole('link', { name: 'Inicio' })).toHaveAttribute('href', '/')
    expect(screen.getByRole('link', { name: 'Ingresos' })).toHaveAttribute('href', '/payments')
    expect(screen.getByRole('link', { name: 'Estadísticas' })).toHaveAttribute('href', '/stats')
    expect(screen.getByRole('link', { name: 'Perfil' })).toHaveAttribute('href', '/profile')
    expect(screen.getByRole('link', { name: 'Acerca de' })).toHaveAttribute('href', '/about')
    expect(screen.getAllByText(`PagOs v${APP_VERSION} · Licencia MIT`).length).toBeGreaterThan(0)
    expect(screen.getAllByText('@ana').length).toBeGreaterThan(0)
    expect(screen.queryByRole('link', { name: /github/i })).not.toBeInTheDocument()
    expect(screen.queryByText(/github\.com/i)).not.toBeInTheDocument()

    const sidebar = screen.getByRole('complementary', { name: 'Menú lateral' })
    expect(sidebar.querySelector('img[src="/favicon-32x32.png"]')).toBeNull()
    expect(within(sidebar).getByText('A')).toBeInTheDocument()
    expect(within(sidebar).queryByRole('img', { name: 'Ana Pérez' })).not.toBeInTheDocument()

    fireEvent.click(screen.getByRole('button', { name: 'Cerrar menú lateral' }))
    expect(screen.getByRole('button', { name: 'Abrir menú lateral' })).toBeInTheDocument()
    const favicon = sidebar.querySelector('img[src="/favicon-32x32.png"]')
    expect(favicon).toHaveAttribute('alt', 'PagOs')
    expect(within(sidebar).queryByText('P')).not.toBeInTheDocument()

    fireEvent.click(screen.getByRole('button', { name: 'Abrir menú lateral' }))
    expect(sidebar.querySelector('img[src="/favicon-32x32.png"]')).toBeNull()
  })

  it('muestra la foto de perfil en la barra lateral con la versión del perfil', async () => {
    const profile = {
      ...ANA_PROFILE,
      has_avatar: true,
      updated_at: '2026-12-26T14:00:00Z',
    }
    routesMock(
      dashboardRoutes({
        'GET /api/v1/auth/me': () => jsonResponse({ ...ANA_USER, profile }),
      }),
    )

    renderApp('/')

    await screen.findByRole('heading', { name: 'Hola, Ana Pérez 👋' })
    const sidebar = screen.getByRole('complementary', { name: 'Menú lateral' })
    const avatar = within(sidebar).getByRole('img', { name: 'Ana Pérez' })
    expect(avatar).toHaveAttribute('src', '/api/v1/profile/avatar?v=2026-12-26T14%3A00%3A00Z')
    expect(within(sidebar).queryByText('A')).not.toBeInTheDocument()
  })

  it('usa la inicial como respaldo si la foto de perfil falla al cargar', async () => {
    const profile = {
      ...ANA_PROFILE,
      has_avatar: true,
      updated_at: '2026-12-26T14:00:00Z',
    }
    routesMock(
      dashboardRoutes({
        'GET /api/v1/auth/me': () => jsonResponse({ ...ANA_USER, profile }),
      }),
    )

    renderApp('/')

    await screen.findByRole('heading', { name: 'Hola, Ana Pérez 👋' })
    const sidebar = screen.getByRole('complementary', { name: 'Menú lateral' })
    fireEvent.error(within(sidebar).getByRole('img', { name: 'Ana Pérez' }))

    expect(within(sidebar).queryByRole('img', { name: 'Ana Pérez' })).not.toBeInTheDocument()
    expect(within(sidebar).getByText('A')).toBeInTheDocument()
  })

  it('cierra la sesión y vuelve a iniciar sesión', async () => {
    routesMock(
      dashboardRoutes({
        'POST /api/v1/auth/logout': () => new Response(null, { status: 204 }),
      }),
    )

    renderApp('/')

    await screen.findByRole('heading', { name: 'Hola, Ana Pérez 👋' })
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

    await screen.findByRole('heading', { name: 'Hola, Ana Pérez 👋' })
    fireEvent.click(screen.getByRole('link', { name: 'Ingresos' }))

    expect(await screen.findByRole('heading', { name: 'Ingresos' })).toBeInTheDocument()
    expect(await screen.findByText('Jornal de obra')).toBeInTheDocument()
  })

  it('navega a /stats desde el menú, marca la entrada activa y muestra estadísticas', async () => {
    routesMock({ ...dashboardRoutes(), ...statsRoutes() })

    renderApp('/')

    await screen.findByRole('heading', { name: 'Hola, Ana Pérez 👋' })
    fireEvent.click(screen.getByRole('link', { name: 'Estadísticas' }))

    expect(
      await screen.findByRole('heading', { name: 'Estadísticas' }),
    ).toBeInTheDocument()
    expect(
      await screen.findByRole('region', { name: 'Totales del periodo' }),
    ).toBeInTheDocument()
    expect(screen.getByRole('link', { name: 'Estadísticas' })).toHaveAttribute(
      'aria-current',
      'page',
    )
    expect(screen.getByRole('link', { name: 'Inicio' })).not.toHaveAttribute('aria-current')
  })
})
