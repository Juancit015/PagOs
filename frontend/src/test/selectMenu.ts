import { fireEvent, screen } from '@testing-library/react'

export function openSelectMenu(trigger: HTMLElement): HTMLElement {
  fireEvent.click(trigger)
  return screen.getByRole('listbox')
}

export function chooseSelectOption(trigger: HTMLElement, optionName: string | RegExp) {
  openSelectMenu(trigger)
  fireEvent.click(screen.getByRole('option', { name: optionName }))
}
