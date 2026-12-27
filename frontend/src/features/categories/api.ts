import { apiDelete, apiGet, apiPatch, apiPost } from '../../shared/api/client'
import type { Category, CategoryListResponse } from '../../shared/types'

export interface CategoriesQuery {
  includeInactive?: boolean
}

export interface CategoryInput {
  name: string
}

export function fetchCategories(options: CategoriesQuery = {}): Promise<CategoryListResponse> {
  const query = options.includeInactive ? '?include_inactive=true' : ''
  return apiGet<CategoryListResponse>(`/categories${query}`)
}

export function createCategory(input: CategoryInput): Promise<Category> {
  return apiPost<Category>('/categories', input)
}

export function updateCategory(id: string, input: CategoryInput): Promise<Category> {
  return apiPatch<Category>(`/categories/${id}`, input)
}

export function deleteCategory(id: string): Promise<void> {
  return apiDelete<void>(`/categories/${id}`)
}
