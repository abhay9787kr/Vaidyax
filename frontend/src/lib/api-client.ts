import axios, { AxiosError } from 'axios'

import { env } from '@/app/config/env'
import type { ApiErrorPayload } from '@/types/api'

const TOKEN_STORAGE_KEY = 'vaidyax_access_token'

export function getStoredToken(): string | null {
  return sessionStorage.getItem(TOKEN_STORAGE_KEY)
}

export function setStoredToken(token: string): void {
  sessionStorage.setItem(TOKEN_STORAGE_KEY, token)
}

export function clearStoredToken(): void {
  sessionStorage.removeItem(TOKEN_STORAGE_KEY)
}

type UnauthorizedHandler = () => void
let onUnauthorized: UnauthorizedHandler | null = null

export function registerUnauthorizedHandler(handler: UnauthorizedHandler): void {
  onUnauthorized = handler
}

export const apiClient = axios.create({
  baseURL: env.VITE_API_BASE_URL,
  timeout: 15000,
  headers: {
    'Content-Type': 'application/json',
  },
})

apiClient.interceptors.request.use((config) => {
  const token = getStoredToken()
  if (token) {
    config.headers.Authorization = `Bearer ${token}`
  }
  return config
})

apiClient.interceptors.response.use(
  (response) => response,
  (error: AxiosError<ApiErrorPayload>) => {
    const status = error.response?.status
    const requestUrl = error.config?.url ?? ''
    if (status === 401 && !requestUrl.includes('/auth/login') && !requestUrl.includes('/auth/register')) {
      clearStoredToken()
      onUnauthorized?.()
    }
    return Promise.reject(error)
  },
)

export function extractApiErrorMessage(error: unknown, fallback = 'Something went wrong. Please try again.'): string {
  if (axios.isAxiosError<ApiErrorPayload>(error)) {
    const apiMsg = error.response?.data?.error?.message
    if (apiMsg) return apiMsg
    if (error.code === 'ERR_NETWORK') {
      return 'Unable to reach the VaidyaX backend server. Please verify it is running.'
    }
    if (error.response?.status === 403) {
      return 'You do not have permission to perform this action.'
    }
  }
  if (error instanceof Error && error.message) {
    return error.message
  }
  return fallback
}
