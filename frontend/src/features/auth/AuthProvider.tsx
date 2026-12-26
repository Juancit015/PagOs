import { useQuery, useQueryClient } from '@tanstack/react-query'
import { useCallback, useMemo, type ReactNode } from 'react'

import { ApiError } from '../../shared/api/client'
import type { Me, Profile } from '../../shared/types'
import { fetchMe, loginUser, logoutUser, type LoginInput } from './api'
import { AuthContext, type AuthContextValue } from './useAuth'

export function AuthProvider({ children }: { children: ReactNode }) {
  const queryClient = useQueryClient()

  const meQuery = useQuery<Me | null>({
    queryKey: ['me'],
    queryFn: async () => {
      try {
        return await fetchMe()
      } catch (error) {
        if (error instanceof ApiError && error.status === 401) return null
        throw error
      }
    },
    retry: false,
    staleTime: 30_000,
  })

  const login = useCallback(
    async (input: LoginInput): Promise<Me> => {
      const user = await loginUser(input)
      queryClient.setQueryData<Me | null>(['me'], user)
      return user
    },
    [queryClient],
  )

  const logout = useCallback(async (): Promise<void> => {
    try {
      await logoutUser()
    } finally {
      queryClient.setQueryData<Me | null>(['me'], null)
      queryClient.removeQueries({
        predicate: (query) => query.queryKey[0] !== 'me',
      })
    }
  }, [queryClient])

  const applyProfile = useCallback(
    (profile: Profile): void => {
      queryClient.setQueryData<Me | null>(['me'], (current) =>
        current ? { ...current, profile } : current,
      )
    },
    [queryClient],
  )

  const refreshMe = useCallback(async (): Promise<void> => {
    await queryClient.invalidateQueries({ queryKey: ['me'] })
  }, [queryClient])

  const value = useMemo<AuthContextValue>(
    () => ({
      user: meQuery.data ?? null,
      isLoading: meQuery.isLoading,
      login,
      logout,
      applyProfile,
      refreshMe,
    }),
    [meQuery.data, meQuery.isLoading, login, logout, applyProfile, refreshMe],
  )

  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>
}
