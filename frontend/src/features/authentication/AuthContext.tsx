import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useState,
  type PropsWithChildren,
} from 'react'
import { useQueryClient } from '@tanstack/react-query'

import {
  clearStoredToken,
  getStoredToken,
  registerUnauthorizedHandler,
  setStoredToken,
} from '@/lib/api-client'
import { authService, type LoginPayload, type RegisterPayload } from '@/services/auth.service'
import type { UserPublic } from '@/types/api'

interface AuthContextValue {
  user: UserPublic | null
  isAuthenticated: boolean
  isInitializing: boolean
  login: (payload: LoginPayload) => Promise<UserPublic>
  register: (payload: RegisterPayload) => Promise<UserPublic>
  logout: () => void
  refreshUser: () => Promise<void>
}

const AuthContext = createContext<AuthContextValue | null>(null)

export function AuthProvider({ children }: PropsWithChildren) {
  const queryClient = useQueryClient()
  const [user, setUser] = useState<UserPublic | null>(null)
  const [isInitializing, setIsInitializing] = useState<boolean>(() => Boolean(getStoredToken()))

  const logout = useCallback(() => {
    clearStoredToken()
    setUser(null)
    queryClient.clear()
  }, [queryClient])

  const refreshUser = useCallback(async () => {
    const token = getStoredToken()
    if (!token) {
      setUser(null)
      setIsInitializing(false)
      return
    }
    try {
      const me = await authService.getMe()
      setUser(me)
    } catch {
      clearStoredToken()
      setUser(null)
    } finally {
      setIsInitializing(false)
    }
  }, [])

  useEffect(() => {
    registerUnauthorizedHandler(() => {
      setUser(null)
      queryClient.clear()
    })
    if (getStoredToken()) {
      void refreshUser()
    }
  }, [queryClient, refreshUser])

  const login = useCallback(async (payload: LoginPayload): Promise<UserPublic> => {
    const res = await authService.login(payload)
    setStoredToken(res.access_token)
    setUser(res.user)
    return res.user
  }, [])

  const register = useCallback(async (payload: RegisterPayload): Promise<UserPublic> => {
    const res = await authService.register(payload)
    setStoredToken(res.access_token)
    setUser(res.user)
    return res.user
  }, [])

  const value = useMemo<AuthContextValue>(
    () => ({
      user,
      isAuthenticated: Boolean(user),
      isInitializing,
      login,
      register,
      logout,
      refreshUser,
    }),
    [user, isInitializing, login, register, logout, refreshUser],
  )

  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>
}

export function useAuth(): AuthContextValue {
  const ctx = useContext(AuthContext)
  if (!ctx) {
    throw new Error('useAuth must be used inside AuthProvider')
  }
  return ctx
}
