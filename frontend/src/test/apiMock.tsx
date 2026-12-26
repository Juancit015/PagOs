import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { render } from '@testing-library/react'
import { MemoryRouter } from 'react-router-dom'
import { vi } from 'vitest'

import { AppRoutes } from '../app/router'
import { AuthProvider } from '../features/auth/AuthProvider'
import type { Me, Profile } from '../shared/types'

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

export function renderApp(initialPath = '/') {
  const queryClient = new QueryClient({
    defaultOptions: {
      queries: { retry: false, gcTime: 0 },
      mutations: { retry: false },
    },
  })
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
  currency_code: 'PEN',
  timezone: 'America/Lima',
  locale: 'es',
  has_avatar: false,
  updated_at: '2026-12-26T12:00:00Z',
}

export const ANA_USER: Me = {
  id: '11111111-1111-4111-8111-111111111111',
  email: 'ana@example.com',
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
