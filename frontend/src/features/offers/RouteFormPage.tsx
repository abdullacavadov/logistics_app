import { useMemo, useState, type FormEvent } from 'react'
import { Link, useNavigate } from 'react-router-dom'
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { Check, ChevronDown, MapPin, Plus, Search, X, ArrowLeft } from 'lucide-react'
import { catalogApi, type Country, type LoadVehicleType } from '../catalog/catalogApi'
import { routesApi, type CarrierRoutePayload } from './routesApi'
import logoLight from '../../assets/img/logo-light.png'
import '../loads/load-body-picker.css'
import './route-form.css'

const today = () => {
  const d = new Date()
  return [d.getFullYear(), String(d.getMonth() + 1).padStart(2, '0'), String(d.getDate()).padStart(2, '0')].join('-')
}

const initial = {
  from_country_id: '', from_location_id: '', to_country_id: '', to_location_id: '',
  load_vehicle_type_id: '', weight_tons: '', quantity: '1',
  loading_date: today(), is_ready_for_loading: false,
  additional_info: '', price: '', currency: 'USD', price_negotiable: true,
}

const categoryLabels: Record<string, string> = {
  tent: 'Tent', mega_tent: 'Mega tent', refrigerator: 'Soyuduculu',
  car_carrier: 'Avtodaşıyan', low_loader: 'Alçaq platformalı',
  container_carrier: 'Konteyner daşıyıcı', other: 'Digər',
}

const imageUrls = import.meta.glob('../../assets/img/vehicle-types/*', {
  eager: true, import: 'default', query: '?url',
}) as Record<string, string>

function getTypeImage(path?: string | null) {
  if (!path) return undefined
  const filename = path.replace(/\\\\/g, '/').split('/').pop()?.toLowerCase()
  return Object.entries(imageUrls).find(([key]) => key.split('/').pop()?.toLowerCase() === filename)?.[1]
}

export default function RouteFormPage() {
  const navigate = useNavigate()
  const client = useQueryClient()
  const countries = useQuery({ queryKey: ['catalog', 'countries'], queryFn: catalogApi.countries })
  const types = useQuery({ queryKey: ['catalog', 'load-vehicle-types'], queryFn: catalogApi.loadVehicleTypes })
  const [form, setForm] = useState(initial)
  const [countryTarget, setCountryTarget] = useState<'from' | 'to' | null>(null)
  const [countrySearch, setCountrySearch] = useState('')
  const [bodyModalOpen, setBodyModalOpen] = useState(false)
  const [bodySearch, setBodySearch] = useState('')
  const [activeCategory, setActiveCategory] = useState<string | null>(null)

  const fromLocations = useQuery({
    queryKey: ['catalog', 'locations', form.from_country_id],
    queryFn: () => catalogApi.locations(Number(form.from_country_id)),
    enabled: !!form.from_country_id,
  })
  const toLocations = useQuery({
    queryKey: ['catalog', 'locations', form.to_country_id],
    queryFn: () => catalogApi.locations(Number(form.to_country_id)),
    enabled: !!form.to_country_id,
  })
  const countryList = countries.data ?? []
  const bodyList = types.data ?? []
  const selectedType = bodyList.find(x => String(x.id) === form.load_vehicle_type_id)
  const selectedFromCountry = countryList.find(x => String(x.id) === form.from_country_id)
  const selectedToCountry = countryList.find(x => String(x.id) === form.to_country_id)

  const groups = useMemo(() => {
    const grouped = new Map<string, LoadVehicleType[]>()
    bodyList.forEach(item => grouped.set(item.category, [...(grouped.get(item.category) ?? []), item]))
    return Array.from(grouped, ([key, items]) => ({
      key, label: categoryLabels[key] ?? key.replaceAll('_', ' '),
      image: getTypeImage(items[0]?.image_path), items,
    }))
  }, [bodyList])
  const filteredCountries = countryList.filter(x => x.name.toLocaleLowerCase().includes(countrySearch.toLocaleLowerCase()))
  const filteredGroups = groups.filter(g => g.label.toLocaleLowerCase().includes(bodySearch.toLocaleLowerCase()) || g.items.some(x => x.name.toLocaleLowerCase().includes(bodySearch.toLocaleLowerCase())))
  const activeGroup = groups.find(g => g.key === activeCategory)
  const activeItems = activeGroup && (!bodySearch.trim() || activeGroup.label.toLocaleLowerCase().includes(bodySearch.toLocaleLowerCase())) ? activeGroup.items : activeGroup?.items.filter(x => x.name.toLocaleLowerCase().includes(bodySearch.toLocaleLowerCase())) ?? []

  const save = useMutation({
    mutationFn: (payload: CarrierRoutePayload) => routesApi.create(payload),
    onSuccess: async (createdRoute) => {
      client.setQueryData<import('./routesApi').CarrierRoute[]>(['my-routes'], current => [createdRoute, ...(current ?? []).filter(route => route.id !== createdRoute.id)])
      await client.invalidateQueries({ queryKey: ['my-routes'] })
      navigate('/my/routes')
    },
  })

  function set<K extends keyof typeof initial>(key: K, value: (typeof initial)[K]) {
    setForm(current => ({ ...current, [key]: value }))
  }

  function chooseCountry(country: Country) {
    if (countryTarget === 'from') {
      setForm(current => ({ ...current, from_country_id: String(country.id), from_location_id: '', currency: country.default_currency ?? current.currency }))
    } else if (countryTarget === 'to') {
      setForm(current => ({ ...current, to_country_id: String(country.id), to_location_id: '' }))
    }
    setCountryTarget(null)
    setCountrySearch('')
  }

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
  const errorText = error?.response?.data?.errors
    ? Object.values(error.response.data.errors).flat().join(' ')
    : error?.response?.data?.error?.message ?? error?.response?.data?.message ?? (save.isError ? 'Marşrutu saxlamaq mümkün olmadı.' : '')

  return (
    <div className="app-shell route-form-shell" data-theme="light">
      <aside className="sidebar form-sidebar">
        <Link to="/" className="brand-lockup"><img className="brand-logo" src={logoLight} alt="Yoldaş" /></Link>
        <nav className="sidebar-scroll">
          <Link className="side-link" to="/my/routes"><ArrowLeft size={18} /> Marşrutlarım</Link>
        </nav>
      </aside>
      <div className="workspace">
        <header className="topbar"><div className="page-title"><h1>Yeni marşrut</h1></div></header>
        <main className="content-area">
          <section className="form-page">
            <div className="form-page-heading">
              <div><span className="overline">CARRIER WORKSPACE</span><h2>Yeni marşrut yaradın</h2><p>Marşrut məlumatlarını daxil edin. Nəqliyyat vasitəsi seçimi tələb olunmur.</p></div>
              <Link to="/my/offers" className="outline-action">Geri qayıt</Link>
            </div>
            {countries.isLoading || types.isLoading ? <div className="my-loads-state">Məlumatlar yüklənir…</div> : (
              <form className="data-form load-ad-form route-ad-form" onSubmit={submit}>
                <section className="data-form-section">
                  <h3>Marşrut məlumatları</h3>
                  <div className="route-place-grid">
                    <div className="data-field">
                      <span><MapPin size={15} /> Haradan — ölkə *</span>
                      <button type="button" className="route-country-trigger" onClick={() => { setCountryTarget('from'); setCountrySearch('') }}>
                        {selectedFromCountry?.iso2 && <img src={`https://flagcdn.com/w40/${selectedFromCountry.iso2.toLowerCase()}.png`} alt="" />}
                        <span>{selectedFromCountry?.name ?? 'Ölkə seçin'}</span><Search size={16} />
                      </button>
                      <label className="data-field route-city-field"><span>Şəhər</span><select value={form.from_location_id} disabled={!form.from_country_id} onChange={e => set('from_location_id', e.target.value)}><option value="">Şəhər seçin (istəyə bağlı)</option>{(fromLocations.data ?? []).map(x => <option key={x.id} value={x.id}>{x.name}</option>)}</select></label>
                    </div>
                    <div className="data-field">
                      <span><MapPin size={15} /> Haraya — ölkə *</span>
                      <button type="button" className="route-country-trigger" onClick={() => { setCountryTarget('to'); setCountrySearch('') }}>
                        {selectedToCountry?.iso2 && <img src={`https://flagcdn.com/w40/${selectedToCountry.iso2.toLowerCase()}.png`} alt="" />}
                        <span>{selectedToCountry?.name ?? 'Ölkə seçin'}</span><Search size={16} />
                      </button>
                      <label className="data-field route-city-field"><span>Şəhər</span><select value={form.to_location_id} disabled={!form.to_country_id} onChange={e => set('to_location_id', e.target.value)}><option value="">Şəhər seçin (istəyə bağlı)</option>{(toLocations.data ?? []).map(x => <option key={x.id} value={x.id}>{x.name}</option>)}</select></label>
                    </div>
                  </div>
                </section>

                <section className="data-form-section">
                  <h3>Yük yeri və tutum</h3>
                  <div className="data-field route-body-field">
                    <span>Yük yeri növü *</span>
                    <button type="button" className="route-body-trigger" onClick={() => { setBodyModalOpen(true); setBodySearch(''); setActiveCategory(null) }}>
                      {selectedType && getTypeImage(selectedType.image_path) ? <img src={getTypeImage(selectedType.image_path)} alt="" /> : <span className="route-body-placeholder">＋</span>}
                      <span>{selectedType?.name ?? 'Yük yeri növünü seçin'}</span><ChevronDown size={18} />
                    </button>
                  </div>
                  <div className="data-form-grid route-capacity-grid">
                    <label className="data-field"><span>Çəki (ton) *</span><input required type="number" min="0.01" max="100000" step="0.01" value={form.weight_tons} onChange={e => set('weight_tons', e.target.value)} placeholder="Məs: 20" /></label>
                    <label className="data-field"><span>Maşın sayı *</span><input required type="number" min="1" max="1000" step="1" value={form.quantity} onChange={e => set('quantity', e.target.value)} /><small>Adi daşıyıcı üçün maksimum 1-dir.</small></label>
                  </div>
                </section>

                <section className="data-form-section">
                  <h3>Yükləmə vaxtı</h3>
                  <label className="route-ready-choice"><input type="checkbox" checked={form.is_ready_for_loading} onChange={e => set('is_ready_for_loading', e.target.checked)} /><span><strong>Yüklənməyə hazırdır</strong><small>Yük dərhal götürülə bilər</small></span></label>
                  {!form.is_ready_for_loading && <label className="data-field route-date-field"><span>Yükləmə tarixi *</span><input required type="date" min={today()} value={form.loading_date} onChange={e => set('loading_date', e.target.value)} /></label>}
                </section>

                <section className="data-form-section">
                  <h3>Qiymət</h3>
                  <div className="load-choice-row">
                    <label className={form.price_negotiable ? 'load-choice is-selected' : 'load-choice'}><input type="radio" checked={form.price_negotiable} onChange={() => setForm(s => ({ ...s, price_negotiable: true, price: '' }))} /> Razılaşma ilə</label>
                    <label className={!form.price_negotiable ? 'load-choice is-selected' : 'load-choice'}><input type="radio" checked={!form.price_negotiable} onChange={() => set('price_negotiable', false)} /> Sabit qiymət</label>
                  </div>
                  {!form.price_negotiable && <div className="data-form-grid"><label className="data-field"><span>Qiymət *</span><input required type="number" min="0.01" step="0.01" value={form.price} onChange={e => set('price', e.target.value)} /></label><label className="data-field"><span>Valyuta</span><select value={form.currency} onChange={e => set('currency', e.target.value)}>{Array.from(new Set([form.currency, ...countryList.flatMap(c => c.default_currency ? [c.default_currency] : [])])).map(c => <option key={c} value={c}>{c}</option>)}</select></label></div>}
                </section>

                <section className="data-form-section">
                  <h3>Əlavə məlumat</h3>
                  <label className="data-field data-field-wide"><textarea rows={3} maxLength={3000} value={form.additional_info} onChange={e => set('additional_info', e.target.value)} placeholder="Marşrut və daşınma ilə bağlı əlavə məlumat..." /></label>
                </section>
                {errorText && <p className="auth-error" role="alert">{errorText}</p>}
                <div className="data-form-actions"><button type="button" className="outline-action" onClick={() => navigate('/my/routes')}>Ləğv et</button><button type="submit" className="primary-button" disabled={save.isPending || !form.from_country_id || !form.to_country_id || !form.load_vehicle_type_id}>{save.isPending ? 'Saxlanılır…' : <><Plus size={16} /> Marşrutu əlavə et</>}</button></div>
              </form>
            )}
          </section>
        </main>
      </div>

      {countryTarget && <div className="load-modal-backdrop" onMouseDown={e => { if (e.target === e.currentTarget) setCountryTarget(null) }}><section className="load-place-modal route-country-modal" role="dialog" aria-modal="true"><header><div><h3>Ölkə seçin</h3><p>Marşrutun {countryTarget === 'from' ? 'başlanğıc' : 'təyinat'} ölkəsi</p></div><button type="button" onClick={() => setCountryTarget(null)} aria-label="Bağla"><X /></button></header><label className="load-modal-search"><Search size={18} /><input autoFocus value={countrySearch} onChange={e => setCountrySearch(e.target.value)} placeholder="Ölkə axtar..." /></label><div className="route-country-list">{filteredCountries.map(country => <button type="button" key={country.id} onClick={() => chooseCountry(country)}>{country.iso2 && <img src={`https://flagcdn.com/w40/${country.iso2.toLowerCase()}.png`} alt="" />}<span>{country.name}</span>{String(country.id) === (countryTarget === 'from' ? form.from_country_id : form.to_country_id) && <Check size={17} />}</button>)}</div></section></div>}

      {bodyModalOpen && <div className="load-modal-backdrop" onMouseDown={e => { if (e.target === e.currentTarget) { setBodyModalOpen(false); setActiveCategory(null) } }}><section className="load-place-modal load-body-modal" role="dialog" aria-modal="true"><header><div><h3>{activeGroup?.label ?? 'Yük yeri növünü seçin'}</h3><p>{activeGroup ? 'Alt kateqoriyanı seçin' : 'Əsas kateqoriyanı seçin'}</p></div><button type="button" onClick={() => { setBodyModalOpen(false); setActiveCategory(null) }} aria-label="Bağla"><X /></button></header><label className="load-modal-search"><Search size={18} /><input autoFocus value={bodySearch} onChange={e => setBodySearch(e.target.value)} placeholder="Kateqoriya və ya növ axtar..." /></label>{!activeGroup ? <div className="load-body-category-grid">{filteredGroups.map(group => <button type="button" key={group.key} className="load-body-category-card" onClick={() => setActiveCategory(group.key)}>{group.image && <img src={group.image} alt={group.label} />}<span>{group.label}</span><small>{group.items.length} alt növ</small></button>)}</div> : <><div className="load-body-subcategory-list">{activeItems.map(item => <button type="button" key={item.id} className={form.load_vehicle_type_id === String(item.id) ? 'load-body-subcategory-option is-selected' : 'load-body-subcategory-option'} onClick={() => { set('load_vehicle_type_id', String(item.id)); setBodyModalOpen(false); setActiveCategory(null) }}><span>{item.name}</span>{item.capacity_m3 ? <small>{item.capacity_m3} m³</small> : null}</button>)}</div><button type="button" className="load-modal-back" onClick={() => setActiveCategory(null)}>Əsas kateqoriyalara qayıt</button></>}</section></div>}
    </div>
  )
}
