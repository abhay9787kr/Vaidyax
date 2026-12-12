import { apiClient } from '@/lib/api-client'
import type { ApiResponse, TokenResponse, UserPublic } from '@/types/api'

export interface LoginPayload {
  email: string
  password: string
}

export interface RegisterPayload {
  full_name: string
  email: string
  phone: string
  password: string
  role: 'patient'
}

export const authService = {
  async login(payload: LoginPayload): Promise<TokenResponse> {
    const res = await apiClient.post<ApiResponse<TokenResponse>>('/auth/login', payload)
    return res.data.data
  },

  async register(payload: RegisterPayload): Promise<TokenResponse> {
    const res = await apiClient.post<ApiResponse<TokenResponse>>('/auth/register', payload)
    return res.data.data
  },

  async getMe(): Promise<UserPublic> {
    const res = await apiClient.get<ApiResponse<UserPublic>>('/auth/me')
    return res.data.data
  },
}
