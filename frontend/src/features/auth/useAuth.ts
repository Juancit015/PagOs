import { createContext, useContext } from 'react'

import type { Me, Profile } from '../../shared/types'
import type { LoginInput } from './api'

export interface AuthContextValue {
  user: Me | null
  isLoading: boolean
  login: (input: LoginInput) => Promise<Me>
  logout: () => Promise<void>
  applyProfile: (profile: Profile) => void
  refreshMe: () => Promise<void>
}

export const AuthContext = createContext<AuthContextValue | null>(null)

export function useAuth(): AuthContextValue {
  const context = useContext(AuthContext)
  if (!context) {
    throw new Error('useAuth debe usarse dentro de AuthProvider')
  }
  return context
}
