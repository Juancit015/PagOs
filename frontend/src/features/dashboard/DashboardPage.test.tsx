import { fireEvent, screen, waitFor, within } from '@testing-library/react'
import { afterEach, describe, expect, it, vi } from 'vitest'

import {
  DASHBOARD_SUMMARY,
  PAYMENT_ONE,
  PAYMENT_TWO,
  dashboardRoutes,
  errorResponse,
  jsonResponse,
  renderApp,
  routesMock,
} from '../../test/apiMock'

afterEach(() => {
  vi.unstubAllGlobals()
  window.localStorage.clear()
})

describe('Dashboard', () => {
  it('muestra las tarjetas, la proyección como estimación y la actividad reciente', async () => {
    routesMock(dashboardRoutes())

    renderApp('/')

    expect(
      await screen.findByRole('heading', { name: 'Hola, Ana Pérez 👋' }),
    ).toBeInTheDocument()
    expect(await screen.findByText('diciembre de 2026')).toBeInTheDocument()

    const summary = screen.getByRole('region', { name: 'Resumen del mes' })
    expect(within(summary).getByText('Ingresos del mes')).toBeInTheDocument()
    expect(within(summary).getByText(/^USD\s*2,000\.00$/)).toBeInTheDocument()
    expect(within(summary).getByText('Ingresos registrados')).toBeInTheDocument()
    expect(within(summary).getByText('2')).toBeInTheDocument()
    expect(within(summary).getByText('Promedio diario')).toBeInTheDocument()
    expect(within(summary).getByText(/^USD\s*80\.00$/)).toBeInTheDocument()
    expect(within(summary).getByText('Durante 25 de 31 días')).toBeInTheDocument()
    expect(within(summary).getByText('Proyección mensual')).toBeInTheDocument()
    expect(within(summary).getByText('Estimación')).toBeInTheDocument()
    expect(within(summary).getByText(/^USD\s*2,480\.00$/)).toBeInTheDocument()
    expect(
      within(summary).getByText('Estimación lineal según tu ritmo actual; no es un dato real.'),
    ).toBeInTheDocument()

    const recent = screen.getByRole('region', { name: 'Actividad reciente' })
    expect(within(recent).getByText(PAYMENT_ONE.description ?? '')).toBeInTheDocument()
    expect(within(recent).getByText(/20\/12\/2026/)).toBeInTheDocument()
    expect(within(recent).getByText(/^USD\s*125\.00$/)).toBeInTheDocument()
    expect(within(recent).getByText(/18\/12\/2026/)).toBeInTheDocument()
    expect(within(recent).getByText(PAYMENT_TWO.category?.name ?? '')).toBeInTheDocument()
    expect(within(recent).getByRole('link', { name: 'Ver todos' })).toHaveAttribute(
      'href',
      '/payments',
    )
    expect(
      within(recent).queryByRole('link', { name: 'Registrar ingreso' }),
    ).not.toBeInTheDocument()

    const registerLinks = screen.getAllByRole('link', { name: 'Registrar ingreso' })
    expect(registerLinks).toHaveLength(1)
    expect(registerLinks[0]).toHaveAttribute('href', '/payments?nuevo=1')
    expect(DASHBOARD_SUMMARY.projection_cents).toBe(248000)
  })

  it('muestra una raya en la proyección cuando no corresponde estimarla', async () => {
    routesMock(
      dashboardRoutes({
        'GET /api/v1/dashboard/summary': () =>
          jsonResponse({
            ...DASHBOARD_SUMMARY,
            month: '2026-11',
            projection_cents: null,
            is_current_month: false,
            elapsed_days: 30,
            days_in_month: 30,
            recent_payments: [],
          }),
      }),
    )

    renderApp('/')

    await screen.findByText('noviembre de 2026')
    await waitFor(() =>
      expect(screen.getByRole('region', { name: 'Resumen del mes' })).toBeInTheDocument(),
    )
    const summary = screen.getByRole('region', { name: 'Resumen del mes' })
    expect(within(summary).getByText('Proyección mensual')).toBeInTheDocument()
    expect(within(summary).getByText('Estimación')).toBeInTheDocument()
    expect(within(summary).getByText('—')).toBeInTheDocument()
  })

  it('muestra el estado vacío sin repetir el CTA del encabezado', async () => {
    routesMock(
      dashboardRoutes({
        'GET /api/v1/dashboard/summary': () =>
          jsonResponse({
            ...DASHBOARD_SUMMARY,
            income_cents: 0,
            payment_count: 0,
            average_daily_cents: 0,
            projection_cents: 0,
            recent_payments: [],
          }),
      }),
    )

    renderApp('/')

    const recent = await screen.findByRole('region', { name: 'Actividad reciente' })
    expect(
      within(recent).getByText('Aún no has registrado ingresos este mes.'),
    ).toBeInTheDocument()
    expect(
      within(recent).queryByRole('link', { name: 'Registrar ingreso' }),
    ).not.toBeInTheDocument()
    expect(
      within(recent).queryByRole('button', { name: 'Registrar ingreso' }),
    ).not.toBeInTheDocument()

    const registerLinks = screen.getAllByRole('link', { name: 'Registrar ingreso' })
    expect(registerLinks).toHaveLength(1)
    expect(registerLinks[0]).toHaveAttribute('href', '/payments?nuevo=1')
  })

  it('avisa cuando hay ingresos en otra moneda', async () => {
    routesMock(
      dashboardRoutes({
        'GET /api/v1/dashboard/summary': () =>
          jsonResponse({ ...DASHBOARD_SUMMARY, other_currency_count: 2 }),
      }),
    )

    renderApp('/')

    expect(
      await screen.findByText(/Tienes 2 ingresos en otra moneda que no se incluyen/),
    ).toBeInTheDocument()
  })

  it('muestra error al cargar y permite reintentar', async () => {
    let attempts = 0
    routesMock(
      dashboardRoutes({
        'GET /api/v1/dashboard/summary': () => {
          attempts += 1
          if (attempts === 1) {
            return errorResponse(500, 'internal_error', 'No se pudo cargar el resumen.')
          }
          return jsonResponse(DASHBOARD_SUMMARY)
        },
      }),
    )

    renderApp('/')

    expect(await screen.findByRole('alert')).toHaveTextContent('No se pudo cargar el resumen.')
    fireEvent.click(screen.getByRole('button', { name: 'Reintentar' }))

    expect(await screen.findByText('Ingresos del mes')).toBeInTheDocument()
    expect(attempts).toBe(2)
  })

  it('muestra el estado de carga mientras llega el resumen', async () => {
    routesMock(
      dashboardRoutes({
        'GET /api/v1/dashboard/summary': () => new Promise<Response>(() => undefined),
      }),
    )

    renderApp('/')

    expect(await screen.findByText('Cargando tu resumen…')).toBeInTheDocument()
  })
})
