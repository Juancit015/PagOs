import { useEffect, useState } from 'react'

import { apiGet } from '../../shared/api/client'

export interface HealthResponse {
  status: 'ok' | 'error'
  database: 'ok' | 'unavailable'
  version: string
}

export type HealthState =
  | { status: 'loading' }
  | { status: 'ok'; data: HealthResponse }
  | { status: 'error'; message: string }

/** Consulta `GET /health` al montar el componente. */
export function useHealth(): HealthState {
  const [state, setState] = useState<HealthState>({ status: 'loading' })

  useEffect(() => {
    let active = true

    apiGet<HealthResponse>('/health')
      .then((data) => {
        if (active) setState({ status: 'ok', data })
      })
      .catch((error: unknown) => {
        if (!active) return
        const message = error instanceof Error ? error.message : 'Error inesperado.'
        setState({ status: 'error', message })
      })

    return () => {
      active = false
    }
  }, [])

  return state
}
