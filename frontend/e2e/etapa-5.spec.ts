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

function formatImportDate(isoDate: string): string {
  const [year, month, day] = isoDate.split('-')
  return `${day}/${month}/${year}`
}

test('importación CSV con mapeo manual, vista previa y confirmación en Ingresos y Dashboard', async ({
  page,
}) => {
  const suffix = Date.now().toString(36)
  const username = `e2e5_${suffix}`
  const displayName = 'Usuario E2E 5'
  const filename = `pagos_${suffix}.csv`
  const description = `Jornal de prueba ${suffix}`
  const amount = '120.50'
  const today = isoDateInLima()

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

  await page.getByRole('link', { name: 'Importar' }).click()
  await expect(page).toHaveURL(/\/imports$/)
  await expect(page.getByRole('link', { name: 'Importar' })).toHaveAttribute(
    'aria-current',
    'page',
  )
  await expect(page.getByRole('heading', { name: 'Importar ingresos' })).toBeVisible()

  const csv = [
    'Día,Valor,Detalle,Rubro',
    `${formatImportDate(today)},${amount},${description},Jornal`,
    `${formatImportDate(today)},${amount},${description},Jornal`,
    '',
  ].join('\n')

  await page.getByLabel('Archivo CSV o XLSX').setInputFiles({
    name: filename,
    mimeType: 'text/csv',
    buffer: Buffer.from(csv, 'utf-8'),
  })
  await page.getByRole('button', { name: 'Subir archivo' }).click()

  await expect(page.getByRole('heading', { name: 'Mapeo de columnas' })).toBeVisible()
  await chooseSelectOption(page.getByRole('combobox', { name: 'Fecha' }), '1. Día')
  await chooseSelectOption(page.getByRole('combobox', { name: 'Monto' }), '2. Valor')
  await chooseSelectOption(
    page.getByRole('combobox', { name: 'Descripción' }),
    '3. Detalle',
  )
  await chooseSelectOption(page.getByRole('combobox', { name: 'Categoría' }), '4. Rubro')
  await page.getByRole('button', { name: 'Guardar mapeo' }).click()

  const preview = page.getByRole('region', { name: 'Vista previa de la importación' })
  await expect(preview.getByRole('heading', { name: 'Vista previa' })).toBeVisible()
  await expect(preview.getByText(description).first()).toBeVisible()
  await expect(preview.getByText('Jornal / trabajo diario').first()).toBeVisible()
  await expect(preview.getByText('Duplicada', { exact: true })).toBeVisible()
  await expect(preview.getByText('Coincide con otra fila del archivo.')).toBeVisible()
  await expect(preview.getByLabel('Importar duplicadas')).not.toBeChecked()

  await preview.getByRole('button', { name: 'Confirmar importación' }).click()

  const result = page.getByRole('region', { name: 'Resultado de la importación' })
  await expect(result).toBeVisible()
  await expect(result.getByRole('heading', { name: 'Importación completada' })).toBeVisible()
  await expect(result).toContainText(
    'Se importaron 1 ingreso y se omitieron 1 fila.',
  )
  await expect(page.getByText('Importación confirmada.')).toBeVisible()

  const history = page.getByRole('region', { name: 'Historial de importaciones' })
  await expect(history).toContainText(filename)
  await expect(history.getByText('Confirmada', { exact: true })).toBeVisible()
  await expect(history).toContainText('1 importadas · 1 omitidas')

  await result.getByRole('link', { name: 'Ver ingresos' }).click()
  await expect(page).toHaveURL(/\/payments$/)
  const listSection = page.getByRole('region', { name: 'Listado de ingresos' })
  await expect(listSection).toContainText(description)
  await expect(listSection).toContainText(amount)
  await expect(listSection).toContainText('Jornal / trabajo diario')

  await page.getByRole('link', { name: 'Inicio' }).click()
  await expect(
    page.getByRole('heading', { name: `Hola, ${displayName} 👋` }),
  ).toBeVisible()
  const summary = page.getByRole('region', { name: 'Resumen del mes' })
  await expect(summary).toContainText(amount)
  const recent = page.getByRole('region', { name: 'Actividad reciente' })
  await expect(recent).toContainText(description)
  await expect(recent).toContainText(amount)
})
