import { api } from '../../lib/api'

export type PlaceSocial = { platform: string; url: string }
export type PlaceImage = { id: number; url: string; sort_order: number }
export type BusinessPlace = {
  id: number; category_id: number; category_name?: string; name: string; description?: string | null
  country_id: number; country_name?: string; location_id?: number | null; city_name?: string | null
  address: string; lat: number | string; lng: number | string; phone: string; email?: string | null
  socials?: PlaceSocial[] | null; website?: string | null; status: string; images?: PlaceImage[]
  subscription?: { status: string; ends_at?: string | null; monthly_price_usd?: number | string | null } | null; monthly_price_usd?: number | string
}
export type PlacePayload = Omit<BusinessPlace, 'id'|'status'|'subscription'|'category_name'|'country_name'|'city_name'|'images'>

export type PlaceCheckoutQuote = { place_id:number; base_price_usd:number; country_multiplier:number; subtotal_usd:number; automatic_discount_percent:number; promo_discount_percent:number; promo_code:string|null; discount_amount_usd:number; total:number; currency:'USD' }

function appendPayload(form: FormData, payload: Partial<PlacePayload>) {
  Object.entries(payload).forEach(([key, value]) => {
    if (key === 'socials') {
      const socials = value as PlaceSocial[] | null
      if (!socials?.length) { form.append('socials', ''); return }
      socials.forEach((social, index) => {
        form.append('socials[' + index + '][platform]', social.platform)
        form.append('socials[' + index + '][url]', social.url)
      })
    } else {
      form.append(key, value === null || value === undefined ? '' : String(value))
    }
  })
}

export const businessPlacesApi = {
  async categories() { return (await api.get<{data:Array<{id:number;name:string}>}>('/business-place-categories')).data.data },
  async mine() { return (await api.get<{data:BusinessPlace[]}>('/my/business-places')).data.data },
  async create(payload: PlacePayload, images: File[]) {
    const form = new FormData()
    appendPayload(form, payload)
    images.forEach((file) => form.append('images[]', file))
    return (await api.post<{data:BusinessPlace}>('/business-places', form, { headers: { 'Content-Type': 'multipart/form-data' } })).data.data
  },
  async update(id:number, payload:Partial<PlacePayload>, imageItems:Array<{id?:number;file?:File}>) {
    const form = new FormData()
    appendPayload(form, payload)
    let fileIndex = 0
    const order = imageItems.map((item) => {
      if (item.id) return 'existing:' + item.id
      if (item.file) {
        form.append('images[]', item.file)
        return 'new:' + fileIndex++
      }
      return ''
    })
    form.append('image_order', JSON.stringify(order))
    form.append('_method', 'PUT')
    return (await api.post<{data:BusinessPlace}>('/business-places/' + id, form, { headers: { 'Content-Type': 'multipart/form-data' } })).data.data
  },
  async deactivate(id:number) { return api.delete('/business-places/' + id) },
  async quote(id:number,promo_code?:string) { return (await api.get<{data:PlaceCheckoutQuote}>('/business-places/' + id + '/quote',{ params: { promo_code } })).data.data },
  async checkout(id:number,promo_code?:string) { return (await api.post<{data:{payment_id:number;checkout_url:string;amount:number;currency:'USD'}}>('/business-places/' + id + '/checkout',{promo_code})).data.data },
}
