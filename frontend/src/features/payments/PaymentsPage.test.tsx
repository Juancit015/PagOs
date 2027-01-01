import { fireEvent, screen, waitFor, within } from '@testing-library/react'
import { afterEach, describe, expect, it, vi } from 'vitest'

import type { Payment, PaymentListResponse } from '../../shared/types'
import {
  JORNAL_CATEGORY,
  OWN_CATEGORIES,
  PAYMENT_ONE,
  errorResponse,
  jsonResponse,
  paymentsRoutes,
  renderApp,
  routesMock,
  type MockRequest,
} from '../../test/apiMock'
import { chooseSelectOption, openSelectMenu } from '../../test/selectMenu'

afterEach(() => {
  vi.useRealTimers()
  vi.unstubAllGlobals()
  window.localStorage.clear()
})

function paymentList(
  items: Payment[],
  overrides: Partial<PaymentListResponse> = {},
): PaymentListResponse {
  return {
    items,
    total: items.length,
    limit: 20,
    offset: 0,
    currency_code: 'USD',
    other_currency_count: 0,
    ...overrides,
  }
}

function findRequest(path: string, method: string) {
  return vi.mocked(fetch).mock.calls.find(([input, init]) => {
    const url = typeof input === 'string' ? input : input instanceof URL ? input.toString() : input.url
    const pathname = new URL(url, 'http://localhost').pathname
    return pathname === path && (init?.method ?? 'GET').toUpperCase() === method
  })
}

function paymentListRequests(): URL[] {
  return vi
    .mocked(fetch)
    .mock.calls.map(([input]) =>
      typeof input === 'string' ? input : input instanceof URL ? input.toString() : input.url,
    )
    .filter((url) => new URL(url, 'http://localhost').pathname === '/api/v1/payments')
    .map((url) => new URL(url, 'http://localhost'))
}

describe('Página de ingresos', () => {
  it('abre el formulario con ?nuevo=1, usa la fecha local del perfil y envía amount_cents', async () => {
    vi.useFakeTimers({ toFake: ['Date'] })
    vi.setSystemTime(new Date('2026-01-01T02:00:00Z'))

    let current: Payment[] = []
    let posted: unknown
    routesMock(
      paymentsRoutes({
        'GET /api/v1/payments': () => jsonResponse(paymentList(current)),
        'POST /api/v1/payments': (request: MockRequest) => {
          posted = request.body
          const body = request.body as {
            amount_cents: number
            paid_on: string
            description: string | null
            category_id: string | null
          }
          const created: Payment = {
            id: 'd0000000-0000-4000-8000-000000000001',
            amount_cents: body.amount_cents,
            currency_code: 'USD',
            paid_on: body.paid_on,
            description: body.description,
            category: body.category_id
              ? { id: JORNAL_CATEGORY.id, name: JORNAL_CATEGORY.name, is_active: true }
              : null,
            source: 'manual',
            created_at: '2026-01-01T02:00:00Z',
            updated_at: '2026-01-01T02:00:00Z',
          }
          current = [created]
          return jsonResponse(created, 201)
        },
      }),
    )

    renderApp('/payments?nuevo=1')

    const form = await screen.findByRole('region', { name: 'Nuevo ingreso' })
    expect(screen.getByLabelText('Fecha')).toHaveValue('2025-12-31')
    expect(screen.getByLabelText('Fecha')).toHaveAttribute('max', '2025-12-31')

    fireEvent.change(screen.getByLabelText(/Monto/), { target: { value: '25,50' } })
    fireEvent.change(screen.getByLabelText(/Descripción/), {
      target: { value: '  Jornal diario  ' },
    })
    await waitFor(() =>
      expect(within(form).getByRole('combobox', { name: 'Categoría' })).toBeEnabled(),
    )
    chooseSelectOption(
      within(form).getByRole('combobox', { name: 'Categoría' }),
      JORNAL_CATEGORY.name,
    )
    fireEvent.click(within(form).getByRole('button', { name: 'Guardar ingreso' }))

    await waitFor(() =>
      expect(posted).toEqual({
        amount_cents: 2550,
        paid_on: '2025-12-31',
        description: 'Jornal diario',
        category_id: JORNAL_CATEGORY.id,
      }),
    )
    expect(await screen.findByText('Ingreso registrado.')).toBeInTheDocument()
    expect(await screen.findByText('Jornal diario')).toBeInTheDocument()
    expect(screen.queryByRole('region', { name: 'Nuevo ingreso' })).not.toBeInTheDocument()
    expect(findRequest('/api/v1/payments', 'GET')).toBeTruthy()
  })

  it('valida monto, fecha y descripción antes de enviar', async () => {
    routesMock(paymentsRoutes())

    renderApp('/payments')

    await screen.findByRole('heading', { name: 'Ingresos' })
    fireEvent.click(screen.getByRole('button', { name: 'Registrar ingreso' }))
    const form = await screen.findByRole('region', { name: 'Nuevo ingreso' })

    fireEvent.change(screen.getByLabelText(/Monto/), { target: { value: '12.345' } })
    fireEvent.change(screen.getByLabelText('Fecha'), { target: { value: '' } })
    fireEvent.change(screen.getByLabelText(/Descripción/), {
      target: { value: 'a'.repeat(201) },
    })
    fireEvent.click(within(form).getByRole('button', { name: 'Guardar ingreso' }))

    expect(
      await screen.findByText('Ingresa un monto válido mayor que 0 (máximo 2 decimales).'),
    ).toBeInTheDocument()
    expect(screen.getByText('Elige la fecha.')).toBeInTheDocument()
    expect(
      screen.getByText('La descripción no puede superar 200 caracteres.'),
    ).toBeInTheDocument()
    expect(findRequest('/api/v1/payments', 'POST')).toBeUndefined()

    fireEvent.change(screen.getByLabelText(/Monto/), { target: { value: '10.00' } })
    fireEvent.change(screen.getByLabelText('Fecha'), { target: { value: '2099-01-01' } })
    fireEvent.change(screen.getByLabelText(/Descripción/), { target: { value: 'Cobro' } })
    fireEvent.click(within(form).getByRole('button', { name: 'Guardar ingreso' }))

    expect(await screen.findByText('La fecha no puede ser posterior a hoy.')).toBeInTheDocument()
    expect(findRequest('/api/v1/payments', 'POST')).toBeUndefined()
  })

  it('edita un ingreso con PATCH y conserva una categoría inactiva', async () => {
    const inactiveCategory = OWN_CATEGORIES[1]
    const inactivePayment: Payment = {
      ...PAYMENT_ONE,
      id: 'd0000000-0000-4000-8000-000000000009',
      description: 'Curso de albañilería',
      category: {
        id: inactiveCategory.id,
        name: inactiveCategory.name,
        is_active: false,
      },
    }
    let current: Payment[] = [inactivePayment]
    let patched: unknown
    let patchPath = ''
    routesMock(
      paymentsRoutes({
        'GET /api/v1/payments': () => jsonResponse(paymentList(current)),
        'PATCH /api/v1/payments/d0000000-0000-4000-8000-000000000009': (
          request: MockRequest,
        ) => {
          patched = request.body
          patchPath = request.path
          const body = request.body as {
            amount_cents: number
            paid_on: string
            description: string | null
            category_id: string | null
          }
          const updated: Payment = {
            ...inactivePayment,
            amount_cents: body.amount_cents,
            paid_on: body.paid_on,
            description: body.description,
            category: inactivePayment.category,
          }
          current = [updated]
          return jsonResponse(updated)
        },
      }),
    )
    current = [inactivePayment]

    renderApp('/payments')

    expect(await screen.findByText('Curso de albañilería')).toBeInTheDocument()
    fireEvent.click(screen.getByRole('button', { name: 'Editar' }))

    const form = await screen.findByRole('region', { name: 'Editar ingreso' })
    expect(within(form).getByLabelText(/Monto/)).toHaveValue('125.00')
    expect(within(form).getByLabelText('Fecha')).toHaveValue('2026-12-20')
    expect(within(form).getByLabelText(/Descripción/)).toHaveValue('Curso de albañilería')
    const categoryTrigger = within(form).getByRole('combobox', { name: 'Categoría' })
    expect(categoryTrigger).toHaveTextContent(`${inactiveCategory.name} (desactivada)`)
    const categoryList = openSelectMenu(categoryTrigger)
    expect(
      within(categoryList).getByRole('option', {
        name: `${inactiveCategory.name} (desactivada)`,
      }),
    ).toHaveAttribute('aria-selected', 'true')
    fireEvent.keyDown(categoryTrigger, { key: 'Escape' })

    fireEvent.change(within(form).getByLabelText(/Monto/), { target: { value: '130,50' } })
    fireEvent.change(within(form).getByLabelText(/Descripción/), {
      target: { value: 'Curso corregido' },
    })
    fireEvent.click(within(form).getByRole('button', { name: 'Guardar cambios' }))

    await waitFor(() =>
      expect(patched).toEqual({
        amount_cents: 13050,
        paid_on: '2026-12-20',
        description: 'Curso corregido',
        category_id: inactiveCategory.id,
      }),
    )
    expect(patchPath).toBe('/api/v1/payments/d0000000-0000-4000-8000-000000000009')
    expect(await screen.findByText('Ingreso actualizado.')).toBeInTheDocument()
    expect(await screen.findByText('Curso corregido')).toBeInTheDocument()
  })

  it('abre un modal centrado para eliminar, cierra con Escape o Cancelar y confirma la eliminación', async () => {
    let current: Payment[] = [PAYMENT_ONE]
    routesMock(
      paymentsRoutes({
        'GET /api/v1/payments': () => jsonResponse(paymentList(current)),
        'DELETE /api/v1/payments/c0000000-0000-4000-8000-000000000001': () => {
          current = []
          return new Response(null, { status: 204 })
        },
      }),
    )

    renderApp('/payments')

    expect(await screen.findByText('Jornal de obra')).toBeInTheDocument()
    const deleteButton = screen.getByRole('button', { name: 'Eliminar' })
    deleteButton.focus()
    fireEvent.click(deleteButton)

    let dialog = screen.getByRole('dialog', { name: '¿Eliminar este ingreso?' })
    expect(dialog).toHaveAttribute('aria-modal', 'true')
    expect(dialog).toHaveClass('p-6')
    expect(dialog).toHaveTextContent('20/12/2026')
    expect(dialog).toHaveTextContent('Jornal / trabajo diario')
    expect(dialog).toHaveTextContent(/USD\s*125\.00/)
    expect(within(dialog).getByText('Esta acción no se puede deshacer.')).toBeInTheDocument()

    const cancelButton = within(dialog).getByRole('button', { name: 'Cancelar' })
    const confirmButton = within(dialog).getByRole('button', { name: 'Sí, eliminar' })
    expect(cancelButton).toHaveFocus()
    expect(cancelButton).toHaveClass('sm:w-32')
    expect(confirmButton).toHaveClass('sm:w-32')
    expect(cancelButton.parentElement).toHaveClass('gap-3', 'sm:justify-center')
    expect(dialog.querySelector('svg')).toBeInTheDocument()
    expect(
      findRequest('/api/v1/payments/c0000000-0000-4000-8000-000000000001', 'DELETE'),
    ).toBeUndefined()

    fireEvent.keyDown(document, { key: 'Escape' })
    expect(screen.queryByRole('dialog', { name: '¿Eliminar este ingreso?' })).not.toBeInTheDocument()
    expect(deleteButton).toHaveFocus()
    expect(
      findRequest('/api/v1/payments/c0000000-0000-4000-8000-000000000001', 'DELETE'),
    ).toBeUndefined()

    fireEvent.click(deleteButton)
    dialog = screen.getByRole('dialog', { name: '¿Eliminar este ingreso?' })
    fireEvent.click(within(dialog).getByRole('button', { name: 'Cancelar' }))
    expect(screen.queryByRole('dialog', { name: '¿Eliminar este ingreso?' })).not.toBeInTheDocument()
    expect(
      findRequest('/api/v1/payments/c0000000-0000-4000-8000-000000000001', 'DELETE'),
    ).toBeUndefined()

    fireEvent.click(deleteButton)
    dialog = screen.getByRole('dialog', { name: '¿Eliminar este ingreso?' })
    fireEvent.click(within(dialog).getByRole('button', { name: 'Sí, eliminar' }))

    await waitFor(() =>
      expect(
        findRequest('/api/v1/payments/c0000000-0000-4000-8000-000000000001', 'DELETE'),
      ).toBeTruthy(),
    )
    expect(await screen.findByText('Ingreso eliminado.')).toBeInTheDocument()
    expect(await screen.findByText('Aún no tienes ingresos.')).toBeInTheDocument()
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument()
  })

  it('pagina con offset=20 y retrocede si se elimina el último ingreso de la página', async () => {
    const many: Payment[] = Array.from({ length: 21 }, (_, index) => ({
      ...PAYMENT_ONE,
      id: `d0000000-0000-4000-8000-${String(index + 1).padStart(12, '0')}`,
      amount_cents: (index + 1) * 100,
      description: `Ingreso ${index + 1}`,
      paid_on: '2026-12-20',
    }))
    let current = many
    routesMock(
      paymentsRoutes({
        'GET /api/v1/payments': (request: MockRequest) => {
          const offset = Number(request.url.searchParams.get('offset') ?? '0')
          const limit = Number(request.url.searchParams.get('limit') ?? '20')
          return jsonResponse(
            paymentList(current.slice(offset, offset + limit), {
              total: current.length,
              limit,
              offset,
            }),
          )
        },
        [`DELETE /api/v1/payments/${many[20].id}`]: () => {
          current = current.slice(0, 20)
          return new Response(null, { status: 204 })
        },
      }),
    )

    renderApp('/payments')

    expect(await screen.findByText('Ingreso 1')).toBeInTheDocument()
    expect(screen.queryByText('Ingreso 21')).not.toBeInTheDocument()
    expect(screen.getByText('Página 1 de 2 · 21 ingresos')).toBeInTheDocument()

    fireEvent.click(screen.getByRole('button', { name: 'Siguiente' }))

    expect(await screen.findByText('Ingreso 21')).toBeInTheDocument()
    expect(screen.getByText('Página 2 de 2 · 21 ingresos')).toBeInTheDocument()
    const nextCall = vi
      .mocked(fetch)
      .mock.calls.map(([input]) => String(input))
      .find((url) => url.includes('/api/v1/payments?') && url.includes('offset=20'))
    expect(nextCall).toContain('limit=20')
    expect(screen.getByRole('button', { name: 'Siguiente' })).toBeDisabled()

    fireEvent.click(screen.getByRole('button', { name: 'Eliminar' }))
    fireEvent.click(screen.getByRole('button', { name: 'Sí, eliminar' }))

    expect(await screen.findByText('Ingreso 1')).toBeInTheDocument()
    expect(screen.getByText('Página 1 de 1 · 20 ingresos')).toBeInTheDocument()
    expect(screen.queryByText('Ingreso 21')).not.toBeInTheDocument()
  })

  it('muestra un único «Registrar ingreso» vacío y mantiene el panel de categorías', async () => {
    routesMock(
      paymentsRoutes({
        'GET /api/v1/payments': () => jsonResponse(paymentList([])),
      }),
    )

    renderApp('/payments')

    await screen.findByRole('heading', { name: 'Ingresos' })
    expect(await screen.findByText('Aún no tienes ingresos.')).toBeInTheDocument()
    expect(
      screen.getByText('Registra tu primer cobro para empezar a ver tu mes en el dashboard.'),
    ).toBeInTheDocument()

    const registerButtons = screen.getAllByRole('button', { name: 'Registrar ingreso' })
    expect(registerButtons).toHaveLength(1)
    fireEvent.click(registerButtons[0])
    expect(await screen.findByRole('region', { name: 'Nuevo ingreso' })).toBeInTheDocument()

    const categoriesButton = screen.getByRole('button', { name: 'Categorías' })
    expect(categoriesButton).toHaveAttribute('aria-expanded', 'false')
    fireEvent.click(categoriesButton)
    expect(categoriesButton).toHaveAttribute('aria-expanded', 'true')
    expect(await screen.findByRole('region', { name: 'Categorías' })).toBeInTheDocument()
    fireEvent.click(categoriesButton)
    expect(categoriesButton).toHaveAttribute('aria-expanded', 'false')
    expect(screen.queryByRole('region', { name: 'Categorías' })).not.toBeInTheDocument()
  })

  it('avisa cuando hay ingresos en otra moneda', async () => {
    routesMock(
      paymentsRoutes({
        'GET /api/v1/payments': () =>
          jsonResponse(paymentList([PAYMENT_ONE], { other_currency_count: 2 })),
      }),
    )

    renderApp('/payments')

    expect(
      await screen.findByText(
        /Tienes 2 ingresos en otra moneda que no se muestran en esta lista/,
      ),
    ).toBeInTheDocument()
  })

  it('muestra error al cargar y permite reintentar', async () => {
    let attempts = 0
    routesMock(
      paymentsRoutes({
        'GET /api/v1/payments': () => {
          attempts += 1
          if (attempts === 1) {
            return errorResponse(
              500,
              'internal_error',
              'No se pudieron cargar tus ingresos.',
            )
          }
          return jsonResponse(paymentList([PAYMENT_ONE]))
        },
      }),
    )

    renderApp('/payments')

    expect(await screen.findByRole('alert')).toHaveTextContent(
      'No se pudieron cargar tus ingresos.',
    )
    fireEvent.click(screen.getByRole('button', { name: 'Reintentar' }))

    expect(await screen.findByText('Jornal de obra')).toBeInTheDocument()
    expect(attempts).toBe(2)
  })

  it('aplica filtros incluida una categoría inactiva, reinicia a offset 0 y muestra el resumen', async () => {
    const inactiveCategory = OWN_CATEGORIES[1]
    const many: Payment[] = Array.from({ length: 25 }, (_, index) => ({
      ...PAYMENT_ONE,
      id: `e0000000-0000-4000-8000-${String(index + 1).padStart(12, '0')}`,
      description: `Ingreso ${index + 1}`,
    }))
    routesMock(
      paymentsRoutes({
        'GET /api/v1/payments': (request: MockRequest) => {
          const offset = Number(request.url.searchParams.get('offset') ?? '0')
          if (request.url.searchParams.has('from')) {
            return jsonResponse(paymentList([PAYMENT_ONE], { total: 1 }))
          }
          return jsonResponse(
            paymentList(many.slice(offset, offset + 20), { total: 25, offset }),
          )
        },
      }),
    )

    renderApp('/payments')

    expect(await screen.findByText('Ingreso 1')).toBeInTheDocument()
    fireEvent.click(screen.getByRole('button', { name: 'Siguiente' }))
    expect(await screen.findByText('Ingreso 21')).toBeInTheDocument()

    const filterRegion = screen.getByRole('region', { name: 'Filtros de ingresos' })
    const categoryFilter = within(filterRegion).getByRole('combobox', { name: 'Categoría' })
    await waitFor(() => expect(categoryFilter).toBeEnabled())
    const categoryList = openSelectMenu(categoryFilter)
    expect(
      within(categoryList).getByRole('option', { name: 'Cursos (desactivada)' }),
    ).toBeInTheDocument()
    fireEvent.keyDown(categoryFilter, { key: 'Escape' })

    fireEvent.change(within(filterRegion).getByLabelText('Desde'), {
      target: { value: '2026-12-01' },
    })
    fireEvent.change(within(filterRegion).getByLabelText('Hasta'), {
      target: { value: '2026-12-31' },
    })
    chooseSelectOption(categoryFilter, `${inactiveCategory.name} (desactivada)`)
    fireEvent.change(within(filterRegion).getByLabelText('Buscar en descripción'), {
      target: { value: '  jornal  ' },
    })
    chooseSelectOption(
      within(filterRegion).getByRole('combobox', { name: 'Orden' }),
      'Mayor monto primero',
    )
    fireEvent.click(within(filterRegion).getByRole('button', { name: 'Aplicar filtros' }))

    await waitFor(() => {
      const last = paymentListRequests().at(-1)
      expect(last?.searchParams.get('from')).toBe('2026-12-01')
      expect(last?.searchParams.get('to')).toBe('2026-12-31')
      expect(last?.searchParams.get('category_id')).toBe(inactiveCategory.id)
      expect(last?.searchParams.get('q')).toBe('jornal')
      expect(last?.searchParams.get('sort')).toBe('amount_desc')
      expect(last?.searchParams.get('offset')).toBe('0')
      expect(last?.searchParams.get('limit')).toBe('20')
    })

    const summary = await screen.findByRole('region', { name: 'Filtros activos' })
    expect(within(summary).getByText('Desde 01/12/2026')).toBeInTheDocument()
    expect(within(summary).getByText('Hasta 31/12/2026')).toBeInTheDocument()
    expect(within(summary).getByText(`Categoría: ${inactiveCategory.name}`)).toBeInTheDocument()
    expect(within(summary).getByText('Texto: «jornal»')).toBeInTheDocument()
    expect(within(summary).getByText('Orden: Mayor monto primero')).toBeInTheDocument()

    fireEvent.click(within(filterRegion).getByRole('button', { name: 'Limpiar filtros' }))

    await waitFor(() => {
      const last = paymentListRequests().at(-1)
      expect(last?.searchParams.has('from')).toBe(false)
      expect(last?.searchParams.has('to')).toBe(false)
      expect(last?.searchParams.has('category_id')).toBe(false)
      expect(last?.searchParams.has('q')).toBe(false)
      expect(last?.searchParams.has('sort')).toBe(false)
      expect(last?.searchParams.get('offset')).toBe('0')
    })
    expect(screen.queryByRole('region', { name: 'Filtros activos' })).not.toBeInTheDocument()
    expect(within(filterRegion).getByLabelText('Desde')).toHaveValue('')
    expect(within(filterRegion).getByLabelText('Hasta')).toHaveValue('')
    expect(within(filterRegion).getByRole('combobox', { name: 'Categoría' })).toHaveTextContent(
      'Todas las categorías',
    )
    expect(within(filterRegion).getByLabelText('Buscar en descripción')).toHaveValue('')
    expect(within(filterRegion).getByRole('combobox', { name: 'Orden' })).toHaveTextContent(
      'Más recientes primero',
    )
  })

  it('valida en cliente que Desde no sea posterior a Hasta sin llamar a la API', async () => {
    routesMock(paymentsRoutes())

    renderApp('/payments')

    expect(await screen.findByText('Jornal de obra')).toBeInTheDocument()
    const requestsBefore = paymentListRequests().length
    const filterRegion = screen.getByRole('region', { name: 'Filtros de ingresos' })
    fireEvent.change(within(filterRegion).getByLabelText('Desde'), {
      target: { value: '2026-12-31' },
    })
    fireEvent.change(within(filterRegion).getByLabelText('Hasta'), {
      target: { value: '2026-12-01' },
    })
    fireEvent.click(within(filterRegion).getByRole('button', { name: 'Aplicar filtros' }))

    expect(
      await within(filterRegion).findByText(
        'La fecha «Desde» no puede ser posterior a «Hasta».',
      ),
    ).toBeInTheDocument()
    expect(paymentListRequests()).toHaveLength(requestsBefore)
    expect(screen.queryByRole('region', { name: 'Filtros activos' })).not.toBeInTheDocument()
  })

  it('muestra estado vacío filtrado con Limpiar filtros y conserva acciones únicas', async () => {
    let filtered = false
    routesMock(
      paymentsRoutes({
        'GET /api/v1/payments': (request: MockRequest) => {
          const hasFilters = request.url.searchParams.has('category_id')
          filtered = hasFilters
          return jsonResponse(
            hasFilters ? paymentList([]) : paymentList([PAYMENT_ONE]),
          )
        },
      }),
    )

    renderApp('/payments')

    expect(await screen.findByText('Jornal de obra')).toBeInTheDocument()
    const filterRegion = screen.getByRole('region', { name: 'Filtros de ingresos' })
    const categoryFilter = within(filterRegion).getByRole('combobox', { name: 'Categoría' })
    await waitFor(() => expect(categoryFilter).toBeEnabled())
    chooseSelectOption(categoryFilter, JORNAL_CATEGORY.name)
    fireEvent.click(within(filterRegion).getByRole('button', { name: 'Aplicar filtros' }))

    const listing = screen.getByRole('region', { name: 'Listado de ingresos' })
    expect(await within(listing).findByText('No hay ingresos con estos filtros.')).toBeInTheDocument()
    expect(filtered).toBe(true)
    expect(within(listing).queryByText('Aún no tienes ingresos.')).not.toBeInTheDocument()
    expect(screen.getAllByRole('button', { name: 'Registrar ingreso' })).toHaveLength(1)
    expect(screen.getByRole('button', { name: 'Categorías' })).toBeInTheDocument()

    fireEvent.click(within(listing).getByRole('button', { name: 'Limpiar filtros' }))

    expect(await within(listing).findByText('Jornal de obra')).toBeInTheDocument()
    expect(screen.queryByRole('region', { name: 'Filtros activos' })).not.toBeInTheDocument()
    await waitFor(() => {
      const last = paymentListRequests().at(-1)
      expect(last?.searchParams.has('category_id')).toBe(false)
      expect(last?.searchParams.get('offset')).toBe('0')
    })
  })
})
