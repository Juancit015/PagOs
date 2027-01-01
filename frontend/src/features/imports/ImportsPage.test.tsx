import { fireEvent, screen, waitFor, within } from '@testing-library/react'
import { afterEach, describe, expect, it, vi } from 'vitest'

import type {
  ImportDetail,
  ImportListItem,
  ImportRow,
  ImportRowsResponse,
} from '../../shared/types'
import {
  ANA_USER,
  createTestQueryClient,
  errorResponse,
  jsonResponse,
  renderApp,
  routesMock,
  type MockRequest,
} from '../../test/apiMock'
import { chooseSelectOption, openSelectMenu } from '../../test/selectMenu'

const IMPORT_ID = 'e0000000-0000-4000-8000-000000000001'
const OTHER_IMPORT_ID = 'e0000000-0000-4000-8000-000000000002'
const PAYMENT_ID = 'c0000000-0000-4000-8000-000000000001'
const MAX_FILE_BYTES = 2 * 1024 * 1024

afterEach(() => {
  vi.unstubAllGlobals()
  window.localStorage.clear()
})

function makeDetail(overrides: Partial<ImportDetail> = {}): ImportDetail {
  return {
    id: IMPORT_ID,
    original_filename: 'pagos.csv',
    status: 'draft',
    currency_code: 'USD',
    skip_duplicates: true,
    summary: { total: 3, valid: 2, error: 1, duplicate: 0, imported: 0, skipped: 0 },
    created_at: '2026-12-30T14:00:00Z',
    expires_at: '2026-12-31T14:00:00Z',
    confirmed_at: null,
    mapping: { date: 0, amount: 1, description: 2, category: 3 },
    columns: ['Fecha', 'Monto', 'Descripción', 'Categoría'],
    pending_mapping: false,
    ...overrides,
  }
}

function toListItem(detail: ImportDetail): ImportListItem {
  return {
    id: detail.id,
    original_filename: detail.original_filename,
    status: detail.status,
    currency_code: detail.currency_code,
    skip_duplicates: detail.skip_duplicates,
    summary: detail.summary,
    created_at: detail.created_at,
    expires_at: detail.expires_at,
    confirmed_at: detail.confirmed_at,
  }
}

function emptyList() {
  return { items: [], total: 0, limit: 10, offset: 0 }
}

function listResponse(items: ImportListItem[]) {
  return { items, total: items.length, limit: 10, offset: 0 }
}

function makeRow(overrides: Partial<ImportRow> & { row_number: number }): ImportRow {
  const { row_number, ...rest } = overrides
  return {
    row_number,
    raw: {},
    parsed_date: '2026-12-01',
    parsed_amount_cents: 1000,
    parsed_description: `Fila ${row_number}`,
    parsed_category_name: null,
    category_id: null,
    category_name: null,
    status: 'valid',
    error_message: null,
    warning: null,
    duplicate_of_payment_id: null,
    payment_id: null,
    ...rest,
  }
}

function rowsResponse(
  items: ImportRow[],
  overrides: Partial<ImportRowsResponse> = {},
): ImportRowsResponse {
  return { items, total: items.length, limit: 20, offset: 0, ...overrides }
}

function requestsFor(path: string, method: string) {
  return vi.mocked(fetch).mock.calls.filter(([input, init]) => {
    const url =
      typeof input === 'string' ? input : input instanceof URL ? input.toString() : input.url
    const pathname = new URL(url, 'http://localhost').pathname
    return pathname === path && (init?.method ?? 'GET').toUpperCase() === method
  })
}

function authRoute() {
  return { 'GET /api/v1/auth/me': () => jsonResponse(ANA_USER) }
}

describe('Página de importaciones', () => {
  it('valida extensión y tamaño en el navegador antes de subir y muestra el estado vacío', async () => {
    routesMock({
      ...authRoute(),
      'GET /api/v1/imports': () => jsonResponse(emptyList()),
    })

    renderApp('/imports')

    expect(
      await screen.findByRole('heading', { name: 'Importar ingresos' }),
    ).toBeInTheDocument()
    expect(await screen.findByText('Aún no tienes importaciones.')).toBeInTheDocument()

    const input = screen.getByLabelText('Archivo CSV o XLSX')
    const invalidFile = new File(['a,b'], 'datos.xls', {
      type: 'application/vnd.ms-excel',
    })
    fireEvent.change(input, { target: { files: [invalidFile] } })
    fireEvent.click(screen.getByRole('button', { name: 'Subir archivo' }))

    expect(
      await screen.findByText('Formato no admitido. Selecciona un archivo .csv o .xlsx.'),
    ).toBeInTheDocument()
    expect(requestsFor('/api/v1/imports', 'POST')).toHaveLength(0)

    const largeFile = new File([new Uint8Array(MAX_FILE_BYTES + 1)], 'grande.csv', {
      type: 'text/csv',
    })
    fireEvent.change(input, { target: { files: [largeFile] } })
    fireEvent.click(screen.getByRole('button', { name: 'Subir archivo' }))

    expect(
      await screen.findByText('El archivo supera el máximo permitido de 2 MB.'),
    ).toBeInTheDocument()
    expect(requestsFor('/api/v1/imports', 'POST')).toHaveLength(0)
  })

  it('sube un archivo válido como FormData y abre el mapeo pendiente', async () => {
    const pendingDetail = makeDetail({
      original_filename: 'pendiente.csv',
      mapping: { date: null, amount: null, description: null, category: null },
      pending_mapping: true,
      summary: { total: 1, valid: 0, error: 1, duplicate: 0, imported: 0, skipped: 0 },
    })
    let uploadedFile: { name: string; size: number } | null = null

    routesMock({
      ...authRoute(),
      'GET /api/v1/imports': () => jsonResponse(emptyList()),
      'POST /api/v1/imports': (request: MockRequest) => {
        const body = request.init?.body
        expect(body).toBeInstanceOf(FormData)
        const formData = body as FormData
        const file = formData.get('file')
        expect(file).toBeInstanceOf(File)
        uploadedFile = { name: (file as File).name, size: (file as File).size }
        return jsonResponse(pendingDetail, 201)
      },
      [`GET /api/v1/imports/${IMPORT_ID}`]: () => jsonResponse(pendingDetail),
    })

    renderApp('/imports')
    await screen.findByText('Aún no tienes importaciones.')

    const csvFile = new File(['Fecha,Monto\n2026-12-01,10'], 'pendiente.csv', {
      type: 'text/csv',
    })
    const input = screen.getByLabelText('Archivo CSV o XLSX')
    fireEvent.change(input, { target: { files: [csvFile] } })
    fireEvent.click(screen.getByRole('button', { name: 'Subir archivo' }))

    expect(await screen.findByRole('heading', { name: 'Mapeo de columnas' })).toBeInTheDocument()
    expect(screen.getByText(/Archivo cargado. Revisa el mapeo y la vista previa./)).toBeInTheDocument()
    expect(requestsFor('/api/v1/imports', 'POST')).toHaveLength(1)
    expect(uploadedFile).toEqual({ name: 'pendiente.csv', size: csvFile.size })
    await waitFor(() => expect(input).toHaveValue(''))
  })

  it('muestra el historial y permite descartar un borrador', async () => {
    let draft = makeDetail({ original_filename: 'borrador.csv' })
    const confirmed = makeDetail({
      id: OTHER_IMPORT_ID,
      original_filename: 'confirmada.xlsx',
      status: 'confirmed',
      confirmed_at: '2026-12-29T12:00:00Z',
      summary: { total: 2, valid: 0, error: 0, duplicate: 0, imported: 2, skipped: 0 },
    })
    let currentItems = [toListItem(draft), toListItem(confirmed)]

    routesMock({
      ...authRoute(),
      'GET /api/v1/imports': () => jsonResponse(listResponse(currentItems)),
      [`DELETE /api/v1/imports/${IMPORT_ID}`]: () => {
        draft = { ...draft, status: 'discarded' }
        currentItems = [toListItem(draft), toListItem(confirmed)]
        return new Response(null, { status: 204 })
      },
    })

    renderApp('/imports')

    const draftTitle = await screen.findByText('borrador.csv')
    const draftItem = draftTitle.closest('li')
    const confirmedItem = screen.getByText('confirmada.xlsx').closest('li')
    expect(draftItem).not.toBeNull()
    expect(confirmedItem).not.toBeNull()
    expect(within(draftItem as HTMLElement).getByText('Borrador')).toBeInTheDocument()
    expect(
      within(draftItem as HTMLElement).getByText(/3 filas · 2 válidas · 0 duplicadas · 1 con error/),
    ).toBeInTheDocument()
    expect(within(confirmedItem as HTMLElement).getByText('Confirmada')).toBeInTheDocument()
    expect(
      within(confirmedItem as HTMLElement).getByText(/2 importadas · 0 omitidas/),
    ).toBeInTheDocument()
    expect(
      within(confirmedItem as HTMLElement).queryByRole('button', { name: 'Descartar' }),
    ).not.toBeInTheDocument()

    fireEvent.click(within(draftItem as HTMLElement).getByRole('button', { name: 'Descartar' }))
    expect(
      screen.getByText('¿Descartar este borrador? Sus filas no se importarán.'),
    ).toBeInTheDocument()
    fireEvent.click(screen.getByRole('button', { name: 'Sí, descartar' }))

    expect(await screen.findByText('Borrador descartado.')).toBeInTheDocument()
    await waitFor(() => expect(requestsFor(`/api/v1/imports/${IMPORT_ID}`, 'DELETE')).toHaveLength(1))
    await waitFor(() => {
      const updatedItem = screen.getByText('borrador.csv').closest('li')
      expect(within(updatedItem as HTMLElement).getByText('Descartada')).toBeInTheDocument()
      expect(
        within(updatedItem as HTMLElement).queryByRole('button', { name: 'Descartar' }),
      ).not.toBeInTheDocument()
    })
  })

  it('valida y guarda el mapeo manual de columnas y pasa a la vista previa', async () => {
    const pendingDetail = makeDetail({
      original_filename: 'sin_mapeo.csv',
      mapping: { date: null, amount: null, description: null, category: null },
      columns: ['Col A', 'Col B', 'Col C', 'Col D'],
      pending_mapping: true,
      summary: { total: 1, valid: 0, error: 1, duplicate: 0, imported: 0, skipped: 0 },
    })
    const mappedDetail = makeDetail({
      mapping: { date: 0, amount: 1, description: 2, category: null },
      columns: pendingDetail.columns,
      pending_mapping: false,
      summary: { total: 1, valid: 1, error: 0, duplicate: 0, imported: 0, skipped: 0 },
    })
    const mappedRows = [
      makeRow({
        row_number: 2,
        parsed_description: 'Venta mapeada',
        parsed_amount_cents: 2500,
      }),
    ]
    let mappingBody: unknown

    routesMock({
      ...authRoute(),
      'GET /api/v1/imports': () => jsonResponse(listResponse([toListItem(pendingDetail)])),
      [`GET /api/v1/imports/${IMPORT_ID}`]: () => jsonResponse(pendingDetail),
      [`PUT /api/v1/imports/${IMPORT_ID}/mapping`]: (request: MockRequest) => {
        mappingBody = request.body
        return jsonResponse(mappedDetail)
      },
      [`GET /api/v1/imports/${IMPORT_ID}/rows`]: () => jsonResponse(rowsResponse(mappedRows)),
    })

    renderApp('/imports')
    fireEvent.click(await screen.findByRole('button', { name: 'Ver detalle' }))

    expect(await screen.findByRole('heading', { name: 'Mapeo de columnas' })).toBeInTheDocument()
    const dateTrigger = screen.getByRole('combobox', { name: 'Fecha' })
    const amountTrigger = screen.getByRole('combobox', { name: 'Monto' })
    const descriptionTrigger = screen.getByRole('combobox', { name: 'Descripción' })
    const categoryTrigger = screen.getByRole('combobox', { name: 'Categoría' })
    expect(categoryTrigger).toHaveTextContent('Sin columna')

    fireEvent.click(screen.getByRole('button', { name: 'Guardar mapeo' }))
    expect(await screen.findByText('Selecciona la columna de fecha.')).toBeInTheDocument()
    expect(screen.getByText('Selecciona la columna de monto.')).toBeInTheDocument()
    expect(requestsFor(`/api/v1/imports/${IMPORT_ID}/mapping`, 'PUT')).toHaveLength(0)

    chooseSelectOption(dateTrigger, '1. Col A')
    chooseSelectOption(amountTrigger, '2. Col B')
    const descriptionList = openSelectMenu(descriptionTrigger)
    expect(within(descriptionList).getByRole('option', { name: 'Sin columna' })).toBeInTheDocument()
    fireEvent.click(within(descriptionList).getByRole('option', { name: '3. Col C' }))
    fireEvent.click(screen.getByRole('button', { name: 'Guardar mapeo' }))

    await waitFor(() =>
      expect(mappingBody).toEqual({
        mapping: { date: 0, amount: 1, description: 2, category: null },
      }),
    )
    expect(await screen.findByRole('heading', { name: 'Vista previa' })).toBeInTheDocument()
    expect(await screen.findByText('Venta mapeada')).toBeInTheDocument()
    expect(screen.getByText('Mapeo actualizado.')).toBeInTheDocument()
  })

  it('muestra errores, avisos y duplicados, permite importar duplicadas y pagina las filas', async () => {
    const detail = makeDetail({
      summary: { total: 21, valid: 19, error: 1, duplicate: 1, imported: 0, skipped: 1 },
    })
    const warning =
      'Categoría no encontrada: "Otra". Se usará Sin categoría.'
    const firstPageRows: ImportRow[] = [
      makeRow({
        row_number: 2,
        parsed_description: 'Venta con aviso',
        parsed_category_name: 'Otra',
        warning,
      }),
      makeRow({
        row_number: 3,
        parsed_description: 'Monto raro',
        parsed_amount_cents: null,
        status: 'error',
        error_message: 'Monto inválido.',
      }),
      makeRow({
        row_number: 4,
        parsed_description: 'Duplicado',
        status: 'duplicate',
        duplicate_of_payment_id: PAYMENT_ID,
      }),
      ...Array.from({ length: 17 }, (_, index) =>
        makeRow({ row_number: 5 + index, parsed_description: `Fila ${5 + index}` }),
      ),
    ]
    const secondPageRows = [
      makeRow({ row_number: 22, parsed_description: 'Fila final' }),
    ]
    let putBody: unknown
    let currentDetail = detail

    routesMock({
      ...authRoute(),
      'GET /api/v1/imports': () => jsonResponse(listResponse([toListItem(currentDetail)])),
      [`GET /api/v1/imports/${IMPORT_ID}`]: () => jsonResponse(currentDetail),
      [`GET /api/v1/imports/${IMPORT_ID}/rows`]: (request: MockRequest) => {
        const offset = Number(request.url.searchParams.get('offset') ?? 0)
        const limit = Number(request.url.searchParams.get('limit') ?? 20)
        return jsonResponse(
          rowsResponse(offset === 0 ? firstPageRows : secondPageRows, {
            total: 21,
            limit,
            offset,
          }),
        )
      },
      [`PUT /api/v1/imports/${IMPORT_ID}/mapping`]: (request: MockRequest) => {
        putBody = request.body
        currentDetail = {
          ...detail,
          skip_duplicates: false,
          summary: { ...detail.summary, skipped: 0 },
        }
        return jsonResponse(currentDetail)
      },
    })

    renderApp('/imports')
    fireEvent.click(await screen.findByRole('button', { name: 'Ver detalle' }))

    const table = await screen.findByRole('table', { name: 'Filas de la importación' })
    const summary = screen.getByRole('group', { name: 'Resumen de la importación' })
    expect(within(summary).getByText('Con error')).toBeInTheDocument()
    expect(within(summary).getByText('Duplicadas')).toBeInTheDocument()
    expect(within(summary).getByText('Omitidas')).toBeInTheDocument()

    expect(within(table).getByText(warning)).toBeInTheDocument()
    const errorRow = screen.getByText('Monto raro').closest('tr') as HTMLElement
    expect(within(errorRow).getByText('Con error')).toBeInTheDocument()
    expect(within(errorRow).getByText('Monto inválido.')).toBeInTheDocument()
    const duplicateRow = screen.getByText('Duplicado').closest('tr') as HTMLElement
    expect(within(duplicateRow).getByText('Duplicada')).toBeInTheDocument()
    expect(within(duplicateRow).getByText('Coincide con un pago existente.')).toBeInTheDocument()

    const checkbox = screen.getByRole('checkbox', { name: /Importar duplicadas/ })
    expect(checkbox).not.toBeChecked()
    fireEvent.click(checkbox)
    await waitFor(() =>
      expect(putBody).toEqual({
        mapping: detail.mapping,
        skip_duplicates: false,
      }),
    )
    await waitFor(() => expect(checkbox).toBeChecked())

    const pagination = screen.getByRole('navigation', { name: 'Paginación de filas' })
    expect(within(pagination).getByText('Página 1 de 2 · 21 filas')).toBeInTheDocument()
    fireEvent.click(within(pagination).getByRole('button', { name: 'Siguiente' }))

    expect(await screen.findByText('Fila final')).toBeInTheDocument()
    await waitFor(() => {
      const updatedTable = screen.getByRole('table', { name: 'Filas de la importación' })
      expect(within(updatedTable).getByText('22')).toBeInTheDocument()
    })
    expect(
      within(screen.getByRole('navigation', { name: 'Paginación de filas' })).getByText(
        'Página 2 de 2 · 21 filas',
      ),
    ).toBeInTheDocument()
  })

  it('confirma la importación, muestra el resultado e invalida las vistas relacionadas', async () => {
    const detail = makeDetail({
      summary: { total: 3, valid: 2, error: 0, duplicate: 1, imported: 0, skipped: 1 },
    })
    const confirmedDetail = makeDetail({
      status: 'confirmed',
      confirmed_at: '2026-12-30T15:00:00Z',
      summary: { total: 3, valid: 0, error: 0, duplicate: 0, imported: 2, skipped: 1 },
    })
    const rows = [
      makeRow({ row_number: 2, parsed_description: 'Pago uno' }),
      makeRow({ row_number: 3, parsed_description: 'Pago dos' }),
    ]
    let currentDetail = detail
    let currentItems = [toListItem(detail)]

    routesMock({
      ...authRoute(),
      'GET /api/v1/imports': () => jsonResponse(listResponse(currentItems)),
      [`GET /api/v1/imports/${IMPORT_ID}`]: () => jsonResponse(currentDetail),
      [`GET /api/v1/imports/${IMPORT_ID}/rows`]: () => jsonResponse(rowsResponse(rows)),
      [`POST /api/v1/imports/${IMPORT_ID}/confirm`]: () => {
        currentDetail = confirmedDetail
        currentItems = [toListItem(confirmedDetail)]
        return jsonResponse(confirmedDetail)
      },
    })

    const queryClient = createTestQueryClient()
    const invalidateSpy = vi.spyOn(queryClient, 'invalidateQueries')
    renderApp('/imports', queryClient)

    fireEvent.click(await screen.findByRole('button', { name: 'Ver detalle' }))
    fireEvent.click(await screen.findByRole('button', { name: 'Confirmar importación' }))

    const result = await screen.findByRole('region', {
      name: 'Resultado de la importación',
    })
    expect(within(result).getByRole('heading', { name: 'Importación completada' })).toBeInTheDocument()
    expect(result).toHaveTextContent(/Se importaron 2 ingresos y se omitieron 1 fila\./)
    expect(within(result).getByRole('link', { name: 'Ver ingresos' })).toHaveAttribute(
      'href',
      '/payments',
    )
    expect(screen.getByText('Importación confirmada.')).toBeInTheDocument()
    expect(
      screen.queryByRole('button', { name: 'Confirmar importación' }),
    ).not.toBeInTheDocument()

    const detailRegion = screen.getByRole('region', { name: 'Detalle de la importación' })
    expect(within(detailRegion).getByText('Confirmada')).toBeInTheDocument()
    for (const key of ['imports', 'payments', 'dashboard', 'stats', 'categories']) {
      expect(invalidateSpy).toHaveBeenCalledWith({ queryKey: [key] })
    }
    await waitFor(() => {
      const history = screen.getByRole('region', { name: 'Historial de importaciones' })
      expect(within(history).getByText('Confirmada')).toBeInTheDocument()
      expect(
        within(history).getByText(/2 importadas · 1 omitida/),
      ).toBeInTheDocument()
    })
  })

  it('maneja un 409 por expiración recargando el detalle sin permitir confirmar', async () => {
    const detail = makeDetail()
    const expiredDetail = makeDetail({
      status: 'discarded',
      summary: { total: 3, valid: 0, error: 3, duplicate: 0, imported: 0, skipped: 0 },
    })
    let expired = false
    let currentDetail = detail

    routesMock({
      ...authRoute(),
      'GET /api/v1/imports': () =>
        jsonResponse(listResponse([toListItem(expired ? expiredDetail : detail)])),
      [`GET /api/v1/imports/${IMPORT_ID}`]: () => jsonResponse(currentDetail),
      [`GET /api/v1/imports/${IMPORT_ID}/rows`]: () =>
        jsonResponse(rowsResponse([makeRow({ row_number: 2 })])),
      [`POST /api/v1/imports/${IMPORT_ID}/confirm`]: () => {
        expired = true
        currentDetail = expiredDetail
        return errorResponse(
          409,
          'import_expired',
          'La importación ha expirado. Sube el archivo de nuevo.',
        )
      },
    })

    const queryClient = createTestQueryClient()
    const invalidateSpy = vi.spyOn(queryClient, 'invalidateQueries')
    renderApp('/imports', queryClient)

    fireEvent.click(await screen.findByRole('button', { name: 'Ver detalle' }))
    await screen.findByRole('button', { name: 'Confirmar importación' })
    const detailPath = `/api/v1/imports/${IMPORT_ID}`
    const detailGetsBefore = requestsFor(detailPath, 'GET').length

    fireEvent.click(screen.getByRole('button', { name: 'Confirmar importación' }))

    expect(
      await screen.findByText('La importación ha expirado. Sube el archivo de nuevo.'),
    ).toBeInTheDocument()
    expect(invalidateSpy).toHaveBeenCalledWith({ queryKey: ['imports'] })
    const detailRegion = await screen.findByRole('region', {
      name: 'Detalle de la importación',
    })
    await waitFor(() => expect(within(detailRegion).getByText('Descartada')).toBeInTheDocument())
    expect(
      await screen.findByText(
        'Esta importación fue descartada y no puede modificarse ni confirmarse.',
      ),
    ).toBeInTheDocument()
    expect(
      screen.queryByRole('button', { name: 'Confirmar importación' }),
    ).not.toBeInTheDocument()
    await waitFor(() =>
      expect(requestsFor(detailPath, 'GET').length).toBeGreaterThan(detailGetsBefore),
    )
    expect(expired).toBe(true)
  })
})
