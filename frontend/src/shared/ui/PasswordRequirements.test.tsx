import { render, screen, within } from '@testing-library/react'
import { describe, expect, it } from 'vitest'

import PasswordRequirements from './PasswordRequirements'

const requirements = [
  { id: 'minLength', label: 'Al menos 8 caracteres', met: true },
  { id: 'uppercase', label: 'Al menos una letra mayúscula', met: false },
  { id: 'confirmation', label: 'Confirmar tu contraseña', met: false },
]

describe('PasswordRequirements', () => {
  it('muestra los requisitos en orden con estado visual y accesible', () => {
    render(<PasswordRequirements id="requisitos" requirements={requirements} />)

    const list = screen.getByRole('list', { name: 'Requisitos de contraseña' })
    expect(list).toHaveAttribute('id', 'requisitos')

    const items = within(list).getAllByRole('listitem')
    expect(items).toHaveLength(3)
    expect(items[0]).toHaveTextContent('Al menos 8 caracteres')
    expect(items[0]).toHaveTextContent('Cumplido')
    expect(items[0]).toHaveAttribute('data-met', 'true')
    expect(within(items[0]).getByTestId('password-requirement-check')).toBeInTheDocument()

    expect(items[1]).toHaveTextContent('Al menos una letra mayúscula')
    expect(items[1]).toHaveTextContent('Pendiente')
    expect(items[1]).toHaveAttribute('data-met', 'false')
    expect(within(items[1]).getByTestId('password-requirement-pending')).toBeInTheDocument()

    expect(items[2]).toHaveTextContent('Confirmar tu contraseña')
    expect(items[2]).toHaveTextContent('Pendiente')
  })

  it('actualiza los indicadores cuando cambia el estado de los requisitos', () => {
    const { rerender } = render(
      <PasswordRequirements id="requisitos" requirements={requirements} />,
    )

    expect(screen.getAllByTestId('password-requirement-check')).toHaveLength(1)

    rerender(
      <PasswordRequirements
        id="requisitos"
        requirements={requirements.map((requirement) => ({ ...requirement, met: true }))}
      />,
    )

    expect(screen.getAllByTestId('password-requirement-check')).toHaveLength(3)
    expect(screen.queryByTestId('password-requirement-pending')).not.toBeInTheDocument()
    expect(screen.getAllByText('Cumplido')).toHaveLength(3)
    expect(screen.queryByText('Pendiente')).not.toBeInTheDocument()
  })
})
