import { apiGet, apiPatch, apiPutForm, apiDelete, apiUrl } from '../../shared/api/client'
import type { CurrenciesResponse, OccupationsResponse, Profile } from '../../shared/types'

export interface ProfileUpdateInput {
  display_name: string
  bio: string | null
  occupation: string
  occupation_custom: string | null
  currency_code: string
  timezone: string
  locale: string
}

export function fetchProfile(): Promise<Profile> {
  return apiGet<Profile>('/profile')
}

export function updateProfile(input: ProfileUpdateInput): Promise<Profile> {
  return apiPatch<Profile>('/profile', input)
}

export function uploadAvatar(file: File): Promise<Profile> {
  const formData = new FormData()
  formData.append('file', file)
  return apiPutForm<Profile>('/profile/avatar', formData)
}

export function deleteAvatar(): Promise<void> {
  return apiDelete<void>('/profile/avatar')
}

export function avatarUrl(profile: Profile): string {
  return `${apiUrl('/profile/avatar')}?v=${encodeURIComponent(profile.updated_at)}`
}

export function fetchCurrencies(): Promise<CurrenciesResponse> {
  return apiGet<CurrenciesResponse>('/meta/currencies')
}

export function fetchOccupations(): Promise<OccupationsResponse> {
  return apiGet<OccupationsResponse>('/meta/occupations')
}
