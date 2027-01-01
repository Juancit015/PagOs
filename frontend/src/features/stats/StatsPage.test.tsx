import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { act, fireEvent, render, screen, waitFor, within } from '@testing-library/react'
import type { ReactNode } from 'react'
import { MemoryRouter } from 'react-router-dom'
import { afterEach, describe, expect, it, vi } from 'vitest'

import { formatMoney } from '../../shared/format'
import type { Category, Payment, StatsGranularity } from '../../shared/types'
import {
  CATEGORIES,
  EMPTY_STATS_OVERVIEW,
  PAYMENT_ONE,
  PAYMENTS_RESPONSE,
  STATS_OVERVIEW,
  errorResponse,
  jsonResponse,
  renderApp,
  routesMock,
  statsRoutes,
  type MockRequest,
} from '../../test/apiMock'
import { AuthProvider } from '../auth/AuthProvider'
import PaymentsPage from '../payments/PaymentsPage'
import StatsPage from './StatsPage'

vi.mock('recharts', () => ({
  ResponsiveContainer: ({ children }: { children?: ReactNode }) => <div>{children}</div>,
  BarChart: ({ children }: { children?: ReactNode }) => (
    <div data-testid="recharts-chart">{children}</div>
  ),
  Bar: ({ dataKey }: { dataKey?: string }) => (
    <div data-testid="recharts-bar" data-datakey={dataKey} />
  ),
  CartesianGrid: () => null,
  XAxis: () => null,
  YAxis: () => null,
  Tooltip: () => null,
}))

afterEach(() => {
  vi.useRealTimers()
  vi.unstubAllGlobals()
  window.localStorage.clear()
})

function money(cents: number, currency = 'USD'): string {
  return formatMoney(cents, currency).replace(/\u00a0/g, ' ')
}

function statsRequests(): URL[] {
  return vi
    .mocked(fetch)
    .mock.calls.map(([input]) =>
      typeof input === 'string' ? input : input instanceof URL ? input.toString() : input.url,
    )
    .filter((url) => new URL(url, 'http://localhost').pathname === '/api/v1/stats/overview')
    .map((url) => new URL(url, 'http://localhost'))
}

function renderStatsWithPayments() {
  const queryClient = new QueryClient({
    defaultOptions: {
      queries: { retry: false, gcTime: 60_000 },
      mutations: { retry: false },
    },
  })
  return render(
    <QueryClientProvider client={queryClient}>
      <MemoryRouter initialEntries={['/payments']}>
        <AuthProvider>
          <StatsPage />
          <PaymentsPage />
        </AuthProvider>
      </MemoryRouter>
    </QueryClientProvider>,
  )
}

function paymentRow(list: HTMLElement, description: string): HTMLElement {
  const row = within(list).getByText(description).closest('li')
  if (!row) throw new Error(`No se encontró la fila de ${description}`)
  return row
}

function categoryRow(panel: HTMLElement, name: string): HTMLElement {
  const row = within(panel).getByText(name).closest('li')
  if (!row) throw new Error(`No se encontró la fila de ${name}`)
  return row
}

describe('Página de estadísticas', () => {
  it('muestra el estado de carga mientras llega el resumen', async () => {
    let resolveStats: (response: Response) => void = () => {}
    routesMock(
      statsRoutes({
        'GET /api/v1/stats/overview': () =>
          new Promise<Response>((resolve) => {
            resolveStats = resolve
          }),
      }),
    )

    renderApp('/stats')

    expect(await screen.findByText('Cargando estadísticas…')).toBeInTheDocument()
    await act(async () => {
      resolveStats(jsonResponse(STATS_OVERVIEW))
    })
    expect(
      await screen.findByRole('region', { name: 'Totales del periodo' }),
    ).toBeInTheDocument()
  })

  it('carga el mes actual con granularidad diaria y muestra totales, mejores periodos, gráfico, tabla y desglose', async () => {
    vi.useFakeTimers({ toFake: ['Date'] })
    vi.setSystemTime(new Date('2026-12-28T15:00:00Z'))
    routesMock(statsRoutes())

    renderApp('/stats')

    expect(
      await screen.findByRole('heading', { name: 'Estadísticas' }),
    ).toBeInTheDocument()
    expect(screen.getByText('Periodo: 01/12/2026 – 31/12/2026')).toBeInTheDocument()

    const initialRequest = statsRequests().at(-1)
    expect(initialRequest?.searchParams.get('from')).toBe('2026-12-01')
    expect(initialRequest?.searchParams.get('to')).toBe('2026-12-31')
    expect(initialRequest?.searchParams.get('granularity')).toBe('day')

    const totals = await screen.findByRole('region', { name: 'Totales del periodo' })
    expect(within(totals).getByText(money(200000))).toBeInTheDocument()
    expect(within(totals).getByText(money(7143))).toBeInTheDocument()
    expect(within(totals).getByText('Pagos registrados')).toBeInTheDocument()
    expect(within(totals).getByText('10')).toBeInTheDocument()
    expect(within(totals).getByText('Durante 28 días')).toBeInTheDocument()

    const best = screen.getByRole('region', { name: 'Mejores periodos' })
    expect(within(best).getByText(money(50000))).toBeInTheDocument()
    expect(within(best).getByText(/15\/12\/2026 · 2 pagos/)).toBeInTheDocument()
    expect(
      within(best).getByText(/14\/12\/2026 – 20\/12\/2026 · Semana ISO 51 de 2026 · 3 pagos/),
    ).toBeInTheDocument()
    expect(within(best).getByText(/diciembre de 2026 · 10 pagos/)).toBeInTheDocument()

    const comparison = screen.getByRole('region', {
      name: 'Comparación con el periodo anterior',
    })
    expect(within(comparison).getByText('03/11/2026 – 03/12/2026')).toBeInTheDocument()
    expect(within(comparison).getByText(money(160000))).toBeInTheDocument()
    expect(within(comparison).getByText(`+${money(40000)}`)).toBeInTheDocument()
    expect(within(comparison).getByText('+25.00 %')).toBeInTheDocument()

    const series = screen.getByRole('region', { name: 'Serie temporal' })
    const chart = within(series).getByRole('img', { name: 'Gráfico de ingresos por día' })
    expect(within(chart).getByTestId('recharts-chart')).toBeInTheDocument()
    expect(within(chart).getByTestId('recharts-bar')).toHaveAttribute('data-datakey', 'income')

    fireEvent.click(within(series).getByText('Ver datos de la serie'))
    const seriesTable = within(series).getByRole('table')
    expect(within(seriesTable).getAllByRole('row')).toHaveLength(4)
    const seriesRow = within(seriesTable).getByRole('row', { name: /15\/12\/2026/ })
    expect(within(seriesRow).getByText(money(50000))).toBeInTheDocument()
    expect(within(seriesRow).getByText('2')).toBeInTheDocument()
    expect(within(seriesTable).getByText('01/12/2026')).toBeInTheDocument()
    expect(within(seriesTable).getByText('31/12/2026')).toBeInTheDocument()

    const breakdown = screen.getByRole('region', { name: 'Desglose por categoría' })
    const categoryTable = within(breakdown).getByRole('table')
    expect(within(categoryTable).getByText(money(150000))).toBeInTheDocument()
    expect(within(categoryTable).getByText('75.00 %')).toBeInTheDocument()
    expect(within(categoryTable).getByText('Sin categoría')).toBeInTheDocument()
    expect(within(categoryTable).getByText('25.00 %')).toBeInTheDocument()
    expect(within(categoryTable).getByText(money(50000))).toBeInTheDocument()
  })

  it('cambia entre periodos usando la zona horaria del perfil y cambia la granularidad', async () => {
    // 2026-01-01 02:00 UTC: en America/Lima todavía es 31 de diciembre de 2025.
    vi.useFakeTimers({ toFake: ['Date'] })
    vi.setSystemTime(new Date('2026-01-01T02:00:00Z'))
    routesMock(
      statsRoutes({
        'GET /api/v1/stats/overview': (request: MockRequest) =>
          jsonResponse({
            ...STATS_OVERVIEW,
            granularity: (request.url.searchParams.get('granularity') ??
              'day') as StatsGranularity,
          }),
      }),
    )

    renderApp('/stats')
    await screen.findByRole('region', { name: 'Totales del periodo' })

    let last = statsRequests().at(-1)
    expect(last?.searchParams.get('from')).toBe('2025-12-01')
    expect(last?.searchParams.get('to')).toBe('2025-12-31')
    expect(screen.getByRole('button', { name: 'Este mes' })).toHaveAttribute(
      'aria-pressed',
      'true',
    )

    fireEvent.click(screen.getByRole('button', { name: 'Mes pasado' }))
    await waitFor(() => {
      last = statsRequests().at(-1)
      expect(last?.searchParams.get('from')).toBe('2025-11-01')
      expect(last?.searchParams.get('to')).toBe('2025-11-30')
    })
    expect(screen.getByRole('button', { name: 'Mes pasado' })).toHaveAttribute(
      'aria-pressed',
      'true',
    )

    fireEvent.click(screen.getByRole('button', { name: 'Últimos 30 días' }))
    await waitFor(() => {
      last = statsRequests().at(-1)
      expect(last?.searchParams.get('from')).toBe('2025-12-02')
      expect(last?.searchParams.get('to')).toBe('2025-12-31')
    })

    fireEvent.click(screen.getByRole('button', { name: 'Este año' }))
    await waitFor(() => {
      last = statsRequests().at(-1)
      expect(last?.searchParams.get('from')).toBe('2025-01-01')
      expect(last?.searchParams.get('to')).toBe('2025-12-31')
    })

    fireEvent.click(screen.getByRole('button', { name: 'Semana' }))
    await waitFor(() => {
      last = statsRequests().at(-1)
      expect(last?.searchParams.get('granularity')).toBe('week')
    })
    expect(screen.getByRole('button', { name: 'Semana' })).toHaveAttribute(
      'aria-pressed',
      'true',
    )
    expect(
      await screen.findByRole('img', { name: 'Gráfico de ingresos por semana' }),
    ).toBeInTheDocument()

    fireEvent.click(screen.getByRole('button', { name: 'Mes' }))
    await waitFor(() => {
      last = statsRequests().at(-1)
      expect(last?.searchParams.get('granularity')).toBe('month')
    })
    expect(
      await screen.findByRole('img', { name: 'Gráfico de ingresos por mes' }),
    ).toBeInTheDocument()

    fireEvent.click(screen.getByRole('button', { name: 'Día' }))
    await waitFor(() => {
      last = statsRequests().at(-1)
      expect(last?.searchParams.get('granularity')).toBe('day')
    })
  })

  it('valida el rango personalizado en cliente y aplica un rango válido', async () => {
    vi.useFakeTimers({ toFake: ['Date'] })
    vi.setSystemTime(new Date('2026-12-28T15:00:00Z'))
    routesMock(statsRoutes())

    renderApp('/stats')
    await screen.findByRole('region', { name: 'Totales del periodo' })

    fireEvent.click(screen.getByRole('button', { name: 'Personalizado' }))
    const customForm = screen.getByRole('form', { name: 'Periodo personalizado' })
    expect(within(customForm).getByLabelText('Desde')).toHaveValue('2026-12-01')
    expect(within(customForm).getByLabelText('Hasta')).toHaveValue('2026-12-31')

    const requestsBefore = statsRequests().length
    fireEvent.change(within(customForm).getByLabelText('Desde'), {
      target: { value: '2026-12-31' },
    })
    fireEvent.change(within(customForm).getByLabelText('Hasta'), {
      target: { value: '2026-12-01' },
    })
    fireEvent.click(within(customForm).getByRole('button', { name: 'Aplicar periodo' }))
    expect(
      await within(customForm).findByText(
        'La fecha «Desde» no puede ser posterior a «Hasta».',
      ),
    ).toBeInTheDocument()
    expect(statsRequests()).toHaveLength(requestsBefore)

    fireEvent.change(within(customForm).getByLabelText('Desde'), {
      target: { value: '2024-01-01' },
    })
    fireEvent.change(within(customForm).getByLabelText('Hasta'), {
      target: { value: '2025-01-01' },
    })
    fireEvent.click(within(customForm).getByRole('button', { name: 'Aplicar periodo' }))
    expect(
      await within(customForm).findByText('El rango máximo es de 366 días.'),
    ).toBeInTheDocument()
    expect(statsRequests()).toHaveLength(requestsBefore)

    fireEvent.change(within(customForm).getByLabelText('Hasta'), {
      target: { value: '2024-12-31' },
    })
    fireEvent.click(within(customForm).getByRole('button', { name: 'Aplicar periodo' }))

    await waitFor(() => {
      const last = statsRequests().at(-1)
      expect(last?.searchParams.get('from')).toBe('2024-01-01')
      expect(last?.searchParams.get('to')).toBe('2024-12-31')
    })
    expect(screen.getByText('Periodo: 01/01/2024 – 31/12/2024')).toBeInTheDocument()
    expect(within(customForm).queryByRole('alert')).not.toBeInTheDocument()
  })

  it('muestra el estado vacío con totales en 0, Sin ingresos y sin gráfico ni desglose', async () => {
    vi.useFakeTimers({ toFake: ['Date'] })
    vi.setSystemTime(new Date('2026-12-28T15:00:00Z'))
    routesMock(
      statsRoutes({
        'GET /api/v1/stats/overview': () => jsonResponse(EMPTY_STATS_OVERVIEW),
      }),
    )

    renderApp('/stats')

    expect(await screen.findByText('No hay ingresos en este periodo.')).toBeInTheDocument()

    const totals = screen.getByRole('region', { name: 'Totales del periodo' })
    expect(within(totals).getAllByText(money(0))).toHaveLength(2)
    expect(within(totals).getByText('0')).toBeInTheDocument()

    const best = screen.getByRole('region', { name: 'Mejores periodos' })
    expect(within(best).getAllByText('Sin ingresos')).toHaveLength(3)

    const comparison = screen.getByRole('region', {
      name: 'Comparación con el periodo anterior',
    })
    expect(within(comparison).getByText('Sin base de comparación')).toBeInTheDocument()

    const series = screen.getByRole('region', { name: 'Serie temporal' })
    expect(
      within(series).getByText('Sin datos para graficar en este periodo.'),
    ).toBeInTheDocument()
    expect(
      within(series).queryByRole('img', { name: /Gráfico de ingresos/ }),
    ).not.toBeInTheDocument()
    expect(within(series).queryByText('Ver datos de la serie')).not.toBeInTheDocument()

    const breakdown = screen.getByRole('region', { name: 'Desglose por categoría' })
    expect(
      within(breakdown).getByText('Sin ingresos por categoría en este periodo.'),
    ).toBeInTheDocument()
    expect(within(breakdown).queryByRole('table')).not.toBeInTheDocument()
  })

  it('avisa cuando hay ingresos en otra moneda', async () => {
    vi.useFakeTimers({ toFake: ['Date'] })
    vi.setSystemTime(new Date('2026-12-28T15:00:00Z'))
    routesMock(
      statsRoutes({
        'GET /api/v1/stats/overview': () =>
          jsonResponse({ ...STATS_OVERVIEW, other_currency_count: 2 }),
      }),
    )

    renderApp('/stats')

    expect(
      await screen.findByText(
        /Tienes 2 ingresos en otra moneda que no se incluyen en estas estadísticas/,
      ),
    ).toBeInTheDocument()
  })

  it('muestra error al cargar y permite reintentar', async () => {
    vi.useFakeTimers({ toFake: ['Date'] })
    vi.setSystemTime(new Date('2026-12-28T15:00:00Z'))
    let attempts = 0
    routesMock(
      statsRoutes({
        'GET /api/v1/stats/overview': () => {
          attempts += 1
          if (attempts === 1) {
            return errorResponse(
              500,
              'internal_error',
              'No se pudieron cargar las estadísticas. Inténtalo de nuevo.',
            )
          }
          return jsonResponse(STATS_OVERVIEW)
        },
      }),
    )

    renderApp('/stats')

    expect(await screen.findByRole('alert')).toHaveTextContent(
      'No se pudieron cargar las estadísticas. Inténtalo de nuevo.',
    )
    fireEvent.click(screen.getByRole('button', { name: 'Reintentar' }))

    expect(
      await screen.findByRole('region', { name: 'Totales del periodo' }),
    ).toBeInTheDocument()
    expect(attempts).toBe(2)
  })

  it('vuelve a consultar estadísticas al crear, editar y eliminar ingresos', async () => {
    vi.useFakeTimers({ toFake: ['Date'] })
    vi.setSystemTime(new Date('2026-12-28T15:00:00Z'))
    const createdId = 'c0000000-0000-4000-8000-000000000101'
    let payments: Payment[] = [PAYMENT_ONE]
    routesMock({
      ...statsRoutes(),
      'GET /api/v1/payments': () =>
        jsonResponse({ ...PAYMENTS_RESPONSE, items: payments, total: payments.length }),
      'GET /api/v1/categories': (request: MockRequest) => {
        const includeInactive = request.url.searchParams.get('include_inactive') === 'true'
        return jsonResponse({
          items: includeInactive
            ? CATEGORIES
            : CATEGORIES.filter((category) => category.is_system || category.is_active),
        })
      },
      'POST /api/v1/payments': (request: MockRequest) => {
        const body = request.body as {
          amount_cents: number
          paid_on: string
          description: string | null
          category_id: string | null
        }
        const created: Payment = {
          id: createdId,
          amount_cents: body.amount_cents,
          currency_code: 'USD',
          paid_on: body.paid_on,
          description: body.description,
          category: null,
          source: 'manual',
          created_at: '2026-12-28T15:00:00Z',
          updated_at: '2026-12-28T15:00:00Z',
        }
        payments = [created, ...payments]
        return jsonResponse(created, 201)
      },
      [`PATCH /api/v1/payments/${createdId}`]: (request: MockRequest) => {
        const body = request.body as {
          amount_cents: number
          paid_on: string
          description: string | null
          category_id: string | null
        }
        const existing = payments.find((payment) => payment.id === createdId)
        if (!existing) throw new Error('Ingreso no encontrado en el mock')
        const updated: Payment = {
          ...existing,
          amount_cents: body.amount_cents,
          paid_on: body.paid_on,
          description: body.description,
          category: body.category_id ? existing.category : null,
          updated_at: '2026-12-28T16:00:00Z',
        }
        payments = payments.map((payment) => (payment.id === createdId ? updated : payment))
        return jsonResponse(updated)
      },
      [`DELETE /api/v1/payments/${createdId}`]: () => {
        payments = payments.filter((payment) => payment.id !== createdId)
        return new Response(null, { status: 204 })
      },
    })

    renderStatsWithPayments()

    await screen.findByRole('region', { name: 'Totales del periodo' })
    const list = await screen.findByRole('region', { name: 'Listado de ingresos' })
    expect(await within(list).findByText('Jornal de obra')).toBeInTheDocument()
    await waitFor(() => expect(statsRequests().length).toBeGreaterThan(0))
    const baseline = statsRequests().length

    fireEvent.click(screen.getByRole('button', { name: 'Registrar ingreso' }))
    const createForm = await screen.findByRole('region', { name: 'Nuevo ingreso' })
    fireEvent.change(within(createForm).getByLabelText(/Monto/), {
      target: { value: '10.00' },
    })
    fireEvent.change(within(createForm).getByLabelText(/Descripción/), {
      target: { value: 'Nuevo cobro' },
    })
    fireEvent.click(within(createForm).getByRole('button', { name: 'Guardar ingreso' }))
    expect(await screen.findByText('Ingreso registrado.')).toBeInTheDocument()
    expect(await within(list).findByText('Nuevo cobro')).toBeInTheDocument()
    await waitFor(() => expect(statsRequests()).toHaveLength(baseline + 1))

    fireEvent.click(
      within(paymentRow(list, 'Nuevo cobro')).getByRole('button', { name: 'Editar' }),
    )
    const editForm = await screen.findByRole('region', { name: 'Editar ingreso' })
    fireEvent.change(within(editForm).getByLabelText(/Monto/), {
      target: { value: '12.00' },
    })
    fireEvent.click(within(editForm).getByRole('button', { name: 'Guardar cambios' }))
    expect(await screen.findByText('Ingreso actualizado.')).toBeInTheDocument()
    await waitFor(() => expect(statsRequests()).toHaveLength(baseline + 2))

    fireEvent.click(
      within(paymentRow(list, 'Nuevo cobro')).getByRole('button', { name: 'Eliminar' }),
    )
    fireEvent.click(
      within(screen.getByRole('dialog', { name: '¿Eliminar este ingreso?' })).getByRole(
        'button',
        { name: 'Sí, eliminar' },
      ),
    )
    expect(await screen.findByText('Ingreso eliminado.')).toBeInTheDocument()
    await waitFor(() => expect(statsRequests()).toHaveLength(baseline + 3))
  })

  it('vuelve a consultar estadísticas al crear, renombrar y eliminar categorías', async () => {
    vi.useFakeTimers({ toFake: ['Date'] })
    vi.setSystemTime(new Date('2026-12-28T15:00:00Z'))
    const createdId = 'b0000000-0000-5000-8000-000000000101'
    let categories: Category[] = [...CATEGORIES]
    routesMock({
      ...statsRoutes(),
      'GET /api/v1/payments': () => jsonResponse(PAYMENTS_RESPONSE),
      'GET /api/v1/categories': (request: MockRequest) => {
        const includeInactive = request.url.searchParams.get('include_inactive') === 'true'
        return jsonResponse({
          items: includeInactive
            ? categories
            : categories.filter((category) => category.is_system || category.is_active),
        })
      },
      'POST /api/v1/categories': (request: MockRequest) => {
        const body = request.body as { name: string }
        const created: Category = {
          id: createdId,
          name: body.name,
          is_system: false,
          is_active: true,
          payment_count: 0,
          created_at: '2026-12-28T15:00:00Z',
          updated_at: '2026-12-28T15:00:00Z',
        }
        categories = [...categories, created]
        return jsonResponse(created, 201)
      },
      [`PATCH /api/v1/categories/${createdId}`]: (request: MockRequest) => {
        const body = request.body as { name: string }
        const existing = categories.find((category) => category.id === createdId)
        if (!existing) throw new Error('Categoría no encontrada en el mock')
        const updated: Category = {
          ...existing,
          name: body.name,
          updated_at: '2026-12-28T16:00:00Z',
        }
        categories = categories.map((category) =>
          category.id === createdId ? updated : category,
        )
        return jsonResponse(updated)
      },
      [`DELETE /api/v1/categories/${createdId}`]: () => {
        categories = categories.filter((category) => category.id !== createdId)
        return new Response(null, { status: 204 })
      },
    })

    renderStatsWithPayments()

    await screen.findByRole('region', { name: 'Totales del periodo' })
    await screen.findByText('Jornal de obra')
    await waitFor(() => expect(statsRequests().length).toBeGreaterThan(0))
    const baseline = statsRequests().length

    fireEvent.click(screen.getByRole('button', { name: 'Categorías' }))
    const panel = await screen.findByRole('region', { name: 'Categorías' })
    await within(panel).findByText('Alquiler de equipo')

    fireEvent.change(within(panel).getByLabelText('Nueva categoría'), {
      target: { value: 'Temporal' },
    })
    fireEvent.click(within(panel).getByRole('button', { name: 'Crear categoría' }))
    expect(
      await within(panel).findByText('Categoría «Temporal» creada.'),
    ).toBeInTheDocument()
    expect(await within(panel).findByText('Temporal')).toBeInTheDocument()
    await waitFor(() => expect(statsRequests()).toHaveLength(baseline + 1))

    fireEvent.click(
      within(categoryRow(panel, 'Temporal')).getByRole('button', { name: 'Renombrar' }),
    )
    fireEvent.change(within(panel).getByLabelText('Nuevo nombre para Temporal'), {
      target: { value: 'Temporal 2' },
    })
    fireEvent.click(within(panel).getByRole('button', { name: 'Guardar' }))
    expect(
      await within(panel).findByText('Categoría renombrada a «Temporal 2».'),
    ).toBeInTheDocument()
    expect(await within(panel).findByText('Temporal 2')).toBeInTheDocument()
    await waitFor(() => expect(statsRequests()).toHaveLength(baseline + 2))

    fireEvent.click(
      within(categoryRow(panel, 'Temporal 2')).getByRole('button', { name: 'Eliminar' }),
    )
    fireEvent.click(
      within(categoryRow(panel, 'Temporal 2')).getByRole('button', { name: 'Sí, eliminar' }),
    )
    expect(
      await within(panel).findByText('Categoría «Temporal 2» eliminada.'),
    ).toBeInTheDocument()
    await waitFor(() => expect(statsRequests()).toHaveLength(baseline + 3))
  })
})
