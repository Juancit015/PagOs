/**
 * Cliente HTTP mínimo para la API de PagOs.
 * Usa rutas relativas (`/api/v1`) para que la cookie de sesión sea del mismo origen.
 */
const API_BASE_URL: string = import.meta.env.VITE_API_URL ?? '/api/v1'

export class ApiError extends Error {
  readonly status: number

  constructor(status: number, message: string) {
    super(message)
    this.name = 'ApiError'
    this.status = status
  }
}

export async function apiGet<T>(path: string): Promise<T> {
  let response: Response
  try {
    response = await fetch(`${API_BASE_URL}${path}`, {
      credentials: 'include',
      headers: { Accept: 'application/json' },
    })
  } catch {
    throw new ApiError(0, 'No se pudo conectar con la API. ¿Está el backend en marcha?')
  }

  if (!response.ok) {
    throw new ApiError(response.status, `La API respondió con estado ${response.status}.`)
  }

  return (await response.json()) as T
}
