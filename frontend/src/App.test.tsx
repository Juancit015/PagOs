import { render, screen } from '@testing-library/react'
import { afterEach, describe, expect, it, vi } from 'vitest'

import App from './App'

function mockFetch(implementation: () => Promise<Response>) {
  vi.stubGlobal('fetch', vi.fn(implementation))
}

afterEach(() => {
  vi.unstubAllGlobals()
})

describe('App', () => {
  it('muestra la bienvenida y el estado de la API cuando responde correctamente', async () => {
    mockFetch(async () =>
      new Response(JSON.stringify({ status: 'ok', database: 'ok', version: '0.1.0' }), {
        status: 200,
        headers: { 'Content-Type': 'application/json' },
      }),
    )

    render(<App />)

    expect(screen.getByRole('heading', { name: 'Bienvenido a PagOs' })).toBeInTheDocument()
    expect(await screen.findByText(/API conectada/)).toBeInTheDocument()
    expect(screen.getByText(/versión 0\.1\.0/)).toBeInTheDocument()
    expect(fetch).toHaveBeenCalledWith(
      '/api/v1/health',
      expect.objectContaining({ credentials: 'include' }),
    )
  })

  it('informa cuando la API no está disponible', async () => {
    mockFetch(async () => {
      throw new TypeError('Failed to fetch')
    })

    render(<App />)

    expect(await screen.findByText('API no disponible')).toBeInTheDocument()
    expect(screen.getByText(/No se pudo conectar con la API/)).toBeInTheDocument()
  })
})
