import { apiDelete, apiGet, apiPost, apiPostForm, apiPut } from '../../shared/api/client'
import type {
  ImportDetail,
  ImportListResponse,
  ImportMapping,
  ImportRowStatus,
  ImportRowsResponse,
} from '../../shared/types'

export interface ImportsQuery {
  limit?: number
  offset?: number
}

export interface ImportRowsQuery extends ImportsQuery {
  status?: ImportRowStatus
}

export interface ImportMappingInput {
  mapping: ImportMapping
  skip_duplicates?: boolean
}

export function uploadImport(file: File): Promise<ImportDetail> {
  const formData = new FormData()
  formData.append('file', file, file.name)
  return apiPostForm<ImportDetail>('/imports', formData)
}

export function fetchImports(options: ImportsQuery = {}): Promise<ImportListResponse> {
  const params = new URLSearchParams({
    limit: String(options.limit ?? 20),
    offset: String(options.offset ?? 0),
  })
  return apiGet<ImportListResponse>(`/imports?${params.toString()}`)
}

export function fetchImport(id: string): Promise<ImportDetail> {
  return apiGet<ImportDetail>(`/imports/${id}`)
}

export function fetchImportRows(
  id: string,
  options: ImportRowsQuery = {},
): Promise<ImportRowsResponse> {
  const params = new URLSearchParams({
    limit: String(options.limit ?? 20),
    offset: String(options.offset ?? 0),
  })
  if (options.status) params.set('status', options.status)
  return apiGet<ImportRowsResponse>(`/imports/${id}/rows?${params.toString()}`)
}

export function updateImportMapping(
  id: string,
  input: ImportMappingInput,
): Promise<ImportDetail> {
  return apiPut<ImportDetail>(`/imports/${id}/mapping`, input)
}

export function confirmImport(id: string, skipDuplicates?: boolean): Promise<ImportDetail> {
  const body = skipDuplicates === undefined ? undefined : { skip_duplicates: skipDuplicates }
  return apiPost<ImportDetail>(`/imports/${id}/confirm`, body)
}

export function discardImport(id: string): Promise<void> {
  return apiDelete<void>(`/imports/${id}`)
}
