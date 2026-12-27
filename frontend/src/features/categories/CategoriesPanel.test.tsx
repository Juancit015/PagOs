import { fireEvent, screen, waitFor, within } from '@testing-library/react'
import { afterEach, describe, expect, it, vi } from 'vitest'

import type { Category } from '../../shared/types'
import {
  CATEGORIES,
  OWN_CATEGORIES,
  jsonResponse,
  paymentsRoutes,
  renderApp,
  routesMock,
  type MockRequest,
} from '../../test/apiMock'

afterEach(() => {
  vi.unstubAllGlobals()
  window.localStorage.clear()
})

function findCall(method: string, path: string) {
  return vi.mocked(fetch).mock.calls.find(([input, init]) => {
    const url = typeof input === 'string' ? input : input instanceof URL ? input.toString() : input.url
    const pathname = new URL(url, 'http://localhost').pathname
    return pathname === path && (init?.method ?? 'GET').toUpperCase() === method
  })
}

function rowFor(panel: HTMLElement, name: string): HTMLElement {
  const row = within(panel).getByText(name).closest('li')
  if (!row) throw new Error(`No se encontró la fila de ${name}`)
  return row
}

async function openPanel(): Promise<HTMLElement> {
  renderApp('/payments')
  await screen.findByRole('heading', { name: 'Ingresos' })
  fireEvent.click(screen.getByRole('button', { name: 'Categorías' }))
  const panel = await screen.findByRole('region', { name: 'Categorías' })
  await within(panel).findByText('Jornal / trabajo diario')
  return panel
}

function categoriesRoute(getCategories: () => Category[]) {
  return (request: MockRequest) => {
    const includeInactive = request.url.searchParams.get('include_inactive') === 'true'
    const items = getCategories().filter(
      (category) => includeInactive || category.is_system || category.is_active,
    )
    return jsonResponse({ items })
  }
}

describe('Panel de categorías', () => {
  it('carga incluyendo inactivas, muestra etiquetas y no ofrece acciones para el sistema', async () => {
    routesMock(paymentsRoutes())

    const panel = await openPanel()

    const requested = vi
      .mocked(fetch)
      .mock.calls.map(([input]) => String(input))
      .find((url) => url.includes('/api/v1/categories?include_inactive=true'))
    expect(requested).toBeTruthy()

    const systemRow = rowFor(panel, 'Jornal / trabajo diario')
    expect(within(systemRow).getByText('Del sistema')).toBeInTheDocument()
    expect(within(systemRow).getByText('Sin acciones')).toBeInTheDocument()
    expect(within(systemRow).queryByRole('button')).not.toBeInTheDocument()

    const activeRow = rowFor(panel, 'Alquiler de equipo')
    expect(within(activeRow).getByText('2 ingresos')).toBeInTheDocument()
    expect(within(activeRow).getByText('Activa')).toBeInTheDocument()
    expect(within(activeRow).getByRole('button', { name: 'Renombrar' })).toBeInTheDocument()
    expect(within(activeRow).getByRole('button', { name: 'Desactivar' })).toBeInTheDocument()

    const inactiveRow = rowFor(panel, 'Cursos')
    expect(within(inactiveRow).getByText('1 ingreso')).toBeInTheDocument()
    expect(within(inactiveRow).getByText('Desactivada')).toBeInTheDocument()
    expect(within(inactiveRow).getByRole('button', { name: 'Renombrar' })).toBeInTheDocument()
    expect(within(inactiveRow).queryByRole('button', { name: 'Desactivar' })).not.toBeInTheDocument()
  })

  it('valida, crea y renombra categorías propias', async () => {
    let categories: Category[] = [...CATEGORIES]
    let posted: unknown
    let patched: unknown
    let patchPath = ''
    routesMock(
      paymentsRoutes({
        'GET /api/v1/categories': categoriesRoute(() => categories),
        'POST /api/v1/categories': (request: MockRequest) => {
          posted = request.body
          const body = request.body as { name: string }
          const created: Category = {
            id: 'b0000000-0000-5000-8000-000000000099',
            name: body.name,
            is_system: false,
            is_active: true,
            payment_count: 0,
            created_at: '2026-12-26T12:00:00Z',
            updated_at: '2026-12-26T12:00:00Z',
          }
          categories = [...categories, created]
          return jsonResponse(created, 201)
        },
        'PATCH /api/v1/categories/b0000000-0000-5000-8000-000000000001': (
          request: MockRequest,
        ) => {
          patched = request.body
          patchPath = request.path
          const body = request.body as { name: string }
          const existing = categories.find(
            (category) => category.id === 'b0000000-0000-5000-8000-000000000001',
          )
          if (!existing) throw new Error('Categoría no encontrada en el mock')
          const updated: Category = {
            ...existing,
            name: body.name,
            updated_at: '2026-12-26T13:00:00Z',
          }
          categories = categories.map((category) =>
            category.id === updated.id ? updated : category,
          )
          return jsonResponse(updated)
        },
      }),
    )

    const panel = await openPanel()

    fireEvent.click(within(panel).getByRole('button', { name: 'Crear categoría' }))
    expect(
      await within(panel).findByText('Ingresa un nombre para la categoría.'),
    ).toBeInTheDocument()
    expect(findCall('POST', '/api/v1/categories')).toBeUndefined()

    fireEvent.change(within(panel).getByLabelText('Nueva categoría'), {
      target: { value: '  Nuevo servicio  ' },
    })
    fireEvent.click(within(panel).getByRole('button', { name: 'Crear categoría' }))

    await waitFor(() => expect(posted).toEqual({ name: 'Nuevo servicio' }))
    expect(await within(panel).findByText('Categoría «Nuevo servicio» creada.')).toBeInTheDocument()
    expect(await within(panel).findByText('Nuevo servicio')).toBeInTheDocument()
    const createdRow = rowFor(panel, 'Nuevo servicio')
    expect(within(createdRow).getByText('0 ingresos')).toBeInTheDocument()
    expect(within(createdRow).getByRole('button', { name: 'Eliminar' })).toBeInTheDocument()

    const activeRow = rowFor(panel, 'Alquiler de equipo')
    fireEvent.click(within(activeRow).getByRole('button', { name: 'Renombrar' }))
    const renameInput = within(panel).getByLabelText('Nuevo nombre para Alquiler de equipo')
    expect(renameInput).toHaveValue('Alquiler de equipo')
    fireEvent.change(renameInput, { target: { value: 'Alquiler de herramientas' } })
    fireEvent.click(within(panel).getByRole('button', { name: 'Guardar' }))

    await waitFor(() => expect(patched).toEqual({ name: 'Alquiler de herramientas' }))
    expect(patchPath).toBe('/api/v1/categories/b0000000-0000-5000-8000-000000000001')
    expect(
      await within(panel).findByText('Categoría renombrada a «Alquiler de herramientas».'),
    ).toBeInTheDocument()
    expect(await within(panel).findByText('Alquiler de herramientas')).toBeInTheDocument()
    expect(within(panel).queryByText('Alquiler de equipo')).not.toBeInTheDocument()
  })

  it('desactiva o elimina con confirmación en línea y cancelar no llama a la API', async () => {
    const unused: Category = {
      id: 'b0000000-0000-5000-8000-000000000003',
      name: 'Sin uso',
      is_system: false,
      is_active: true,
      payment_count: 0,
      created_at: '2026-04-01T00:00:00Z',
      updated_at: '2026-04-01T00:00:00Z',
    }
    let categories: Category[] = [...CATEGORIES, unused]
    const deletedIds: string[] = []
    routesMock(
      paymentsRoutes({
        'GET /api/v1/categories': categoriesRoute(() => categories),
        'DELETE /api/v1/categories/b0000000-0000-5000-8000-000000000001': () => {
          deletedIds.push(OWN_CATEGORIES[0].id)
          categories = categories.map((category) =>
            category.id === OWN_CATEGORIES[0].id
              ? { ...category, is_active: false }
              : category,
          )
          return new Response(null, { status: 204 })
        },
        'DELETE /api/v1/categories/b0000000-0000-5000-8000-000000000003': () => {
          deletedIds.push(unused.id)
          categories = categories.filter((category) => category.id !== unused.id)
          return new Response(null, { status: 204 })
        },
      }),
    )

    const panel = await openPanel()

    const activeRow = rowFor(panel, 'Alquiler de equipo')
    fireEvent.click(within(activeRow).getByRole('button', { name: 'Desactivar' }))
    expect(
      within(panel).getByText(
        /¿Desactivar la categoría «Alquiler de equipo»\? Tiene 2 ingresos asociados/,
      ),
    ).toBeInTheDocument()
    fireEvent.click(within(panel).getByRole('button', { name: 'Cancelar' }))
    expect(screen.queryByText(/¿Desactivar la categoría/)).not.toBeInTheDocument()
    expect(deletedIds).toEqual([])

    fireEvent.click(within(activeRow).getByRole('button', { name: 'Desactivar' }))
    fireEvent.click(within(panel).getByRole('button', { name: 'Sí, desactivar' }))

    await waitFor(() => expect(deletedIds).toEqual([OWN_CATEGORIES[0].id]))
    expect(
      await within(panel).findByText(
        'Categoría «Alquiler de equipo» desactivada; sus ingresos la conservan.',
      ),
    ).toBeInTheDocument()
    await waitFor(() => {
      expect(within(rowFor(panel, 'Alquiler de equipo')).getByText('Desactivada')).toBeInTheDocument()
    })

    const unusedRow = rowFor(panel, 'Sin uso')
    fireEvent.click(within(unusedRow).getByRole('button', { name: 'Eliminar' }))
    expect(
      within(panel).getByText(
        '¿Eliminar la categoría «Sin uso»? No tiene ingresos asociados y se eliminará definitivamente.',
      ),
    ).toBeInTheDocument()
    fireEvent.click(within(panel).getByRole('button', { name: 'Sí, eliminar' }))

    await waitFor(() => expect(deletedIds).toEqual([OWN_CATEGORIES[0].id, unused.id]))
    expect(
      await within(panel).findByText('Categoría «Sin uso» eliminada.'),
    ).toBeInTheDocument()
    await waitFor(() => {
      expect(within(panel).queryByText('Sin uso')).not.toBeInTheDocument()
    })
  })
})
