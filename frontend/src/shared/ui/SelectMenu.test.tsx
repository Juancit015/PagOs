import { fireEvent, render, screen, within } from '@testing-library/react'
import { useState } from 'react'
import { afterEach, describe, expect, it, vi } from 'vitest'

import SelectMenu, { type SelectOption } from './SelectMenu'

const OCCUPATIONS: SelectOption[] = [
  { value: 'albanil', label: 'Albañil' },
  { value: 'electricista', label: 'Electricista' },
  { value: 'gasfitero', label: 'Gasfitero' },
]

const MANY_OPTIONS: SelectOption[] = Array.from({ length: 16 }, (_, index) => ({
  value: `option-${index + 1}`,
  label: `Opción ${index + 1}`,
}))

interface HarnessProps {
  initialValue?: string
  options?: SelectOption[]
  disabled?: boolean
  invalid?: boolean
  onBlur?: () => void
}

function Harness({
  initialValue = 'albanil',
  options = OCCUPATIONS,
  disabled = false,
  invalid = false,
  onBlur,
}: HarnessProps) {
  const [value, setValue] = useState(initialValue)
  return (
    <div>
      <label htmlFor="oficio">Oficio</label>
      <SelectMenu
        id="oficio"
        value={value}
        options={options}
        onChange={setValue}
        onBlur={onBlur}
        disabled={disabled}
        invalid={invalid}
        describedBy={invalid ? 'oficio-error' : undefined}
      />
      {invalid && <p id="oficio-error">Elige un oficio válido.</p>}
      <output data-testid="value">{value}</output>
      <button type="button">Fuera</button>
    </div>
  )
}

afterEach(() => {
  vi.restoreAllMocks()
})

describe('SelectMenu', () => {
  it('abre el panel, muestra la opción seleccionada y permite elegir con clic', () => {
    render(<Harness />)

    const trigger = screen.getByRole('combobox', { name: 'Oficio' })
    expect(trigger).toHaveTextContent('Albañil')
    expect(within(trigger).getByText('Albañil')).toHaveClass('break-words')
    expect(within(trigger).getByText('Albañil')).not.toHaveClass('truncate')
    expect(trigger).toHaveAttribute('aria-expanded', 'false')
    expect(screen.queryByRole('listbox')).not.toBeInTheDocument()

    fireEvent.click(trigger)

    expect(trigger).toHaveAttribute('aria-expanded', 'true')
    expect(trigger).toHaveAttribute('aria-controls', 'oficio-listbox')
    const listbox = screen.getByRole('listbox')
    const options = within(listbox).getAllByRole('option')
    expect(options).toHaveLength(3)
    expect(options[0]).toHaveAttribute('aria-selected', 'true')
    expect(within(options[0]).getByTestId('select-menu-check')).toBeInTheDocument()
    expect(options[1]).toHaveAttribute('aria-selected', 'false')
    expect(within(options[1]).queryByTestId('select-menu-check')).not.toBeInTheDocument()

    fireEvent.click(options[1])

    expect(screen.getByTestId('value')).toHaveTextContent('electricista')
    expect(trigger).toHaveTextContent('Electricista')
    expect(trigger).toHaveAttribute('aria-expanded', 'false')
    expect(screen.queryByRole('listbox')).not.toBeInTheDocument()
  })

  it('muestra la opción seleccionada como activa al abrir', () => {
    render(<Harness initialValue="electricista" />)

    const trigger = screen.getByRole('combobox', { name: 'Oficio' })
    fireEvent.keyDown(trigger, { key: 'ArrowUp' })

    expect(trigger).toHaveAttribute('aria-activedescendant', 'oficio-option-1')
    expect(screen.getByRole('option', { name: 'Electricista' })).toHaveAttribute(
      'aria-selected',
      'true',
    )
  })

  it('permite abrir con Espacio y seleccionar con teclado usando flechas, Inicio y Fin', () => {
    render(<Harness />)

    const trigger = screen.getByRole('combobox', { name: 'Oficio' })
    trigger.focus()
    fireEvent.keyDown(trigger, { key: ' ' })
    expect(trigger).toHaveAttribute('aria-expanded', 'true')
    expect(trigger).toHaveAttribute('aria-activedescendant', 'oficio-option-0')

    fireEvent.keyDown(trigger, { key: 'ArrowDown' })
    expect(trigger).toHaveAttribute('aria-activedescendant', 'oficio-option-1')
    fireEvent.keyDown(trigger, { key: 'End' })
    expect(trigger).toHaveAttribute('aria-activedescendant', 'oficio-option-2')
    fireEvent.keyDown(trigger, { key: 'ArrowDown' })
    expect(trigger).toHaveAttribute('aria-activedescendant', 'oficio-option-0')
    fireEvent.keyDown(trigger, { key: 'ArrowUp' })
    expect(trigger).toHaveAttribute('aria-activedescendant', 'oficio-option-2')
    fireEvent.keyDown(trigger, { key: 'Home' })
    expect(trigger).toHaveAttribute('aria-activedescendant', 'oficio-option-0')

    fireEvent.keyDown(trigger, { key: 'ArrowDown' })
    fireEvent.keyDown(trigger, { key: 'Enter' })

    expect(screen.getByTestId('value')).toHaveTextContent('electricista')
    expect(trigger).toHaveTextContent('Electricista')
    expect(trigger).toHaveAttribute('aria-expanded', 'false')
    expect(trigger).toHaveFocus()
  })

  it('cierra con Escape sin cambiar la selección y devuelve el foco al disparador', () => {
    render(<Harness />)

    const trigger = screen.getByRole('combobox', { name: 'Oficio' })
    fireEvent.click(trigger)
    fireEvent.keyDown(trigger, { key: 'ArrowDown' })
    expect(trigger).toHaveAttribute('aria-activedescendant', 'oficio-option-1')

    fireEvent.keyDown(trigger, { key: 'Escape' })

    expect(trigger).toHaveAttribute('aria-expanded', 'false')
    expect(screen.getByTestId('value')).toHaveTextContent('albanil')
    expect(screen.queryByRole('listbox')).not.toBeInTheDocument()
    expect(trigger).toHaveFocus()
  })

  it('cierra con Tab sin cambiar la selección', () => {
    render(<Harness />)

    const trigger = screen.getByRole('combobox', { name: 'Oficio' })
    fireEvent.click(trigger)
    fireEvent.keyDown(trigger, { key: 'ArrowDown' })
    fireEvent.keyDown(trigger, { key: 'Tab' })

    expect(trigger).toHaveAttribute('aria-expanded', 'false')
    expect(screen.getByTestId('value')).toHaveTextContent('albanil')
  })

  it('cierra al pulsar fuera sin cambiar la selección', () => {
    render(<Harness />)

    const trigger = screen.getByRole('combobox', { name: 'Oficio' })
    fireEvent.click(trigger)
    expect(trigger).toHaveAttribute('aria-expanded', 'true')

    fireEvent.pointerDown(document.body)

    expect(trigger).toHaveAttribute('aria-expanded', 'false')
    expect(screen.getByTestId('value')).toHaveTextContent('albanil')
  })

  it('no abre cuando está deshabilitado y conserva la etiqueta seleccionada', () => {
    render(<Harness disabled />)

    const trigger = screen.getByRole('combobox', { name: 'Oficio' })
    expect(trigger).toBeDisabled()
    expect(trigger).toHaveTextContent('Albañil')

    fireEvent.click(trigger)
    fireEvent.keyDown(trigger, { key: 'ArrowDown' })

    expect(trigger).toHaveAttribute('aria-expanded', 'false')
    expect(screen.queryByRole('listbox')).not.toBeInTheDocument()
  })

  it('comunica estado inválido y queda asociado a su etiqueta', () => {
    render(<Harness invalid />)

    const trigger = screen.getByRole('combobox', { name: 'Oficio' })
    const label = screen.getByText('Oficio')
    expect(trigger).toHaveAttribute('aria-invalid', 'true')
    expect(trigger).toHaveAttribute('aria-describedby', 'oficio-error')
    expect(label).toHaveAttribute('for', 'oficio')
    trigger.focus()
    expect(trigger).toHaveFocus()
  })

  it('omite opciones deshabilitadas al navegar y no las selecciona', () => {
    const options: SelectOption[] = [
      { value: 'albanil', label: 'Albañil' },
      { value: 'electricista', label: 'Electricista', disabled: true },
      { value: 'gasfitero', label: 'Gasfitero' },
    ]
    render(<Harness options={options} />)

    const trigger = screen.getByRole('combobox', { name: 'Oficio' })
    fireEvent.keyDown(trigger, { key: 'ArrowDown' })
    expect(trigger).toHaveAttribute('aria-activedescendant', 'oficio-option-0')

    const disabledOption = screen.getByRole('option', { name: 'Electricista' })
    expect(disabledOption).toHaveAttribute('aria-disabled', 'true')
    fireEvent.click(disabledOption)
    expect(trigger).toHaveAttribute('aria-expanded', 'true')
    expect(screen.getByTestId('value')).toHaveTextContent('albanil')

    fireEvent.keyDown(trigger, { key: 'ArrowDown' })
    expect(trigger).toHaveAttribute('aria-activedescendant', 'oficio-option-2')
    fireEvent.keyDown(trigger, { key: 'Enter' })
    expect(trigger).toHaveTextContent('Gasfitero')
  })

  it('desplaza la opción activa dentro de listas largas', () => {
    const scrollIntoView = vi.fn()
    Object.defineProperty(HTMLElement.prototype, 'scrollIntoView', {
      configurable: true,
      value: scrollIntoView,
    })
    render(
      <Harness
        initialValue="option-1"
        options={MANY_OPTIONS}
      />,
    )

    const trigger = screen.getByRole('combobox', { name: 'Oficio' })
    fireEvent.click(trigger)
    expect(scrollIntoView).toHaveBeenLastCalledWith({ block: 'nearest' })

    scrollIntoView.mockClear()
    fireEvent.keyDown(trigger, { key: 'ArrowDown' })
    expect(scrollIntoView).toHaveBeenCalledWith({ block: 'nearest' })
    expect(trigger).toHaveAttribute('aria-activedescendant', 'oficio-option-1')
  })
})
