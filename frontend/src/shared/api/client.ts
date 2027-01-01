/**
 * Cliente HTTP de PagOs.
 * Usa rutas relativas (`/api/v1`) para que la cookie de sesión sea del mismo origen.
 */
const API_BASE_URL: string = import.meta.env.VITE_API_URL ?? '/api/v1'

export function apiUrl(path: string): string {
  return `${API_BASE_URL}${path}`
}

export class ApiError extends Error {
  readonly status: number
  readonly code: string

  constructor(status: number, code: string, message: string) {
    super(message)
    this.name = 'ApiError'
    this.status = status
    this.code = code
  }
}

interface RequestOptions {
  method?: string
  body?: unknown
  formData?: FormData
}

async function request<T>(path: string, options: RequestOptions = {}): Promise<T> {
  const headers = new Headers()
  headers.set('Accept', 'application/json')
  const init: RequestInit = {
    method: options.method ?? 'GET',
    credentials: 'include',
    headers,
  }

  if (options.formData) {
    init.body = options.formData
  } else if (options.body !== undefined) {
    headers.set('Content-Type', 'application/json')
    init.body = JSON.stringify(options.body)
  }

  let response: Response
  try {
    response = await fetch(apiUrl(path), init)
  } catch {
    throw new ApiError(
      0,
      'network_error',
      'No se pudo conectar con la API. ¿Está el backend en marcha?',
    )
  }

  if (!response.ok) {
    let code = 'http_error'
    let message = `La API respondió con estado ${response.status}.`
    try {
      const payload = (await response.json()) as { code?: unknown; message?: unknown }
      if (typeof payload.code === 'string') code = payload.code
      if (typeof payload.message === 'string') message = payload.message
    } catch {
      // La respuesta de error no era JSON; se conserva el mensaje genérico.
    }
    throw new ApiError(response.status, code, message)
  }

  if (response.status === 204) {
    return undefined as T
  }
  return (await response.json()) as T
}

export function apiGet<T>(path: string): Promise<T> {
  return request<T>(path)
}

export function apiPost<T>(path: string, body?: unknown): Promise<T> {
  return request<T>(path, { method: 'POST', body })
}

export function apiPatch<T>(path: string, body: unknown): Promise<T> {
  return request<T>(path, { method: 'PATCH', body })
}

export function apiPut<T>(path: string, body: unknown): Promise<T> {
  return request<T>(path, { method: 'PUT', body })
}

export function apiPutForm<T>(path: string, formData: FormData): Promise<T> {
  return request<T>(path, { method: 'PUT', formData })
}

export function apiPostForm<T>(path: string, formData: FormData): Promise<T> {
  return request<T>(path, { method: 'POST', formData })
}

export function apiErrorMessage(error: unknown, fallback: string): string {
  return error instanceof ApiError ? error.message : fallback
}

export function apiDelete<T = void>(path: string): Promise<T> {
  return request<T>(path, { method: 'DELETE' })
}
