import { useState, type FormEvent } from 'react'
import { useNavigate } from 'react-router-dom'
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { ArrowLeft, Plus } from 'lucide-react'
import { catalogApi } from '../catalog/catalogApi'
import { routesApi, type CarrierRoutePayload } from './routesApi'

const initial = {
  from_country_id: '', from_location_id: '', to_country_id: '', to_location_id: '',
  load_vehicle_type_id: '', weight_tons: '', quantity: '1',
  loading_date: new Date().toISOString().slice(0, 10), is_ready_for_loading: false,
  additional_info: '', price: '', currency: 'USD', price_negotiable: true,
}

export default function RouteFormPage() {
  const navigate = useNavigate()
  const client = useQueryClient()
  const countries = useQuery({ queryKey: ['catalog', 'countries'], queryFn: catalogApi.countries })
  const types = useQuery({ queryKey: ['catalog', 'load-vehicle-types'], queryFn: catalogApi.loadVehicleTypes })
  const [form, setForm] = useState(initial)
  const fromLocations = useQuery({ queryKey: ['catalog', 'locations', form.from_country_id], queryFn: () => catalogApi.locations(Number(form.from_country_id)), enabled: !!form.from_country_id })
  const toLocations = useQuery({ queryKey: ['catalog', 'locations', form.to_country_id], queryFn: () => catalogApi.locations(Number(form.to_country_id)), enabled: !!form.to_country_id })
  const save = useMutation({
    mutationFn: (payload: CarrierRoutePayload) => routesApi.create(payload),
    onSuccess: async () => {
      await client.invalidateQueries({ queryKey: ['my-routes'] })
      navigate('/my/offers')
    },
  })

  function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    const payload: CarrierRoutePayload = {
      from_country_id: Number(form.from_country_id),
      from_location_id: form.from_location_id ? Number(form.from_location_id) : null,
      to_country_id: Number(form.to_country_id),
      to_location_id: form.to_location_id ? Number(form.to_location_id) : null,
      load_vehicle_type_id: Number(form.load_vehicle_type_id),
      weight_tons: Number(form.weight_tons),
      quantity: Number(form.quantity),
      loading_date: form.is_ready_for_loading ? null : form.loading_date,
      is_ready_for_loading: form.is_ready_for_loading,
      additional_info: form.additional_info.trim() || null,
      price: form.price_negotiable || !form.price ? null : Number(form.price),
      currency: form.price_negotiable || !form.price ? null : form.currency,
      price_negotiable: form.price_negotiable,
    }
    save.mutate(payload)
  }

  const error = save.error as { response?: { data?: { message?: string; errors?: Record<string, string[]>; error?: { message?: string } } } } | null
  const errorText = error?.response?.data?.errors ? Object.values(error.response.data.errors).flat().join(' ') : error?.response?.data?.error?.message ?? error?.response?.data?.message ?? (save.isError ? 'Marşrutu saxlamaq mümkün olmadı.' : '')

  return (
    <div className="app-shell">
      <div className="workspace" style={{ width: '100%' }}>
        <main className="content-area"><section className="form-page">
          <div className="form-page-heading">
            <button type="button" className="outline-action" onClick={() => navigate('/my/offers')}><ArrowLeft size={16} /> Marşrutlarım</button>
            <div><span className="overline">CARRIER WORKSPACE</span><h2>Yeni marşrut əlavə et</h2><p>Marşrut məlumatlarını daxil edin. Nəqliyyat vasitəsi seçimi tələb olunmur.</p></div>
          </div>
          {countries.isLoading || types.isLoading ? <div className="my-loads-state">Məlumatlar yüklənir…</div> : (
            <form className="data-form" onSubmit={submit}>
              <section className="data-form-section"><div className="data-form-grid">
                <label className="data-field"><span>Haradan — ölkə *</span><select required value={form.from_country_id} onChange={e => { const c = countries.data?.find(x => x.id === Number(e.target.value)); setForm(s => ({ ...s, from_country_id: e.target.value, from_location_id: '', currency: c?.default_currency ?? s.currency })) }}><option value="">Ölkə seçin</option>{(countries.data ?? []).map(x => <option key={x.id} value={x.id}>{x.name}</option>)}</select></label>
                <label className="data-field"><span>Haradan — şəhər</span><select value={form.from_location_id} disabled={!form.from_country_id} onChange={e => setForm(s => ({ ...s, from_location_id: e.target.value }))}><option value="">Şəhər seçin</option>{(fromLocations.data ?? []).map(x => <option key={x.id} value={x.id}>{x.name}</option>)}</select></label>
                <label className="data-field"><span>Haraya — ölkə *</span><select required value={form.to_country_id} onChange={e => setForm(s => ({ ...s, to_country_id: e.target.value, to_location_id: '' }))}><option value="">Ölkə seçin</option>{(countries.data ?? []).map(x => <option key={x.id} value={x.id}>{x.name}</option>)}</select></label>
                <label className="data-field"><span>Haraya — şəhər</span><select value={form.to_location_id} disabled={!form.to_country_id} onChange={e => setForm(s => ({ ...s, to_location_id: e.target.value }))}><option value="">Şəhər seçin</option>{(toLocations.data ?? []).map(x => <option key={x.id} value={x.id}>{x.name}</option>)}</select></label>
                <label className="data-field"><span>Yük yeri növü *</span><select required value={form.load_vehicle_type_id} onChange={e => setForm(s => ({ ...s, load_vehicle_type_id: e.target.value }))}><option value="">Növ seçin</option>{(types.data ?? []).map(x => <option key={x.id} value={x.id}>{x.name}</option>)}</select></label>
                <label className="data-field"><span>Çəki (ton) *</span><input required type="number" min="0.01" max="100000" step="0.01" value={form.weight_tons} onChange={e => setForm(s => ({ ...s, weight_tons: e.target.value }))} /></label>
                <label className="data-field"><span>Maşın sayı *</span><input required type="number" min="1" max="1000" step="1" value={form.quantity} onChange={e => setForm(s => ({ ...s, quantity: e.target.value }))} /><small>Adi daşıyıcı üçün maksimum 1-dir.</small></label>
                <label className="data-field"><span>Yüklənməyə hazırdır</span><input type="checkbox" checked={form.is_ready_for_loading} onChange={e => setForm(s => ({ ...s, is_ready_for_loading: e.target.checked }))} /></label>
                {!form.is_ready_for_loading && <label className="data-field"><span>Yükləmə tarixi *</span><input required type="date" min={new Date().toISOString().slice(0, 10)} value={form.loading_date} onChange={e => setForm(s => ({ ...s, loading_date: e.target.value }))} /></label>}
                <label className="data-field"><span>Qiymət üsulu</span><select value={form.price_negotiable ? 'negotiable' : 'fixed'} onChange={e => setForm(s => ({ ...s, price_negotiable: e.target.value === 'negotiable', price: e.target.value === 'negotiable' ? '' : s.price }))}><option value="negotiable">Razılaşma ilə</option><option value="fixed">Sabit qiymət</option></select></label>
                {!form.price_negotiable && <label className="data-field"><span>Qiymət *</span><input required type="number" min="0.01" step="0.01" value={form.price} onChange={e => setForm(s => ({ ...s, price: e.target.value }))} /></label>}
                {!form.price_negotiable && <label className="data-field"><span>Valyuta</span><select value={form.currency} onChange={e => setForm(s => ({ ...s, currency: e.target.value }))}>{Array.from(new Set([form.currency, ...(countries.data ?? []).flatMap(c => c.default_currency ? [c.default_currency] : [])])).map(c => <option key={c} value={c}>{c}</option>)}</select></label>}
              </div>
              <label className="data-field" style={{ marginTop: 16 }}><span>Əlavə məlumat</span><textarea rows={4} maxLength={3000} value={form.additional_info} onChange={e => setForm(s => ({ ...s, additional_info: e.target.value }))} placeholder="Marşrut və daşınma ilə bağlı əlavə məlumat..." /></label>
              {errorText && <p className="auth-error" role="alert">{errorText}</p>}
              <div className="data-form-actions"><button type="button" className="outline-action" onClick={() => navigate('/my/offers')}>Ləğv et</button><button type="submit" className="primary-button" disabled={save.isPending}>{save.isPending ? 'Saxlanılır…' : <><Plus size={16} /> Marşrutu əlavə et</>}</button></div>
              </section>
            </form>
          )}
        </section></main>
      </div>
    </div>
  )
}
