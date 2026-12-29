import { apiGet } from '../../shared/api/client'
import type { StatsGranularity, StatsOverview } from '../../shared/types'

export interface StatsQuery {
  from?: string
  to?: string
  granularity?: StatsGranularity
}

export function fetchStatsOverview(query: StatsQuery = {}): Promise<StatsOverview> {
  const params = new URLSearchParams()
  if (query.from) params.set('from', query.from)
  if (query.to) params.set('to', query.to)
  if (query.granularity) params.set('granularity', query.granularity)
  const search = params.toString()
  return apiGet<StatsOverview>(`/stats/overview${search ? `?${search}` : ''}`)
}
