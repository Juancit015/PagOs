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
