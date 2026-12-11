import { api } from '../../lib/api'

export interface CarrierRoute {
  id: number
  user_id: number
  from_country_id: number
  from_location_id: number | null
  to_country_id: number | null
  to_location_id: number | null
  from_country_name?: string
  from_location_name?: string | null
  to_country_name?: string | null
  to_location_name?: string | null
  load_vehicle_type_id: number
  load_vehicle_type_name?: string
  weight_tons: number | string
  quantity: number
  loading_date: string | null
  is_ready_for_loading: boolean
  additional_info: string | null
  price: number | string | null
  currency: string | null
  price_negotiable: boolean
  status: 'pending_moderation' | 'active' | 'rejected' | 'cancelled'
}

export interface CarrierRoutePayload {
  from_country_id: number
  from_location_id: number | null
  to_country_id: number | null
  to_location_id: number | null
  load_vehicle_type_id: number
  weight_tons: number
  quantity: number
  loading_date: string | null
  is_ready_for_loading: boolean
  additional_info: string | null
  price: number | null
  currency: string | null
  price_negotiable: boolean
}

export const routesApi = {
  async mine(): Promise<CarrierRoute[]> {
    const { data } = await api.get<{ data: CarrierRoute[] }>('/my/routes')
    return data.data
  },
  async create(payload: CarrierRoutePayload): Promise<CarrierRoute> {
    const { data } = await api.post<{ data: CarrierRoute }>('/routes', payload)
    return data.data
  },
  async update(id: number, payload: CarrierRoutePayload): Promise<CarrierRoute> {
    const { data } = await api.put<{ data: CarrierRoute }>(`/routes/${id}`, payload)
    return data.data
  },
  async cancel(id: number): Promise<void> {
    await api.post(`/routes/${id}/cancel`)
  },
}
