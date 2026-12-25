import { api, initializeCsrf } from '../../../lib/api'

export interface AuthUser {
  id: number
  name: string
  email: string | null
  phone: string | null
  country_id?: number
}

export interface AuthResponse {
  data: {
    user: AuthUser
    roles: string[]
  }
  message?: string
}

export interface PhoneVerificationPendingResponse {
  data: {
    requires_phone_verification?: boolean
    verification_id: string
    phone_masked: string
    expires_at: string
  }
  message: string
}

export interface RegisterPayload {
  name: string
  phone: string
  email?: string
  password: string
  password_confirmation: string
  country_id: number
  role: 'shipper' | 'carrier' | 'forwarder' | 'business_owner'
  terms: boolean
}

export const authApi = {
  async me(): Promise<AuthResponse> {
    const { data } = await api.get<AuthResponse>('/auth/me')
    return data
  },

  async login(payload: { login: string; password: string }): Promise<AuthResponse> {
    await initializeCsrf()
    const { data } = await api.post<AuthResponse>('/auth/login', payload)
    return data
  },

  async register(payload: RegisterPayload): Promise<PhoneVerificationPendingResponse> {
    await initializeCsrf()
    const { data } = await api.post<PhoneVerificationPendingResponse>('/auth/register', payload)
    return data
  },

  async verifyPhone(payload: { verification_id: string; code: string }): Promise<AuthResponse> {
    await initializeCsrf()
    const { data } = await api.post<AuthResponse>('/auth/verify-phone', payload)
    return data
  },

  async resendPhoneCode(payload: { verification_id: string }): Promise<PhoneVerificationPendingResponse> {
    await initializeCsrf()
    const { data } = await api.post<PhoneVerificationPendingResponse>('/auth/resend-phone-code', payload)
    return data
  },

  async updateProfile(payload: { name: string; email: string | null }): Promise<AuthResponse> {
    const { data } = await api.put<AuthResponse>('/auth/profile', payload)
    return data
  },

  async requestPhoneChange(payload: { phone: string }): Promise<PhoneVerificationPendingResponse> {
    await initializeCsrf()
    const { data } = await api.post<PhoneVerificationPendingResponse>('/auth/profile/phone-change', payload)
    return data
  },

  async verifyPhoneChange(payload: { verification_id: string; code: string }): Promise<AuthResponse> {
    await initializeCsrf()
    const { data } = await api.post<AuthResponse>('/auth/profile/phone-change/verify', payload)
    return data
  },

  async updatePassword(payload: { current_password: string; password: string; password_confirmation: string }): Promise<{ message: string }> {
    await initializeCsrf()
    const { data } = await api.put<{ message: string }>('/auth/password', payload)
    return data
  },

  async requestPasswordReset(payload: { phone: string }): Promise<PhoneVerificationPendingResponse> {
    await initializeCsrf()
    const { data } = await api.post<PhoneVerificationPendingResponse>('/auth/password/forgot', payload)
    return data
  },

  async resendPasswordReset(payload: { verification_id: string }): Promise<PhoneVerificationPendingResponse> {
    await initializeCsrf()
    const { data } = await api.post<PhoneVerificationPendingResponse>('/auth/password/resend', payload)
    return data
  },

  async resetPassword(payload: { verification_id: string; code: string; password: string; password_confirmation: string }): Promise<{ message: string }> {
    await initializeCsrf()
    const { data } = await api.post<{ message: string }>('/auth/password/reset', payload)
    return data
  },

  async logout(): Promise<void> {
    await initializeCsrf()
    await api.post('/auth/logout')
  },
}
