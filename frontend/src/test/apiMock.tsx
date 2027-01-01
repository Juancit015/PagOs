import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { render } from '@testing-library/react'
import { MemoryRouter } from 'react-router-dom'
import { vi } from 'vitest'

import { AppRoutes } from '../app/router'
import { AuthProvider } from '../features/auth/AuthProvider'
import type {
  Category,
  DashboardSummary,
  Me,
  Payment,
  PaymentListResponse,
  Profile,
  StatsOverview,
} from '../shared/types'

export interface MockRequest {
  method: string
  path: string
  body: unknown
  init: RequestInit | undefined
  url: URL
}

export type MockHandler = (request: MockRequest) => Response | Promise<Response>

export function jsonResponse(body: unknown, status = 200): Response {
  return new Response(JSON.stringify(body), {
    status,
    headers: { 'Content-Type': 'application/json' },
  })
}

export function errorResponse(status: number, code: string, message: string): Response {
  return jsonResponse({ code, message }, status)
}

export function routesMock(routes: Record<string, MockHandler>) {
  const fetchMock = vi.fn(async (input: RequestInfo | URL, init?: RequestInit) => {
    const rawUrl =
      typeof input === 'string' ? input : input instanceof URL ? input.toString() : input.url
    const url = new URL(rawUrl, 'http://localhost')
    const method = (init?.method ?? 'GET').toUpperCase()
    let body: unknown
    if (typeof init?.body === 'string') {
      try {
        body = JSON.parse(init.body)
      } catch {
        body = init.body
      }
    }
    const handler = routes[`${method} ${url.pathname}`]
    if (!handler) {
      return errorResponse(404, 'not_found', `Sin mock para ${method} ${url.pathname}`)
    }
    return handler({ method, path: url.pathname, body, init, url })
  })
  vi.stubGlobal('fetch', fetchMock)
  return fetchMock
}

export function createTestQueryClient() {
  return new QueryClient({
    defaultOptions: {
      queries: { retry: false, gcTime: 0 },
      mutations: { retry: false },
    },
  })
}

export function renderApp(initialPath = '/', queryClient = createTestQueryClient()) {
  return render(
    <QueryClientProvider client={queryClient}>
      <MemoryRouter initialEntries={[initialPath]}>
        <AuthProvider>
          <AppRoutes />
        </AuthProvider>
      </MemoryRouter>
    </QueryClientProvider>,
  )
}

export const ANA_PROFILE: Profile = {
  display_name: 'Ana Pérez',
  bio: null,
  occupation: 'Profesional independiente',
  occupation_custom: null,
  currency_code: 'USD',
  timezone: 'America/Lima',
  locale: 'es',
  has_avatar: false,
  updated_at: '2026-12-26T12:00:00Z',
}

export const ANA_USER: Me = {
  id: '11111111-1111-4111-8111-111111111111',
  username: 'ana',
  is_admin: true,
  profile: ANA_PROFILE,
}

export const CURRENCIES = {
  items: [
    { code: 'PEN', name: 'Sol peruano', symbol: 'S/', decimal_places: 2 },
    { code: 'USD', name: 'Dólar estadounidense', symbol: '$', decimal_places: 2 },
    { code: 'EUR', name: 'Euro', symbol: '€', decimal_places: 2 },
  ],
}

export const OCCUPATIONS = {
  items: [
    'Albañil',
    'Gasfitero',
    'Electricista',
    'Carpintero',
    'Mecánico',
    'Taxista/Transportista',
    'Mototaxista',
    'Comerciante/Emprendedor',
    'Vendedor ambulante',
    'Agricultor',
    'Pescador',
    'Estilista/Barbero',
    'Cocinero',
    'Repartidor/Delivery',
    'Profesional independiente',
    'Otro',
  ],
}

export function profileRoutes(overrides: Record<string, MockHandler> = {}) {
  return {
    'GET /api/v1/auth/me': () => jsonResponse(ANA_USER),
    'GET /api/v1/meta/currencies': () => jsonResponse(CURRENCIES),
    'GET /api/v1/meta/occupations': () => jsonResponse(OCCUPATIONS),
    ...overrides,
  }
}

export const SYSTEM_CATEGORIES: Category[] = [
  {
    id: 'a0000000-0000-5000-8000-000000000001',
    name: 'Jornal / trabajo diario',
    is_system: true,
    is_active: true,
    payment_count: 0,
    created_at: '2026-01-01T00:00:00Z',
    updated_at: '2026-01-01T00:00:00Z',
  },
  {
    id: 'a0000000-0000-5000-8000-000000000002',
    name: 'Servicios',
    is_system: true,
    is_active: true,
    payment_count: 0,
    created_at: '2026-01-01T00:00:00Z',
    updated_at: '2026-01-01T00:00:00Z',
  },
  {
    id: 'a0000000-0000-5000-8000-000000000003',
    name: 'Ventas',
    is_system: true,
    is_active: true,
    payment_count: 0,
    created_at: '2026-01-01T00:00:00Z',
    updated_at: '2026-01-01T00:00:00Z',
  },
  {
    id: 'a0000000-0000-5000-8000-000000000004',
    name: 'Propinas',
    is_system: true,
    is_active: true,
    payment_count: 0,
    created_at: '2026-01-01T00:00:00Z',
    updated_at: '2026-01-01T00:00:00Z',
  },
  {
    id: 'a0000000-0000-5000-8000-000000000005',
    name: 'Comisiones',
    is_system: true,
    is_active: true,
    payment_count: 0,
    created_at: '2026-01-01T00:00:00Z',
    updated_at: '2026-01-01T00:00:00Z',
  },
  {
    id: 'a0000000-0000-5000-8000-000000000006',
    name: 'Otros',
    is_system: true,
    is_active: true,
    payment_count: 0,
    created_at: '2026-01-01T00:00:00Z',
    updated_at: '2026-01-01T00:00:00Z',
  },
]

export const OWN_CATEGORIES: Category[] = [
  {
    id: 'b0000000-0000-5000-8000-000000000001',
    name: 'Alquiler de equipo',
    is_system: false,
    is_active: true,
    payment_count: 2,
    created_at: '2026-02-01T00:00:00Z',
    updated_at: '2026-02-01T00:00:00Z',
  },
  {
    id: 'b0000000-0000-5000-8000-000000000002',
    name: 'Cursos',
    is_system: false,
    is_active: false,
    payment_count: 1,
    created_at: '2026-03-01T00:00:00Z',
    updated_at: '2026-03-01T00:00:00Z',
  },
]

export const CATEGORIES: Category[] = [...SYSTEM_CATEGORIES, ...OWN_CATEGORIES]

export const JORNAL_CATEGORY: Category = SYSTEM_CATEGORIES[0]

export const PAYMENT_ONE: Payment = {
  id: 'c0000000-0000-4000-8000-000000000001',
  amount_cents: 12500,
  currency_code: 'USD',
  paid_on: '2026-12-20',
  description: 'Jornal de obra',
  category: {
    id: JORNAL_CATEGORY.id,
    name: JORNAL_CATEGORY.name,
    is_active: true,
  },
  source: 'manual',
  created_at: '2026-12-20T15:00:00Z',
  updated_at: '2026-12-20T15:00:00Z',
}

export const PAYMENT_TWO: Payment = {
  id: 'c0000000-0000-4000-8000-000000000002',
  amount_cents: 7500,
  currency_code: 'USD',
  paid_on: '2026-12-18',
  description: null,
  category: {
    id: 'a0000000-0000-5000-8000-000000000002',
    name: 'Servicios',
    is_active: true,
  },
  source: 'manual',
  created_at: '2026-12-18T14:00:00Z',
  updated_at: '2026-12-18T14:00:00Z',
}

export const PAYMENTS_RESPONSE: PaymentListResponse = {
  items: [PAYMENT_ONE, PAYMENT_TWO],
  total: 2,
  limit: 20,
  offset: 0,
  currency_code: 'USD',
  other_currency_count: 0,
}

export const DASHBOARD_SUMMARY: DashboardSummary = {
  month: '2026-12',
  currency_code: 'USD',
  income_cents: 200000,
  payment_count: 2,
  elapsed_days: 25,
  days_in_month: 31,
  average_daily_cents: 8000,
  projection_cents: 248000,
  is_current_month: true,
  recent_payments: [PAYMENT_ONE, PAYMENT_TWO],
  other_currency_count: 0,
}

export function dashboardRoutes(overrides: Record<string, MockHandler> = {}) {
  return {
    'GET /api/v1/auth/me': () => jsonResponse(ANA_USER),
    'GET /api/v1/dashboard/summary': () => jsonResponse(DASHBOARD_SUMMARY),
    ...overrides,
  }
}

export function paymentsRoutes(overrides: Record<string, MockHandler> = {}) {
  return {
    'GET /api/v1/auth/me': () => jsonResponse(ANA_USER),
    'GET /api/v1/categories': (request: MockRequest) => {
      const includeInactive = request.url.searchParams.get('include_inactive') === 'true'
      return jsonResponse({
        items: includeInactive
          ? CATEGORIES
          : CATEGORIES.filter((category) => category.is_system || category.is_active),
      })
    },
    'GET /api/v1/payments': () => jsonResponse(PAYMENTS_RESPONSE),
    ...overrides,
  }
}

export const STATS_OVERVIEW: StatsOverview = {
  from: '2026-12-01',
  to: '2026-12-31',
  granularity: 'day',
  currency_code: 'USD',
  income_cents: 200000,
  payment_count: 10,
  elapsed_days: 28,
  average_daily_cents: 7143,
  best_day: {
    date: '2026-12-15',
    income_cents: 50000,
    payment_count: 2,
  },
  best_week: {
    iso_year: 2026,
    iso_week: 51,
    start: '2026-12-14',
    end: '2026-12-20',
    income_cents: 70000,
    payment_count: 3,
  },
  best_month: {
    month: '2026-12',
    income_cents: 200000,
    payment_count: 10,
  },
  series: [
    { start: '2026-12-01', end: '2026-12-01', income_cents: 0, payment_count: 0 },
    { start: '2026-12-15', end: '2026-12-15', income_cents: 50000, payment_count: 2 },
    { start: '2026-12-31', end: '2026-12-31', income_cents: 150000, payment_count: 8 },
  ],
  categories: [
    {
      category_id: JORNAL_CATEGORY.id,
      category_name: JORNAL_CATEGORY.name,
      income_cents: 150000,
      payment_count: 7,
      percentage_hundredths: 7500,
    },
    {
      category_id: null,
      category_name: 'Sin categoría',
      income_cents: 50000,
      payment_count: 3,
      percentage_hundredths: 2500,
    },
  ],
  comparison: {
    from: '2026-11-03',
    to: '2026-12-03',
    income_cents: 160000,
    payment_count: 8,
    difference_cents: 40000,
    percentage_hundredths: 2500,
  },
  other_currency_count: 0,
}

export const EMPTY_STATS_OVERVIEW: StatsOverview = {
  from: '2026-12-01',
  to: '2026-12-31',
  granularity: 'day',
  currency_code: 'USD',
  income_cents: 0,
  payment_count: 0,
  elapsed_days: 28,
  average_daily_cents: 0,
  best_day: null,
  best_week: null,
  best_month: null,
  series: [],
  categories: [],
  comparison: {
    from: '2026-11-03',
    to: '2026-12-03',
    income_cents: 0,
    payment_count: 0,
    difference_cents: 0,
    percentage_hundredths: null,
  },
  other_currency_count: 0,
}

export function statsRoutes(overrides: Record<string, MockHandler> = {}) {
  return {
    'GET /api/v1/auth/me': () => jsonResponse(ANA_USER),
    'GET /api/v1/stats/overview': () => jsonResponse(STATS_OVERVIEW),
    ...overrides,
  }
}
