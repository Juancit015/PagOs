import { apiGet, apiPost } from '../../shared/api/client'
import type { Me } from '../../shared/types'

export interface LoginInput {
  username: string
  password: string
}

export interface RegisterInput {
  display_name: string
  username: string
  password: string
}

export interface ChangePasswordInput {
  current_password: string
  new_password: string
}

export function fetchMe(): Promise<Me> {
  return apiGet<Me>('/auth/me')
}

export function loginUser(input: LoginInput): Promise<Me> {
  return apiPost<Me>('/auth/login', input)
}

export function registerUser(input: RegisterInput): Promise<Me> {
  return apiPost<Me>('/auth/register', input)
}

export function logoutUser(): Promise<void> {
  return apiPost<void>('/auth/logout')
}

export function changePassword(input: ChangePasswordInput): Promise<void> {
  return apiPost<void>('/auth/change-password', input)
}
