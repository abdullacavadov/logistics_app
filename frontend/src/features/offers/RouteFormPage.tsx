import { useEffect, useMemo, useRef, useState, type FormEvent } from 'react'
import { Link, useNavigate } from 'react-router-dom'
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { ChevronDown, MapPin, Plus, Search, X } from 'lucide-react'
import { catalogApi, type Country, type LoadVehicleType } from '../catalog/catalogApi'
import { routesApi, type CarrierRoutePayload } from './routesApi'
import { useAuth } from '../auth/hooks/useAuth'
import { subscriptionsApi } from '../subscriptions/subscriptionsApi'
import { MyWorkspaceSidebar } from '../marketplace/components/MyWorkspaceSidebar'
import { UnifiedTopbar } from '../marketplace/components/UnifiedTopbar'
import '../loads/load-body-picker.css'
import './route-form.css'
import { extractFieldErrors, focusFirstInvalidField } from '../../lib/formValidation'

const today = () => {
  const d = new Date()
  return [d.getFullYear(), String(d.getMonth() + 1).padStart(2, '0'), String(d.getDate()).padStart(2, '0')].join('-')
}

const initial = {
  from_country_id: '', from_location_id: '', from_location_name: '', to_country_id: '', to_location_id: '', to_location_name: '',
  load_vehicle_type_id: '', weight_tons: '', quantity: '1',
  loading_date: today(), is_ready_for_loading: false,
  additional_info: '', price: '', price_negotiable: true,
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
  const auth = useAuth()
  const roles = auth.data?.data.roles ?? []
  const isCarrier = roles.includes('carrier') || roles.includes('forwarder')
  const subscription = useQuery({
    queryKey: ['my-subscription'],
    queryFn: subscriptionsApi.mine,
    enabled: isCarrier,
  })
  const countries = useQuery({ queryKey: ['catalog', 'countries'], queryFn: catalogApi.countries })
  const types = useQuery({ queryKey: ['catalog', 'load-vehicle-types'], queryFn: catalogApi.loadVehicleTypes })
  const [form, setForm] = useState(initial)
  const [anyDestination, setAnyDestination] = useState(true)
  const formRef = useRef<HTMLFormElement>(null)
  const [clientErrors, setClientErrors] = useState<Record<string, string>>({})
  const [countryTarget, setCountryTarget] = useState<'from' | 'to' | null>(null)
  const [countryStep, setCountryStep] = useState<'country' | 'city'>('country')
  const [selectedCountry, setSelectedCountry] = useState<Country | null>(null)
  const [countrySearch, setCountrySearch] = useState('')
  const [bodyModalOpen, setBodyModalOpen] = useState(false)
  const [bodySearch, setBodySearch] = useState('')
  const [activeCategory, setActiveCategory] = useState<string | null>(null)

  const modalCities = useQuery({
    queryKey: ['catalog', 'locations', selectedCountry?.id, 'route-modal', countrySearch],
    queryFn: () => catalogApi.locations(selectedCountry!.id, countrySearch),
    enabled: !!selectedCountry && countryStep === 'city',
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
  const filteredCities = (modalCities.data ?? []).filter(x => x.name.toLocaleLowerCase().includes(countrySearch.toLocaleLowerCase()))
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
    save.reset()
    setClientErrors({})
    setForm(current => ({ ...current, [key]: value }))
  }

  function openPlace(target: 'from' | 'to') {
    setCountryTarget(target)
    setCountryStep('country')
    setSelectedCountry(null)
    setCountrySearch('')
  }

  function pickCountry(country: Country) {
    setSelectedCountry(country)
    setCountryStep('city')
    setCountrySearch('')
  }

  function pickCity(city: { id: number; name: string } | null) {
    if (!countryTarget || !selectedCountry) return
    save.reset()
    setClientErrors({})
    if (countryTarget === 'from') {
      setForm(current => ({ ...current, from_country_id: String(selectedCountry.id), from_location_id: city ? String(city.id) : '', from_location_name: city?.name ?? '' }))
    } else {
      setAnyDestination(false)
      setForm(current => ({ ...current, to_country_id: String(selectedCountry.id), to_location_id: city ? String(city.id) : '', to_location_name: city?.name ?? '' }))
    }
    setCountryTarget(null)
    setSelectedCountry(null)
    setCountrySearch('')
  }

  function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()

    const errors: Record<string, string> = {}
    if (!form.from_country_id) errors.from_country_id = 'Yükləmə ölkəsini seçin.'
    if (!anyDestination && !form.to_country_id) errors.to_country_id = 'Çatdırılma ölkəsini seçin.'
    if (!form.load_vehicle_type_id) errors.load_vehicle_type_id = 'Yük yeri növünü seçin.'
    const weight = Number(form.weight_tons)
    if (weight <= 0 || weight > 100000) {
      errors.weight_tons = 'Çəkini düzgün daxil edin.'
    }
    const quantity = Number(form.quantity)
    if (!form.quantity || !Number.isInteger(quantity) || quantity < 1 || quantity > 1000) {
      errors.quantity = 'Maşın sayı 1–1000 aralığında tam ədəd olmalıdır.'
    }
    if (!form.is_ready_for_loading && (!form.loading_date || form.loading_date < today())) {
      errors.loading_date = 'Yükləmə tarixini seçin.'
    }
    const price = Number(form.price)
    if (!form.price_negotiable && (!form.price || !Number.isFinite(price) || price <= 0)) {
      errors.price = 'Qiyməti düzgün daxil edin.'
    }
    if (Object.keys(errors).length > 0) {
      setClientErrors(errors)
      focusFirstInvalidField(formRef.current, errors)
      return
    }
    setClientErrors({})

    const payload: CarrierRoutePayload = {
      from_country_id: Number(form.from_country_id),
      from_location_id: form.from_location_id ? Number(form.from_location_id) : null,
      to_country_id: anyDestination ? null : Number(form.to_country_id),
      to_location_id: anyDestination || !form.to_location_id ? null : Number(form.to_location_id),
      load_vehicle_type_id: Number(form.load_vehicle_type_id),
      weight_tons: Number(form.weight_tons),
      quantity: Number(form.quantity),
      loading_date: form.is_ready_for_loading ? null : form.loading_date,
      is_ready_for_loading: form.is_ready_for_loading,
      additional_info: form.additional_info.trim() || null,
      price: form.price_negotiable || !form.price ? null : Number(form.price),
      currency: form.price_negotiable || !form.price ? null : 'USD',
      price_negotiable: form.price_negotiable,
    }
    save.mutate(payload)
  }

  const fieldErrors = useMemo(
    () => ({ ...extractFieldErrors(save.error), ...clientErrors }),
    [save.error, clientErrors],
  )
  useEffect(() => {
    if (save.isError && Object.keys(fieldErrors).length > 0) {
      focusFirstInvalidField(formRef.current, fieldErrors)
    }
  }, [save.isError, fieldErrors])

  const error = save.error as { response?: { data?: { message?: string; error?: { message?: string } } } } | null
  const errorText = Object.keys(fieldErrors).length > 0 ? '' : (
    error?.response?.data?.error?.message
      ?? error?.response?.data?.message
      ?? (save.isError ? 'Marşrutu saxlamaq mümkün olmadı.' : '')
  )

  if (auth.isLoading || (isCarrier && subscription.isLoading)) {
    return <div className="app-shell" data-theme="light"><MyWorkspaceSidebar /><div className="workspace"><UnifiedTopbar page="Yeni marşrut" /><main className="content-area"><div className="my-loads-state">Hesab və abunəlik yoxlanılır…</div></main></div></div>
  }

  if (!isCarrier) {
    return <div className="app-shell" data-theme="light"><MyWorkspaceSidebar /><div className="workspace"><UnifiedTopbar page="Yeni marşrut" /><main className="content-area"><section className="form-page"><h2>Daşıyıcı hesabı tələb olunur</h2><p>Marşrut yalnız daşıyıcı hesabı ilə yaradıla bilər.</p><Link to="/my/routes" className="outline-action">Marşrutlarıma qayıt</Link></section></main></div></div>
  }

  if (!subscription.data?.is_active) {
    return <div className="app-shell" data-theme="light"><MyWorkspaceSidebar /><div className="workspace"><UnifiedTopbar page="Yeni marşrut" /><main className="content-area"><section className="form-page"><h2>Aktiv abunəlik tələb olunur</h2><p>Marşrut yaratmaq üçün əvvəlcə daşıyıcı abunəliyinizi aktivləşdirin.</p><button className="primary-button" onClick={() => navigate('/pricing-analytics')}>Abunəliyə keç</button></section></main></div></div>
  }

  return (
    <div className="app-shell route-form-shell" data-theme="light">
      <MyWorkspaceSidebar />
      <div className="workspace">
        <UnifiedTopbar page="Yeni marşrut" />
        <main className="content-area">
          <section className="form-page">
            <div className="form-page-heading">
              <div><span className="overline">CARRIER WORKSPACE</span><h2>Yeni marşrut yaradın</h2><p>Marşrut məlumatlarını daxil edin. Nəqliyyat vasitəsi seçimi tələb olunmur.</p></div>
              <Link to="/my/offers" className="outline-action">Geri qayıt</Link>
            </div>
            {countries.isLoading || types.isLoading ? <div className="my-loads-state">Məlumatlar yüklənir…</div> : (
              <form ref={formRef} noValidate className="data-form load-ad-form route-ad-form" onSubmit={submit}>
                <section className="data-form-section">
                  <h3>Marşrut məlumatları</h3>
                  <div className="route-place-grid">
                    <div className="data-field">
                      <span><MapPin size={15} /> Haradan — ölkə *</span>
                      <button type="button" data-validation-fields="from_country_id from_location_id" className="load-place-trigger route-country-trigger" onClick={() => openPlace('from')}>
                        <MapPin size={17} />
                        {selectedFromCountry?.iso2 && <img src={`https://flagcdn.com/w40/${selectedFromCountry.iso2.toLowerCase()}.png`} alt="" style={{ width: 24, height: 16, objectFit: 'cover', borderRadius: 2, flexShrink: 0 }} />}
                        <span>{selectedFromCountry?.name ?? 'Ölkə seçin'}{form.from_location_name ? `, ${form.from_location_name}` : ''}</span><Search size={16} />
                      </button>
                      {(fieldErrors.from_country_id || fieldErrors.from_location_id) && <small className="auth-error" role="alert">{fieldErrors.from_country_id || fieldErrors.from_location_id}</small>}
                    </div>
                    <div className="data-field">
                      <span><MapPin size={15} /> Haraya — ölkə{anyDestination ? '' : ' *'}</span>
                      {anyDestination ? (
                        <div className="route-any-destination">
                          <label className="route-ready-choice">
                            <input type="checkbox" checked={anyDestination} onChange={e => {
                              if (e.target.checked) {
                                setAnyDestination(true)
                                setForm(current => ({ ...current, to_country_id: '', to_location_id: '', to_location_name: '' }))
                                setClientErrors({})
                                save.reset()
                              }
                            }} />
                            <span><strong>İstənilən istiqamət</strong></span>
                          </label>
                          <div className="route-any-destination-action">və ya <button type="button" onClick={() => { setAnyDestination(false); openPlace('to') }}>istiqamət seç</button></div>
                        </div>
                      ) : (
                        <>
                          <button type="button" data-validation-fields="to_country_id to_location_id" className="load-place-trigger route-country-trigger" onClick={() => openPlace('to')}>
                            <MapPin size={17} />
                            {selectedToCountry?.iso2 && <img src={`https://flagcdn.com/w40/${selectedToCountry.iso2.toLowerCase()}.png`} alt="" style={{ width: 24, height: 16, objectFit: 'cover', borderRadius: 2, flexShrink: 0 }} />}
                            <span>{selectedToCountry?.name ?? 'Ölkə seçin'}{form.to_location_name ? `, ${form.to_location_name}` : ''}</span><Search size={16} />
                          </button>
                          <label className="route-any-destination-toggle">
                            <input type="checkbox" checked={false} onChange={() => {
                              setAnyDestination(true)
                              setForm(current => ({ ...current, to_country_id: '', to_location_id: '', to_location_name: '' }))
                              setClientErrors({})
                              save.reset()
                            }} />
                            <span>İstənilən istiqamət</span>
                          </label>
                        </>
                      )}
                      {!anyDestination && (fieldErrors.to_country_id || fieldErrors.to_location_id) && <small className="auth-error" role="alert">{fieldErrors.to_country_id || fieldErrors.to_location_id}</small>}
                    </div>
                  </div>
                </section>

                <section className="data-form-section">
                  <h3>Yük yeri və tutum</h3>
                  <div className="data-field route-body-field">
                    <span>Nəqliyyat vasitəsinin növü *</span>
                    <button type="button" data-validation-field="load_vehicle_type_id" className="route-body-trigger" onClick={() => { setBodyModalOpen(true); setBodySearch(''); setActiveCategory(null) }}>
                      {selectedType && getTypeImage(selectedType.image_path) ? <img src={getTypeImage(selectedType.image_path)} alt="" style={{ width: 24, height: 16, objectFit: 'cover', borderRadius: 2, flexShrink: 0 }} /> : <span className="route-body-placeholder">＋</span>}
                      <span>{selectedType?.name ?? 'Nəqliyyat vasitəsinin növünü seçin'}</span><ChevronDown size={18} />
                    </button>
                    {fieldErrors.load_vehicle_type_id && <small className="auth-error" role="alert">{fieldErrors.load_vehicle_type_id}</small>}
                  </div>
                  <div className="data-form-grid route-capacity-grid">
                    <label className="data-field"><span>Çəki (ton)</span><input data-validation-field="weight_tons" required type="number" min="0.01" max="100000" step="0.01" value={form.weight_tons} onChange={e => set('weight_tons', e.target.value)} placeholder="Məs: 20" />
                      {fieldErrors.weight_tons && <small className="auth-error" role="alert">{fieldErrors.weight_tons}</small>}</label>
                    <label className="data-field"><span>Maşın sayı *</span><input data-validation-field="quantity" required type="number" min="1" max="1000" step="1" value={form.quantity} onChange={e => set('quantity', e.target.value)} /><small>Adi daşıyıcı üçün maksimum 1-dir.</small>
                      {fieldErrors.quantity && <small className="auth-error" role="alert">{fieldErrors.quantity}</small>}</label>
                  </div>
                </section>

                <section className="data-form-section">
                  <h3>Yükləmə vaxtı</h3>
                  <label className="route-ready-choice"><input type="checkbox" checked={form.is_ready_for_loading} onChange={e => set('is_ready_for_loading', e.target.checked)} /><span><strong>Yüklənməyə hazırdır</strong><small>Yük dərhal götürülə bilər</small></span></label>
                  {!form.is_ready_for_loading && <label className="data-field route-date-field"><span>Yükləmə tarixi *</span><input data-validation-field="loading_date" required type="date" min={today()} value={form.loading_date} onChange={e => set('loading_date', e.target.value)} />
                    {fieldErrors.loading_date && <small className="auth-error" role="alert">{fieldErrors.loading_date}</small>}</label>}
                </section>

                <section className="data-form-section">
                  <h3>Qiymət</h3>
                  <div className="load-choice-row">
                    <label className={form.price_negotiable ? 'load-choice is-selected' : 'load-choice'}><input type="radio" checked={form.price_negotiable} onChange={() => { save.reset(); setClientErrors({}); setForm(s => ({ ...s, price_negotiable: true, price: '' })) }} /> Razılaşma ilə</label>
                    <label className={!form.price_negotiable ? 'load-choice is-selected' : 'load-choice'}><input type="radio" checked={!form.price_negotiable} onChange={() => set('price_negotiable', false)} /> Sabit qiymət</label>
                  </div>
                  {!form.price_negotiable && <div className="data-form-grid"><label className="data-field"><span>Qiymət (USD) *</span><input data-validation-field="price" required type="number" min="0.01" step="0.01" value={form.price} onChange={e => set('price', e.target.value)} />
                    {fieldErrors.price && <small className="auth-error" role="alert">{fieldErrors.price}</small>}</label></div>}
                </section>

                <section className="data-form-section">
                  <h3>Əlavə məlumat</h3>
                  <label className="data-field data-field-wide"><textarea rows={3} maxLength={3000} value={form.additional_info} onChange={e => set('additional_info', e.target.value)} placeholder="Marşrut və daşınma ilə bağlı əlavə məlumat..." /></label>
                </section>
                {errorText && <p className="auth-error" role="alert">{errorText}</p>}
                <div className="data-form-actions"><button type="button" className="outline-action" onClick={() => navigate('/my/routes')}>Ləğv et</button><button type="submit" className="primary-button" disabled={save.isPending}>{save.isPending ? 'Saxlanılır…' : <><Plus size={16} /> Marşrutu əlavə et</>}</button></div>
              </form>
            )}
          </section>
        </main>
      </div>

      {countryTarget && <div className="load-modal-backdrop" onMouseDown={e => { if (e.target === e.currentTarget) setCountryTarget(null) }}><section className="load-place-modal route-country-modal" role="dialog" aria-modal="true"><header><div><h3>{countryStep === 'country' ? 'Ölkə seçin' : 'Şəhər seçin'}</h3><p>{countryStep === 'city' ? selectedCountry?.name : 'Əvvəlcə ölkə, sonra şəhər seçin'}</p></div><button type="button" onClick={() => setCountryTarget(null)} aria-label="Bağla"><X /></button></header><label className="load-modal-search"><Search size={18} /><input autoFocus value={countrySearch} onChange={e => setCountrySearch(e.target.value)} placeholder={countryStep === 'country' ? 'Ölkə axtar...' : 'Şəhər axtar...'} /></label><div className="load-modal-list">{countryStep === 'country' ? filteredCountries.map(country => <button type="button" key={country.id} onClick={() => pickCountry(country)}>{country.iso2 && <img src={`https://flagcdn.com/w40/${country.iso2.toLowerCase()}.png`} alt="" style={{ width: 24, height: 16, objectFit: 'cover', borderRadius: 2, flexShrink: 0 }} />}<span>{country.name}</span></button>) : <>{modalCities.isLoading ? <p>Şəhərlər yüklənir…</p> : <><button type="button" onClick={() => pickCity(null)}>Şəhər göstərilməsin</button>{filteredCities.map(city => <button type="button" key={city.id} onClick={() => pickCity(city)}>{city.name}</button>)}</>}</>}</div>{countryStep === 'city' && <button type="button" className="load-modal-back" onClick={() => { setCountryStep('country'); setSelectedCountry(null); setCountrySearch('') }}>Ölkə siyahısına qayıt</button>}</section></div>}

      {bodyModalOpen && <div className="load-modal-backdrop" onMouseDown={e => { if (e.target === e.currentTarget) { setBodyModalOpen(false); setActiveCategory(null) } }}><section className="load-place-modal load-body-modal" role="dialog" aria-modal="true"><header><div><h3>{activeGroup?.label ?? 'Yük yeri növünü seçin'}</h3><p>{activeGroup ? 'Alt kateqoriyanı seçin' : 'Əsas kateqoriyanı seçin'}</p></div><button type="button" onClick={() => { setBodyModalOpen(false); setActiveCategory(null) }} aria-label="Bağla"><X /></button></header><label className="load-modal-search"><Search size={18} /><input autoFocus value={bodySearch} onChange={e => setBodySearch(e.target.value)} placeholder="Kateqoriya və ya növ axtar..." /></label>{!activeGroup ? <div className="load-body-category-grid">{filteredGroups.map(group => <button type="button" key={group.key} className="load-body-category-card" onClick={() => setActiveCategory(group.key)}>{group.image && <img src={group.image} alt={group.label} />}<span>{group.label}</span><small>{group.items.length} alt növ</small></button>)}</div> : <><div className="load-body-subcategory-list">{activeItems.map(item => <button type="button" key={item.id} className={form.load_vehicle_type_id === String(item.id) ? 'load-body-subcategory-option is-selected' : 'load-body-subcategory-option'} onClick={() => { set('load_vehicle_type_id', String(item.id)); setBodyModalOpen(false); setActiveCategory(null) }}><span>{item.name}</span>{item.capacity_m3 ? <small>{item.capacity_m3} m³</small> : null}</button>)}</div><button type="button" className="load-modal-back" onClick={() => setActiveCategory(null)}>Əsas kateqoriyalara qayıt</button></>}</section></div>}
    </div>
  )
}
