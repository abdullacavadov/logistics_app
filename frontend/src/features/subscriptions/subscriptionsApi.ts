import { api } from '../../lib/api'

export interface SubscriptionQuote {
  country_id: number
  country_iso2: string
  country_name: string
  base_monthly_price_usd: number
  country_multiplier: number
  subtotal: number
  automatic_discount_percent: number
  promo_discount_percent: number
  promo_code: string | null
  discount_amount_usd: number
  usd_to_azn: number
  total: number
  currency: 'USD'
  billing_period: 'monthly'
  payment_available: boolean
}

export interface SubscriptionRecord {
  id: number
  status: string
  auto_renew: boolean
  starts_at: string | null
  ends_at: string | null
  next_payment_at: string | null
  monthly_price_usd: number | string | null
  base_monthly_price_usd: number | string | null
  country_multiplier: number | string | null
  payment_card_display_name: string | null
  payment_card_brand: string | null
  payment_card_expiration: string | null
  payment_card_status: string | null
}

export interface AdminSubscriptionSettings {
  settings: { id: number; monthly_base_price_usd: number | string; monthly_place_price: number | string; forwarded_multiplier: number | string; usd_to_azn: number | string } | null
  countries: Array<{
    id: number
    iso2: string
    name: string
    subscription_multiplier: number | string
    is_active: boolean
  }>
}

export interface CheckoutResponse {
  payment_id: number
  checkout_url: string
  amount: number
  currency: 'USD'
  country_multiplier: number
}

export const subscriptionsApi = {
  async mine(): Promise<{ subscription: SubscriptionRecord | null; is_active: boolean }> {
    const { data } = await api.get<{ data: { subscription: SubscriptionRecord | null; is_active: boolean } }>('/my/subscription')
    return data.data
  },

  async quote(promoCode?: string): Promise<SubscriptionQuote> {
    const { data } = await api.get<{ data: SubscriptionQuote }>('/subscription/quote', { params: promoCode ? { promo_code: promoCode } : {} })
    return data.data
  },

  async checkout(promoCode?: string): Promise<CheckoutResponse> {
    const { data } = await api.post<{ data: CheckoutResponse }>('/subscription/checkout', { promo_code: promoCode || null })
    return data.data
  },

  async payments(): Promise<Array<{
    id: number
    amount: number | string
    currency: 'USD'
    status: string
    base_amount_usd: number | string | null
    country_multiplier: number | string | null
    country_name: string | null
    country_iso2: string | null
    attempt_number: number
    provider_status: string | null
    failure_reason: string | null
    created_at: string
    paid_at: string | null
  }>> {
    const { data } = await api.get<{ data: Array<{
      id: number
      amount: number | string
      currency: 'USD'
      status: string
      base_amount_usd: number | string | null
      country_multiplier: number | string | null
      country_name: string | null
      country_iso2: string | null
      attempt_number: number
      provider_status: string | null
      failure_reason: string | null
      created_at: string
      paid_at: string | null
    }> }>('/subscription/payments')
    return data.data
  },

  async refreshPayment(paymentId: number): Promise<{ status: string }> {
    const { data } = await api.get<{ status: string }>(`/subscription/payments/${paymentId}/refresh`)
    return data
  },

  async cancel(): Promise<{ cancelled: boolean; ends_at: string | null; message: string }> {
    const { data } = await api.post<{ data: { cancelled: boolean; ends_at: string | null; message: string } }>('/subscription/cancel')
    return data.data
  },

  async adminSettings(): Promise<AdminSubscriptionSettings> {
    const { data } = await api.get<{ data: AdminSubscriptionSettings }>('/admin/subscription-settings')
    return data.data
  },

  async updateBasePrice(settings: { monthly_base_price_usd: number; monthly_place_price: number; forwarded_multiplier: number; usd_to_azn: number }) {
    const { data } = await api.put('/admin/subscription-settings', settings)
    return data.data
  },

  async updateCountryMultiplier(countryId: number, subscription_multiplier: number) {
    const { data } = await api.put(`/admin/countries/${countryId}/subscription-multiplier`, { subscription_multiplier })
    return data.data
  },
}
