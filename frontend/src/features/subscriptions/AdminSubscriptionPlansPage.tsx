import { useEffect, useMemo, useRef, useState, type FormEvent } from 'react'
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { Link } from 'react-router-dom'
import { useAuth } from '../auth/hooks/useAuth'
import { subscriptionsApi } from './subscriptionsApi'
import { formatUsdPrice } from '../../lib/money'
import { MyWorkspaceSidebar } from '../marketplace/components/MyWorkspaceSidebar'
import { UnifiedTopbar } from '../marketplace/components/UnifiedTopbar'
import { extractFieldErrors, focusFirstInvalidField } from '../../lib/formValidation'

export default function AdminSubscriptionPlansPage() {
  const client = useQueryClient()
  const auth = useAuth()
  const isAdmin = auth.data?.data.roles.includes('admin') ?? false
  const settings = useQuery({
    queryKey: ['admin', 'subscription-settings'],
    queryFn: subscriptionsApi.adminSettings,
    enabled: isAdmin,
  })
  const [basePrice, setBasePrice] = useState('')
  const [placePrice, setPlacePrice] = useState('')
  const [forwarderMultiplier, setForwarderMultiplier] = useState('1')
  const [usdToAzn, setUsdToAzn] = useState('1.7')
  const baseFormRef = useRef<HTMLFormElement>(null)
  const multiplierSectionRef = useRef<HTMLElement>(null)
  const [multiplierErrors, setMultiplierErrors] = useState<Record<number, string>>({})
  const [baseClientError, setBaseClientError] = useState('')
  const [multipliers, setMultipliers] = useState<Record<number, string>>({})

  useEffect(() => {
    if (settings.data?.settings) {
      setBasePrice(String(settings.data.settings.monthly_base_price_usd))
      setPlacePrice(String(settings.data.settings.monthly_place_price ?? 0))
      setForwarderMultiplier(String(settings.data.settings.forwarded_multiplier ?? 1))
      setUsdToAzn(String(settings.data.settings.usd_to_azn ?? 1.7))
    }
    if (settings.data?.countries) {
      setMultipliers(Object.fromEntries(settings.data.countries.map(country => [
        country.id,
        String(country.subscription_multiplier),
      ])))
    }
  }, [settings.data])

  const saveBase = useMutation({
    mutationFn: (values: { monthly_base_price_usd: number; monthly_place_price: number; forwarded_multiplier: number; usd_to_azn: number }) => subscriptionsApi.updateBasePrice(values),
    onSuccess: async () => {
      await Promise.all([
        client.invalidateQueries({ queryKey: ['admin', 'subscription-settings'] }),
        client.invalidateQueries({ queryKey: ['subscription-quote'] }),
      ])
    },
  })

  const saveMultiplier = useMutation({
    mutationFn: ({ countryId, multiplier }: { countryId: number; multiplier: number }) =>
      subscriptionsApi.updateCountryMultiplier(countryId, multiplier),
    onSuccess: async () => {
      await Promise.all([
        client.invalidateQueries({ queryKey: ['admin', 'subscription-settings'] }),
        client.invalidateQueries({ queryKey: ['subscription-quote'] }),
      ])
    },
  })

  function submitCountryMultiplier(countryId: number) {
    const value = Number(multipliers[countryId])
    const message = !multipliers[countryId] || !Number.isFinite(value) || value <= 0 || value > 100
      ? 'Ölkə əmsalı 0-dan böyük və 100-dən kiçik və ya bərabər olmalıdır.'
      : ''
    if (message) {
      setMultiplierErrors(current => ({ ...current, [countryId]: message }))
      focusFirstInvalidField(multiplierSectionRef.current, { ['subscription_multiplier_' + countryId]: message })
      return
    }
    setMultiplierErrors(current => {
      const next = { ...current }
      delete next[countryId]
      return next
    })
    saveMultiplier.mutate({ countryId, multiplier: value })
  }

  const baseFieldErrors = useMemo(
    () => ({ ...extractFieldErrors(saveBase.error), ...(baseClientError ? { monthly_base_price_usd: baseClientError } : {}) }),
    [saveBase.error, baseClientError],
  )
  useEffect(() => {
    if (saveBase.isError && Object.keys(baseFieldErrors).length > 0) {
      focusFirstInvalidField(baseFormRef.current, baseFieldErrors)
    }
  }, [saveBase.isError, baseFieldErrors])

  function submitBasePrice(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    const amount = Number(basePrice)
    if (!basePrice || !Number.isFinite(amount) || amount <= 0 || amount > 999999999) {
      setBaseClientError('Aylıq baza qiymətini düzgün daxil edin.')
      focusFirstInvalidField(baseFormRef.current, { monthly_base_price_usd: 'Aylıq baza qiymətini düzgün daxil edin.' })
      return
    }
    setBaseClientError('')
    const placeRate = Number(placePrice)
    if (!placePrice || !Number.isFinite(placeRate) || placeRate <= 0 || placeRate > 999999999) {
      setBaseClientError('Məkan üçün aylıq USD qiymətini düzgün daxil edin.')
      return
    }
    const forwarderRate = Number(forwarderMultiplier)
    const exchangeRate = Number(usdToAzn)
    if (!Number.isFinite(forwarderRate) || forwarderRate <= 0 || forwarderRate > 100 || !Number.isFinite(exchangeRate) || exchangeRate <= 0) {
      setBaseClientError('Forwarder əmsalı və USD/AZN məzənnəsi sıfırdan böyük olmalıdır.')
      return
    }
    saveBase.mutate({ monthly_base_price_usd: amount, monthly_place_price: placeRate, forwarded_multiplier: forwarderRate, usd_to_azn: exchangeRate })
  }

  if (auth.isLoading) return <div className="app-shell" data-theme="light"><MyWorkspaceSidebar /><div className="workspace"><UnifiedTopbar page="Abunəlik qiymətləri" /><main className="content-area">İstifadəçi məlumatları yüklənir…</main></div></div>
  if (!isAdmin) return <div className="app-shell" data-theme="light"><MyWorkspaceSidebar /><div className="workspace"><UnifiedTopbar page="Abunəlik qiymətləri" /><main className="content-area"><section className="form-page"><h2>Giriş məhdudlaşdırılıb</h2><p>Bu bölmə yalnız administrator üçündür.</p><Link to="/" className="outline-action">Ana səhifəyə qayıt</Link></section></main></div></div>

  const baseError = saveBase.error as { response?: { data?: { message?: string; error?: { message?: string } } } } | null
  const multiplierError = saveMultiplier.error as { response?: { data?: { message?: string; error?: { message?: string } } } } | null
  const baseErrorText = Object.keys(baseFieldErrors).length > 0 ? undefined
    : baseError?.response?.data?.error?.message ?? baseError?.response?.data?.message
  const errorText = baseErrorText
    ?? multiplierError?.response?.data?.error?.message
    ?? multiplierError?.response?.data?.message

  return (
    <div className="app-shell" data-theme="light"><MyWorkspaceSidebar /><div className="workspace">
      <UnifiedTopbar page="Abunəlik qiymətləri" />
      <main className="content-area"><section className="form-page">
        <div className="form-page-heading"><div><span className="overline">ADMINISTRATION</span><h2>Abunəlik qiymət idarəetməsi</h2><p>Yalnız bir aylıq USD baza qiyməti mövcuddur. Ölkə əmsalı istifadəçinin profil ölkəsinə tətbiq edilir.</p></div></div>

        <section className="my-loads-section">
          <div className="my-loads-section-heading"><div><h3>Vahid aylıq baza qiyməti</h3><p>Bütün ölkələr üçün ortaq məbləğ; hesablamada ölkə əmsalı vurulur.</p></div></div>
          <form ref={baseFormRef} noValidate className="data-form" onSubmit={submitBasePrice}>
            <div className="data-form-grid">
              <label className="data-field"><span>Aylıq baza qiyməti (USD) *</span><input data-validation-field="monthly_base_price_usd" required type="number" min="0.01" max="999999999" step="0.01" value={basePrice} onChange={event => { setBaseClientError(''); saveBase.reset(); setBasePrice(event.target.value) }} />
                {baseFieldErrors.monthly_base_price_usd && <small className="auth-error" role="alert">{baseFieldErrors.monthly_base_price_usd}</small>}</label>
              <label className="data-field"><span>Məkan üçün aylıq qiymət (USD) *</span><input required type="number" min="0.01" max="999999999" step="0.01" value={placePrice} onChange={event => { setBaseClientError(''); saveBase.reset(); setPlacePrice(event.target.value) }} /></label>
              <label className="data-field"><span>Forwarder qiymət əmsalı *</span><input required type="number" min="0.0001" max="100" step="0.0001" value={forwarderMultiplier} onChange={event => setForwarderMultiplier(event.target.value)} /></label>
              <label className="data-field"><span>USD → AZN məzənnəsi *</span><input required type="number" min="0.000001" step="0.000001" value={usdToAzn} onChange={event => setUsdToAzn(event.target.value)} /></label>
            </div>
            <div className="data-form-actions"><button type="submit" className="primary-button" disabled={saveBase.isPending}>{saveBase.isPending ? 'Yadda saxlanılır…' : 'Baza qiymətini yadda saxla'}</button></div>
          </form>
        </section>

        <section ref={multiplierSectionRef} className="my-loads-section">
          <div className="my-loads-section-heading"><div><h3>Ölkə əmsalları</h3><p>Əmsal dəyişəndə növbəti aylıq ödəniş həmin yeni əmsalla hesablanır. Keçmiş ödəniş qeydləri dəyişmir.</p></div><button className="my-loads-refresh" onClick={() => settings.refetch()} disabled={settings.isFetching}>Yenilə</button></div>
          {settings.isLoading ? <div className="my-loads-state">Ölkə əmsalları yüklənir…</div>
            : settings.isError ? <div className="my-loads-state">Ölkə əmsallarını yükləmək mümkün olmadı.</div>
            : <div className="my-loads-list">{(settings.data?.countries ?? []).map(country => (
              <article className="my-load-card" key={country.id}>
                <div className="my-load-card-main">
                  <div className="my-load-card-top"><span className="my-load-id">{country.iso2}</span><span className="my-load-status">{country.is_active ? 'Aktiv' : 'Deaktiv'}</span></div>
                  <h4>{country.name}</h4>
                  <div className="my-load-meta"><span>Əmsal: ×{Number(country.subscription_multiplier).toFixed(4)}</span></div>
                </div>
                <div className="my-load-card-aside">
                  <label className="data-field"><span>Yeni əmsal</span><input data-validation-field={'subscription_multiplier_' + country.id} required type="number" min="0.0001" max="100" step="0.0001" value={multipliers[country.id] ?? ''} onChange={event => { setMultiplierErrors(current => { const next = { ...current }; delete next[country.id]; return next }); saveMultiplier.reset(); setMultipliers(current => ({ ...current, [country.id]: event.target.value })) }} />
                    {multiplierErrors[country.id] && <small className="auth-error" role="alert">{multiplierErrors[country.id]}</small>}</label>
                  <button className="outline-action" type="button" disabled={saveMultiplier.isPending} onClick={() => submitCountryMultiplier(country.id)}>Yadda saxla</button>
                </div>
              </article>
            ))}</div>}
          {errorText && <p className="auth-error" role="alert">{errorText}</p>}
        </section>
        <p className="auth-subtitle">Nümunə: aylıq baza qiyməti {formatUsdPrice(Number(basePrice || 0), 'USD')} və əmsal ×1.2500 olarsa, yekun aylıq məbləğ baza qiymətinin 1.25 misli olacaq.</p>
      </section></main>
    </div></div>
  )
}
