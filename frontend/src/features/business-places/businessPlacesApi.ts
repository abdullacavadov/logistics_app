import { api } from '../../lib/api'

export type PlaceSocial = { platform: string; url: string }
export type BusinessPlace = {
  id: number; category_id: number; category_name?: string; name: string; description?: string | null
  country_id: number; country_name?: string; location_id?: number | null; city_name?: string | null
  address: string; lat: number | string; lng: number | string; phone: string; email?: string | null
  socials?: PlaceSocial[] | null; website?: string | null; status: string
  subscription?: { status: string; ends_at?: string | null; monthly_price_usd?: number | string | null } | null; monthly_price_usd?: number | string
}
export type PlacePayload = Omit<BusinessPlace, 'id'|'status'|'subscription'|'category_name'|'country_name'|'city_name'>

export type PlaceCheckoutQuote = { place_id:number; base_price_usd:number; country_multiplier:number; subtotal_usd:number; automatic_discount_percent:number; promo_discount_percent:number; promo_code:string|null; discount_amount_usd:number; total:number; currency:'USD' }

export const businessPlacesApi = {
  async categories() { return (await api.get<{data:Array<{id:number;name:string}>}>('/business-place-categories')).data.data },
  async mine() { return (await api.get<{data:BusinessPlace[]}>('/my/business-places')).data.data },
  async create(payload: PlacePayload) { return (await api.post<{data:BusinessPlace}>('/business-places',payload)).data.data },
  async update(id:number,payload:Partial<PlacePayload>) { return (await api.put<{data:BusinessPlace}>(`/business-places/${id}`,payload)).data.data },
  async deactivate(id:number) { return api.delete(`/business-places/${id}`) },
  async quote(id:number,promo_code?:string) { return (await api.get<{data:PlaceCheckoutQuote}>(`/business-places/${id}/quote`,{ params: { promo_code } })).data.data },
  async checkout(id:number,promo_code?:string) { return (await api.post<{data:{payment_id:number;checkout_url:string;amount:number;currency:'USD'}}>(`/business-places/${id}/checkout`,{promo_code})).data.data },
}
