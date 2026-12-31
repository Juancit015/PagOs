import { expect, test } from '@playwright/test'

import { chooseSelectOption } from './helpers.js'

const PASSWORD = 'ClaveSegura123'

function isoDateInLima(date = new Date()): string {
  return new Intl.DateTimeFormat('en-CA', {
    timeZone: 'America/Lima',
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
  }).format(date)
}

function shiftIsoDate(isoDate: string, days: number): string {
  const [year, month, day] = isoDate.split('-').map(Number)
  const shifted = new Date(Date.UTC(year, month - 1, day + days))
  return shifted.toISOString().slice(0, 10)
}

function formatDisplayDate(isoDate: string): string {
  const [year, month, day] = isoDate.split('-')
  return `${day}/${month}/${year}`
}

test('filtros de ingresos y estadísticas de la Etapa 4', async ({ page }) => {
  const suffix = Date.now().toString(36)
  const username = `e2e4_${suffix}`
  const displayName = 'Usuario E2E 4'
  const today = isoDateInLima()
  const earlier = shiftIsoDate(today, -6)
  const todayDescription = `Jornal E2E ${suffix}`
  const earlierDescription = `Servicios E2E ${suffix}`

  await page.goto('/register')
  await expect(page.getByRole('heading', { name: 'Crea tu cuenta' })).toBeVisible()
  await page.getByLabel('Nombre', { exact: true }).fill(displayName)
  await page.getByLabel('Usuario', { exact: true }).fill(username)
  await page.getByLabel('Contraseña', { exact: true }).fill(PASSWORD)
  await page.getByLabel('Repite la contraseña', { exact: true }).fill(PASSWORD)
  await page.getByRole('button', { name: 'Crear cuenta' }).click()

  await expect(page.getByRole('heading', { name: 'Inicia sesión' })).toBeVisible()
  await page.getByLabel('Contraseña', { exact: true }).fill(PASSWORD)
  await page.getByRole('button', { name: 'Ingresar' }).click()
  await expect(
    page.getByRole('heading', { name: `Hola, ${displayName} 👋` }),
  ).toBeVisible()

  // Alta de dos ingresos en fechas y categorías distintas.
  await page.getByRole('link', { name: 'Ingresos' }).click()
  await expect(page).toHaveURL(/\/payments$/)

  const createPayment = async (
    amount: string,
    paidOn: string,
    description: string,
    category: string,
  ) => {
    await page.getByRole('button', { name: 'Registrar ingreso' }).click()
    const form = page.getByRole('region', { name: 'Nuevo ingreso' })
    await expect(form).toBeVisible()
    await form.getByLabel(/Monto/).fill(amount)
    await form.getByLabel('Fecha', { exact: true }).fill(paidOn)
    await form.getByLabel(/Descripción/).fill(description)
    await chooseSelectOption(
      form.getByRole('combobox', { name: 'Categoría', exact: true }),
      category,
    )
    await form.getByRole('button', { name: 'Guardar ingreso' }).click()
    await expect(page.getByText('Ingreso registrado.')).toBeVisible()
    await expect(form).toHaveCount(0)
  }

  await createPayment('100.00', today, todayDescription, 'Jornal / trabajo diario')
  await createPayment('50.50', earlier, earlierDescription, 'Servicios')

  const listSection = page.getByRole('region', { name: 'Listado de ingresos' })
  await expect(listSection).toContainText(todayDescription)
  await expect(listSection).toContainText(earlierDescription)

  // Filtros combinados con resumen de filtros activos.
  const filterSection = page.getByRole('region', { name: 'Filtros de ingresos' })
  await filterSection.getByLabel('Desde', { exact: true }).fill(earlier)
  await filterSection.getByLabel('Hasta', { exact: true }).fill(today)
  await chooseSelectOption(
    filterSection.getByRole('combobox', { name: 'Categoría', exact: true }),
    'Servicios',
  )
  await filterSection.getByLabel('Buscar en descripción').fill(`Servicios E2E ${suffix}`)
  const sortTrigger = filterSection.getByRole('combobox', { name: 'Orden', exact: true })
  await sortTrigger.focus()
  await sortTrigger.press('ArrowDown')
  await expect(page.getByRole('listbox')).toBeVisible()
  await sortTrigger.press('ArrowDown')
  await sortTrigger.press('ArrowDown')
  await sortTrigger.press('Enter')
  await expect(sortTrigger).toContainText('Mayor monto primero')
  await filterSection.getByRole('button', { name: 'Aplicar filtros' }).click()

  const activeFilters = page.getByRole('region', { name: 'Filtros activos' })
  await expect(activeFilters).toBeVisible()
  await expect(activeFilters).toContainText(`Desde ${formatDisplayDate(earlier)}`)
  await expect(activeFilters).toContainText(`Hasta ${formatDisplayDate(today)}`)
  await expect(activeFilters).toContainText('Categoría: Servicios')
  await expect(activeFilters).toContainText(`Texto: «Servicios E2E ${suffix}»`)
  await expect(activeFilters).toContainText('Orden: Mayor monto primero')
  await expect(listSection).toContainText(earlierDescription)
  await expect(listSection).not.toContainText(todayDescription)

  // Limpieza de filtros.
  await filterSection.getByRole('button', { name: 'Limpiar filtros' }).click()
  await expect(activeFilters).toHaveCount(0)
  await expect(listSection).toContainText(todayDescription)
  await expect(listSection).toContainText(earlierDescription)

  // Navegación a Estadísticas.
  await page.getByRole('link', { name: 'Estadísticas' }).click()
  await expect(page).toHaveURL(/\/stats$/)
  await expect(page.getByRole('link', { name: 'Estadísticas' })).toHaveAttribute(
    'aria-current',
    'page',
  )
  await expect(page.getByRole('heading', { name: 'Estadísticas' })).toBeVisible()

  const totals = page.getByRole('region', { name: 'Totales del periodo' })
  await expect(totals).toBeVisible()
  const sameMonth = earlier.slice(0, 7) === today.slice(0, 7)
  await expect(totals).toContainText(sameMonth ? '150.50' : '100.00')

  // Periodo personalizado que cubre ambos ingresos.
  await page.getByRole('button', { name: 'Personalizado' }).click()
  const customForm = page.getByRole('form', { name: 'Periodo personalizado' })
  await customForm.getByLabel('Desde', { exact: true }).fill(earlier)
  await customForm.getByLabel('Hasta', { exact: true }).fill(today)
  await customForm.getByRole('button', { name: 'Aplicar periodo' }).click()

  await expect(page.getByText(`Periodo: ${formatDisplayDate(earlier)} – ${formatDisplayDate(today)}`)).toBeVisible()
  await expect(totals).toContainText('150.50')
  await expect(totals).toContainText('2')
  await expect(totals).toContainText('Promedio diario')

  const best = page.getByRole('region', { name: 'Mejores periodos' })
  await expect(best.getByRole('heading', { name: 'Mejor día' })).toBeVisible()
  await expect(best.getByRole('heading', { name: 'Mejor semana' })).toBeVisible()
  await expect(best.getByRole('heading', { name: 'Mejor mes' })).toBeVisible()
  await expect(best).toContainText('100.00')
  await expect(best).toContainText(formatDisplayDate(today))
  await expect(best).not.toContainText('Sin ingresos')

  // Gráfico y tabla accesible de la serie.
  const series = page.getByRole('region', { name: 'Serie temporal' })
  const dailyChart = series.getByRole('img', { name: 'Gráfico de ingresos por día' })
  await expect(dailyChart).toBeVisible()
  await expect(dailyChart.locator('svg')).toBeVisible()

  await series.getByText('Ver datos de la serie').click()
  const seriesTable = series.getByRole('table')
  await expect(seriesTable).toBeVisible()
  const todayRow = seriesTable.getByRole('row', { name: new RegExp(formatDisplayDate(today)) })
  await expect(todayRow).toContainText('100.00')
  await expect(seriesTable).toContainText(formatDisplayDate(earlier))

  // Cambio de granularidad.
  const granularity = page.getByRole('group', { name: 'Granularidad' })
  await granularity.getByRole('button', { name: 'Semana' }).click()
  await expect(
    series.getByRole('img', { name: 'Gráfico de ingresos por semana' }),
  ).toBeVisible()
  await expect(granularity.getByRole('button', { name: 'Semana' })).toHaveAttribute(
    'aria-pressed',
    'true',
  )
  await series.getByText('Ver datos de la serie').click()
  await expect(seriesTable).toBeVisible()
  await expect(seriesTable).toContainText('100.00')
  await expect(seriesTable).toContainText('50.50')

  // Desglose por categoría.
  const breakdown = page.getByRole('region', { name: 'Desglose por categoría' })
  await expect(breakdown).toContainText('Jornal / trabajo diario')
  await expect(breakdown).toContainText('Servicios')
  await expect(breakdown).toContainText('66.45 %')
  await expect(breakdown).toContainText('33.55 %')

  // Rango personalizado sin datos: estado vacío.
  await customForm.getByLabel('Desde', { exact: true }).fill('2020-01-01')
  await customForm.getByLabel('Hasta', { exact: true }).fill('2020-01-31')
  await customForm.getByRole('button', { name: 'Aplicar periodo' }).click()

  await expect(page.getByText('No hay ingresos en este periodo.')).toBeVisible()
  await expect(totals).toContainText('0')
  await expect(best.getByText('Sin ingresos')).toHaveCount(3)
  await expect(
    series.getByText('Sin datos para graficar en este periodo.'),
  ).toBeVisible()
  await expect(
    breakdown.getByText('Sin ingresos por categoría en este periodo.'),
  ).toBeVisible()
})
