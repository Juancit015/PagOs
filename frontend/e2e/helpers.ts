import { expect, type Locator } from '@playwright/test'

export async function chooseSelectOption(trigger: Locator, optionName: string) {
  await trigger.click()
  const listbox = trigger.page().getByRole('listbox')
  await expect(listbox).toBeVisible()
  await listbox.getByRole('option', { name: optionName, exact: true }).click()
}
