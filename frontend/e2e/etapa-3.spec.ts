import { expect, test } from '@playwright/test'

import { chooseSelectOption } from './helpers.js'

const PASSWORD = 'ClaveSegura123'

test('registro, dashboard vacío, alta de ingreso y dashboard actualizado', async ({ page }) => {
  const suffix = Date.now().toString(36)
  const username = `e2e_${suffix}`
  const displayName = 'Usuario E2E'
  const description = `Jornal de prueba ${suffix}`

  await page.goto('/register')
  await expect(page.getByRole('heading', { name: 'Crea tu cuenta' })).toBeVisible()
  const checklist = page.getByRole('list', { name: 'Requisitos de contraseña' })
  await expect(checklist.locator('li[data-met="false"]')).toHaveCount(6)
  await page.getByLabel('Nombre', { exact: true }).fill(displayName)
  await page.getByLabel('Usuario', { exact: true }).fill(username)
  await page.getByLabel('Contraseña', { exact: true }).fill(PASSWORD)
  await page.getByLabel('Repite la contraseña', { exact: true }).fill(PASSWORD)
  await expect(checklist.locator('li[data-met="true"]')).toHaveCount(6)
  await expect(checklist.getByText('Cumplido', { exact: true })).toHaveCount(6)
  await page.getByRole('button', { name: 'Crear cuenta' }).click()

  await expect(page.getByRole('heading', { name: 'Inicia sesión' })).toBeVisible()
  await expect(
    page.getByText('Cuenta creada correctamente. Ya puedes iniciar sesión.'),
  ).toBeVisible()
  await expect(page.getByLabel('Usuario', { exact: true })).toHaveValue(username)

  await page.getByLabel('Contraseña', { exact: true }).fill(PASSWORD)
  await page.getByRole('button', { name: 'Ingresar' }).click()

  await expect(
    page.getByRole('heading', { name: `Hola, ${displayName} 👋` }),
  ).toBeVisible()
  const recentEmpty = page.getByRole('region', { name: 'Actividad reciente' })
  await expect(
    recentEmpty.getByText('Aún no has registrado ingresos este mes.'),
  ).toBeVisible()
  await expect(
    recentEmpty.getByRole('link', { name: 'Registrar ingreso' }),
  ).toHaveCount(0)

  const registerLink = page.getByRole('link', { name: 'Registrar ingreso' })
  await expect(registerLink).toHaveCount(1)
  await registerLink.click()
  await expect(page).toHaveURL(/\/payments$/)
  await expect(
    page.getByRole('button', { name: 'Registrar ingreso' }),
  ).toHaveCount(1)
  await expect(page.getByRole('button', { name: 'Categorías' })).toBeVisible()
  const form = page.getByRole('region', { name: 'Nuevo ingreso' })
  await expect(form).toBeVisible()
  await form.getByLabel(/Monto/).fill('150.50')
  await form.getByLabel(/Descripción/).fill(description)
  await chooseSelectOption(
    form.getByRole('combobox', { name: 'Categoría', exact: true }),
    'Jornal / trabajo diario',
  )
  await form.getByRole('button', { name: 'Guardar ingreso' }).click()

  await expect(page.getByText('Ingreso registrado.')).toBeVisible()
  await expect(page.getByRole('region', { name: 'Listado de ingresos' })).toContainText(
    description,
  )
  await expect(page.getByRole('region', { name: 'Listado de ingresos' })).toContainText(
    '150.50',
  )

  await page.getByRole('link', { name: 'Inicio' }).click()
  await expect(
    page.getByRole('heading', { name: `Hola, ${displayName} 👋` }),
  ).toBeVisible()
  const summary = page.getByRole('region', { name: 'Resumen del mes' })
  await expect(summary).toContainText('150.50')
  const recent = page.getByRole('region', { name: 'Actividad reciente' })
  await expect(recent).toContainText(description)
  await expect(recent).toContainText('150.50')
  await expect(
    recent.getByText('Aún no has registrado ingresos este mes.'),
  ).not.toBeVisible()
})
