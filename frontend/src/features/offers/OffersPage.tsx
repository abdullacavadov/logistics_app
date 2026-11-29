import { useState, type FormEvent } from 'react'
import { useLocation, useNavigate } from 'react-router-dom'
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { MarketplaceSidebar } from '../marketplace/components/MarketplaceSidebar'
import { MarketplaceTopbar } from '../marketplace/components/MarketplaceTopbar'
import { MarketplaceMobileNav } from '../marketplace/components/MarketplaceMobileNav'
import { primaryNav, secondaryNav, pagePaths } from '../marketplace/config/navigation'
import { useAuth, useLogout } from '../auth/hooks/useAuth'
import { Plus, Pencil, Truck } from 'lucide-react'
import { catalogApi } from '../catalog/catalogApi'
import { vehiclesApi } from '../vehicles/vehiclesApi'
import { offersApi, type OfferPayload, type VehicleOffer } from './offersApi'

const blank = { vehicle_id: '', from_country_id: '', from_location_id: '', to_country_id: '', to_location_id: '', available_from: new Date().toISOString().slice(0, 10), available_to: new Date().toISOString().slice(0, 10), is_ready_for_loading: false, capacity_ton: '', capacity_m3: '', quantity: '1', load_vehicle_type_id: '', price: '', price_negotiable: true, currency: 'USD', terms: '', activate: true }
const statusLabel: Record<VehicleOffer['status'], string> = { draft: 'Qaralama', active: 'Aktiv', applied: 'Müraciət var', agreed: 'Razılaşdırılıb', busy: 'Məşğuldur', completed: 'Tamamlanıb', cancelled: 'Ləğv edilib', expired: 'Müddəti bitib' }

export default function OffersPage() {
  const navigate = useNavigate()
  const location = useLocation()
  const auth = useAuth()
  const logout = useLogout()
  const [theme, setTheme] = useState<'light' | 'dark'>('light')
  const [country, setCountry] = useState('AZ Azərbaycan')
  const [showNotices, setShowNotices] = useState(false)
  const [showMobileMenu, setShowMobileMenu] = useState(false)
  const page = Object.entries(pagePaths).find(([, path]) => path === location.pathname)?.[0] ?? 'Marşrutlarım'
  const changePage = (label: string) => { navigate(pagePaths[label] ?? '/'); setShowMobileMenu(false) }
  const client = useQueryClient()
  const offers = useQuery({ queryKey: ['my-offers'], queryFn: offersApi.mine })
  const vehicles = useQuery({ queryKey: ['vehicles'], queryFn: vehiclesApi.list })
  const countries = useQuery({ queryKey: ['catalog', 'countries'], queryFn: catalogApi.countries })
  const bodyTypes = useQuery({ queryKey: ['catalog', 'load-vehicle-types'], queryFn: catalogApi.loadVehicleTypes })
  const [form, setForm] = useState(blank)
  const [editing, setEditing] = useState<number | null>(null)
  const fromLocations = useQuery({ queryKey: ['catalog', 'locations', form.from_country_id], queryFn: () => catalogApi.locations(Number(form.from_country_id)), enabled: Boolean(form.from_country_id) })
  const toLocations = useQuery({ queryKey: ['catalog', 'locations', form.to_country_id], queryFn: () => catalogApi.locations(Number(form.to_country_id)), enabled: Boolean(form.to_country_id) })

  const refresh = async () => { await client.invalidateQueries({ queryKey: ['my-offers'] }); await client.invalidateQueries({ queryKey: ['vehicles'] }) }
  const save = useMutation({
    mutationFn: (payload: OfferPayload) => editing ? offersApi.update(editing, payload) : offersApi.create(payload),
    onSuccess: async () => { await refresh(); setForm(blank); setEditing(null) },
  })
  const activate = useMutation({ mutationFn: offersApi.activate, onSuccess: refresh })
  const cancel = useMutation({ mutationFn: offersApi.cancel, onSuccess: refresh })

  function edit(offer: VehicleOffer) {
    setEditing(offer.id)
    setForm({ vehicle_id: String(offer.vehicle_id), from_country_id: String(offer.from_country_id), from_location_id: String(offer.from_location_id ?? ''), to_country_id: String(offer.to_country_id), to_location_id: String(offer.to_location_id ?? ''), available_from: offer.available_from, available_to: offer.available_to, is_ready_for_loading: Boolean(offer.is_ready_for_loading), capacity_ton: String(Number(offer.capacity_kg ?? 0) / 1000), capacity_m3: String(offer.capacity_m3 ?? ''), quantity: String(offer.quantity ?? 1), load_vehicle_type_id: String(offer.load_vehicle_type_id ?? ''), price: String(offer.price ?? ''), price_negotiable: offer.price_negotiable ?? (offer.price == null), currency: offer.currency ?? 'USD', terms: offer.terms ?? '', activate: offer.status === 'active' })
    window.scrollTo({ top: 0, behavior: 'smooth' })
  }

  function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    const payload: OfferPayload = {
      vehicle_id: Number(form.vehicle_id || vehicles.data?.[0]?.id), from_country_id: Number(form.from_country_id),
      from_location_id: form.from_location_id ? Number(form.from_location_id) : null,
      to_country_id: Number(form.to_country_id), to_location_id: form.to_location_id ? Number(form.to_location_id) : null,
      available_from: form.is_ready_for_loading ? new Date().toISOString().slice(0, 10) : form.available_from, available_to: form.is_ready_for_loading ? new Date().toISOString().slice(0, 10) : form.available_from,
      is_ready_for_loading: form.is_ready_for_loading, capacity_kg: Number(form.capacity_ton) * 1000, capacity_m3: form.capacity_m3 ? Number(form.capacity_m3) : null, quantity: Number(form.quantity), load_vehicle_type_id: Number(form.load_vehicle_type_id),
      price: form.price_negotiable || !form.price ? null : Number(form.price), price_negotiable: form.price_negotiable, currency: form.price_negotiable || !form.price ? null : form.currency,
      activate: form.activate,
    }
    save.mutate(payload)
  }

  const error = save.error as { response?: { data?: { message?: string; error?: { message?: string } } } } | null
  const errorText = error?.response?.data?.error?.message ?? error?.response?.data?.message ?? (save.isError ? 'Təklifi yadda saxlamaq mümkün olmadı.' : '')

  return (
    <div className="app-shell" data-theme={theme}>
      <MarketplaceSidebar theme={theme} page={page} onNavigate={changePage} />
      <div className="workspace">
        <MarketplaceTopbar page={page} theme={theme} country={country} onCountryChange={setCountry} onNavigate={changePage} onToggleTheme={() => setTheme(value => value === 'light' ? 'dark' : 'light')} showNotices={showNotices} onToggleNotices={() => setShowNotices(value => !value)} onLogin={() => navigate('/login')} userName={auth.data?.data.user.name ?? null} onLogout={() => logout.mutate()} onToggleMobileMenu={() => setShowMobileMenu(value => !value)} />
        {showMobileMenu && (
          <div className="mobile-menu-panel">
            {[...primaryNav, ...secondaryNav].map(({ label, icon: Icon }) => (
              <button key={label} onClick={() => changePage(label)}>
                <Icon size={18} />
                {label}
              </button>
            ))}
          </div>
        )}
        <main className="content-area"><section className="form-page">
          <div className="form-page-heading"><div><span className="overline">CARRIER WORKSPACE</span><h2>{editing ? 'Təklifi redaktə et' : 'Yeni daşıma təklifi'}</h2><p>Marşrut, yükləmə tarixi, tutum və təklif etdiyiniz nəqliyyat vasitələrinin sayını daxil edin.</p></div></div>
          {vehicles.isLoading || countries.isLoading || bodyTypes.isLoading ? <div className="my-loads-state">Məlumatlar yüklənir…</div> : !vehicles.data?.length ? <div className="my-loads-state"><Truck size={30} /><strong>Əvvəlcə nəqliyyat vasitəsi əlavə edin</strong><p>Daşıma təklifi yaratmaq üçün aktiv vasitəniz olmalıdır.</p><button type="button" className="primary-button" onClick={() => navigate("/my/vehicles")}>Nəqliyyat vasitəsi əlavə et</button></div> : (
            <form className="data-form" onSubmit={submit}><section className="data-form-section"><div className="data-form-grid">
              
              <label className="data-field"><span>Başlanğıc ölkə *</span><select required value={form.from_country_id} onChange={e => { const selected = countries.data?.find(country => country.id === Number(e.target.value)); setForm(s => ({ ...s, from_country_id: e.target.value, from_location_id: '', currency: selected?.default_currency ?? s.currency })) }}><option value="">Ölkə seçin</option>{(countries.data ?? []).map(x => <option key={x.id} value={x.id}>{x.name}</option>)}</select></label>
              <label className="data-field"><span>Yükləmə şəhəri *</span><select required value={form.from_location_id} disabled={!form.from_country_id} onChange={e => setForm(s => ({ ...s, from_location_id: e.target.value }))}><option value="">Şəhər seçin</option>{(fromLocations.data ?? []).map(x => <option key={x.id} value={x.id}>{x.name}</option>)}</select></label>
              <label className="data-field"><span>Təyinat ölkəsi *</span><select required value={form.to_country_id} onChange={e => setForm(s => ({ ...s, to_country_id: e.target.value, to_location_id: '' }))}><option value="">Ölkə seçin</option>{(countries.data ?? []).map(x => <option key={x.id} value={x.id}>{x.name}</option>)}</select></label>
              <label className="data-field"><span>Təyinat şəhəri *</span><select required value={form.to_location_id} disabled={!form.to_country_id} onChange={e => setForm(s => ({ ...s, to_location_id: e.target.value }))}><option value="">Şəhər seçin</option>{(toLocations.data ?? []).map(x => <option key={x.id} value={x.id}>{x.name}</option>)}</select></label>
              <label className="data-field"><span>Yükləməyə hazırdır</span><input type="checkbox" checked={form.is_ready_for_loading} onChange={e => setForm(s => ({ ...s, is_ready_for_loading: e.target.checked }))} /></label>{!form.is_ready_for_loading && <label className="data-field"><span>Yükləmə tarixi *</span><input type="date" required min={new Date().toISOString().slice(0, 10)} value={form.available_from} onChange={e => setForm(s => ({ ...s, available_from: e.target.value, available_to: e.target.value > s.available_to ? e.target.value : s.available_to }))} /></label>}
              <label className="data-field"><span>Çəki tutumu (ton) *</span><input required type="number" min="0.01" step="0.01" value={form.capacity_ton} onChange={e => setForm(s => ({ ...s, capacity_ton: e.target.value }))} /></label>
              <label className="data-field"><span>Həcm (m³)</span><input type="number" min="0.01" step="0.01" value={form.capacity_m3} onChange={e => setForm(s => ({ ...s, capacity_m3: e.target.value }))} /></label>
              <label className="data-field"><span>Nəqliyyat vasitələrinin sayı *</span><input required type="number" min="1" max="1000" step="1" value={form.quantity} onChange={e => setForm(s => ({ ...s, quantity: e.target.value }))} /></label>
              <label className="data-field"><span>Yük yeri növü *</span><select required value={form.load_vehicle_type_id} onChange={e => setForm(s => ({ ...s, load_vehicle_type_id: e.target.value }))}><option value="">Növ seçin</option>{(bodyTypes.data ?? []).map(x => <option key={x.id} value={x.id}>{x.name}</option>)}</select></label>
              <label className="data-field"><span>Qiymət təyin etmə üsulu</span><select value={form.price_negotiable ? "negotiable" : "fixed"} onChange={e => setForm(s => ({ ...s, price_negotiable: e.target.value === "negotiable", price: e.target.value === "negotiable" ? "" : s.price }))}><option value="negotiable">Razılaşma yolu ilə</option><option value="fixed">Sabit qiymət</option></select></label>{!form.price_negotiable && <label className="data-field"><span>Sabit qiymət *</span><input required type="number" min="0.01" step="0.01" value={form.price} onChange={e => setForm(s => ({ ...s, price: e.target.value }))} /></label>}
              <label className="data-field"><span>Valyuta</span><select value={form.currency} onChange={e => setForm(s => ({ ...s, currency: e.target.value }))}>{Array.from(new Set([form.currency, ...(countries.data ?? []).flatMap(country => country.default_currency ? [country.default_currency] : [])])).map(currency => <option key={currency} value={currency}>{currency}</option>)}</select></label>
              
            </div>{!editing && <div className="data-checkbox-row"><label><input type="checkbox" checked={form.activate} onChange={e => setForm(s => ({ ...s, activate: e.target.checked }))} /> Yadda saxladıqdan sonra aktiv et</label></div>}
            {errorText && <p className="auth-error" role="alert">{errorText}</p>}
            <div className="data-form-actions">{editing && <button type="button" className="outline-action" onClick={() => { setForm(blank); setEditing(null) }}>Ləğv et</button>}<button type="submit" className="primary-button" disabled={save.isPending}>{save.isPending ? 'Saxlanılır…' : <><Plus size={16} /> {editing ? 'Dəyişiklikləri saxla' : 'Təklif yarat'}</>}</button></div>
            </section></form>
          )}
          <section className="my-loads-section"><div className="my-loads-section-heading"><div><h3>Təkliflərim</h3><p>{offers.data?.length ?? 0} təklif</p></div><button className="my-loads-refresh" onClick={() => offers.refetch()} disabled={offers.isFetching}>Yenilə</button></div>
            {offers.isLoading ? <div className="my-loads-state">Təkliflər yüklənir…</div> : offers.isError ? <div className="my-loads-state">Təklifləri əldə etmək mümkün olmadı.</div> : !offers.data?.length ? <div className="my-loads-state">Hələ daşıma təklifiniz yoxdur.</div> : <div className="my-loads-list">{offers.data.map(offer => <article className="my-load-card" key={offer.id}><div className="my-load-card-main"><div className="my-load-card-top"><span className="my-load-id">OFR-{offer.id}</span><span className="my-load-status status-published">{statusLabel[offer.status]}</span></div><h4>{vehicles.data?.find(v => v.id === offer.vehicle_id)?.name ?? 'Nəqliyyat vasitəsi'}</h4><div className="my-load-route"><strong>{countries.data?.find(x => x.id === offer.from_country_id)?.name ?? '—'}</strong><span>→</span><strong>{countries.data?.find(x => x.id === offer.to_country_id)?.name ?? '—'}</strong></div><div className="my-load-meta"><span>{offer.is_ready_for_loading ? 'Yükləməyə hazırdır' : offer.available_from}</span><span>{(Number(offer.capacity_kg ?? 0) / 1000).toLocaleString('az-AZ')} ton · {offer.capacity_m3 ?? '—'} m³ · {offer.quantity ?? 1} nəqliyyat vasitəsi · {offer.load_vehicle_type_name ?? 'Yük yeri növü'}<br />{offer.price_negotiable || offer.price === null ? 'Qiymət razılaşma ilə' : `${Number(offer.price).toLocaleString('az-AZ')} ${offer.currency ?? ''}`}</span></div></div><div className="my-load-actions">{['draft', 'active'].includes(offer.status) && <button className="outline-action" onClick={() => edit(offer)}><Pencil size={14} /> Redaktə</button>}{offer.status === 'draft' && <button className="outline-action" disabled={activate.isPending} onClick={() => activate.mutate(offer.id)}>Aktiv et</button>}{['draft', 'active', 'applied'].includes(offer.status) && <button className="outline-action is-danger" disabled={cancel.isPending} onClick={() => cancel.mutate(offer.id)}>Ləğv et</button>}</div></article>)}</div>}
          </section>
        </section></main>
      </div>
      <MarketplaceMobileNav page={page} onNavigate={changePage} onToggleMore={() => setShowMobileMenu(value => !value)} />
    </div>
  )
}
