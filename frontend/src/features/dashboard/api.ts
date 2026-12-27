import { apiGet } from '../../shared/api/client'
import type { DashboardSummary } from '../../shared/types'

export function fetchDashboardSummary(month?: string): Promise<DashboardSummary> {
  const query = month ? `?month=${encodeURIComponent(month)}` : ''
  return apiGet<DashboardSummary>(`/dashboard/summary${query}`)
}
