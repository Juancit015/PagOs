export interface Profile {
  display_name: string
  bio: string | null
  occupation: string
  occupation_custom: string | null
  currency_code: string
  timezone: string
  locale: string
  has_avatar: boolean
  updated_at: string
}

export interface Me {
  id: string
  username: string
  is_admin: boolean
  profile: Profile
}

export interface Currency {
  code: string
  name: string
  symbol: string
  decimal_places: number
}

export interface CurrenciesResponse {
  items: Currency[]
}

export interface OccupationsResponse {
  items: string[]
}

export interface Category {
  id: string
  name: string
  is_system: boolean
  is_active: boolean
  payment_count: number
  created_at: string
  updated_at: string
}

export interface CategoryListResponse {
  items: Category[]
}

export interface PaymentCategory {
  id: string
  name: string
  is_active: boolean
}

export interface Payment {
  id: string
  amount_cents: number
  currency_code: string
  paid_on: string
  description: string | null
  category: PaymentCategory | null
  source: string
  created_at: string
  updated_at: string
}

export type PaymentSort = 'date_desc' | 'date_asc' | 'amount_desc' | 'amount_asc'

export interface PaymentListResponse {
  items: Payment[]
  total: number
  limit: number
  offset: number
  currency_code: string
  other_currency_count: number
}

export interface DashboardSummary {
  month: string
  currency_code: string
  income_cents: number
  payment_count: number
  elapsed_days: number
  days_in_month: number
  average_daily_cents: number
  projection_cents: number | null
  is_current_month: boolean
  recent_payments: Payment[]
  other_currency_count: number
}

export type StatsGranularity = 'day' | 'week' | 'month'

export interface BestDay {
  date: string
  income_cents: number
  payment_count: number
}

export interface BestWeek {
  iso_year: number
  iso_week: number
  start: string
  end: string
  income_cents: number
  payment_count: number
}

export interface BestMonth {
  month: string
  income_cents: number
  payment_count: number
}

export interface SeriesBucket {
  start: string
  end: string
  income_cents: number
  payment_count: number
}

export interface CategoryBreakdown {
  category_id: string | null
  category_name: string
  income_cents: number
  payment_count: number
  percentage_hundredths: number
}

export interface StatsComparison {
  from: string
  to: string
  income_cents: number
  payment_count: number
  difference_cents: number
  percentage_hundredths: number | null
}

export interface StatsOverview {
  from: string
  to: string
  granularity: StatsGranularity
  currency_code: string
  income_cents: number
  payment_count: number
  elapsed_days: number
  average_daily_cents: number
  best_day: BestDay | null
  best_week: BestWeek | null
  best_month: BestMonth | null
  series: SeriesBucket[]
  categories: CategoryBreakdown[]
  comparison: StatsComparison
  other_currency_count: number
}

export type ImportStatus = 'draft' | 'confirmed' | 'discarded'

export type ImportRowStatus = 'valid' | 'error' | 'duplicate' | 'imported' | 'skipped'

export interface ImportSummary {
  total: number
  valid: number
  error: number
  duplicate: number
  imported: number
  skipped: number
}

export interface ImportMapping {
  date: number | null
  amount: number | null
  description: number | null
  category: number | null
}

export interface ImportListItem {
  id: string
  original_filename: string
  status: ImportStatus
  currency_code: string
  skip_duplicates: boolean
  summary: ImportSummary
  created_at: string
  expires_at: string
  confirmed_at: string | null
}

export interface ImportDetail extends ImportListItem {
  mapping: ImportMapping
  columns: string[]
  pending_mapping: boolean
}

export interface ImportListResponse {
  items: ImportListItem[]
  total: number
  limit: number
  offset: number
}

export interface ImportRow {
  row_number: number
  raw: Record<string, string>
  parsed_date: string | null
  parsed_amount_cents: number | null
  parsed_description: string | null
  parsed_category_name: string | null
  category_id: string | null
  category_name: string | null
  status: ImportRowStatus
  error_message: string | null
  warning: string | null
  duplicate_of_payment_id: string | null
  payment_id: string | null
}

export interface ImportRowsResponse {
  items: ImportRow[]
  total: number
  limit: number
  offset: number
}
