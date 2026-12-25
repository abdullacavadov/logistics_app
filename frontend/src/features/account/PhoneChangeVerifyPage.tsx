import { useState, type FormEvent } from 'react'
import { useLocation, useNavigate } from 'react-router-dom'
import type { AxiosError } from 'axios'
import { LockKeyhole } from 'lucide-react'
import { useQueryClient } from '@tanstack/react-query'
import { authApi } from '../auth/api/authApi'
import type { ApiError } from '../../lib/api'
import { MarketplaceSidebar } from '../marketplace/components/MarketplaceSidebar'
import { UnifiedTopbar } from '../marketplace/components/UnifiedTopbar'

export default function PhoneChangeVerifyPage() {
  const location = useLocation()
  const navigate = useNavigate()
  const queryClient = useQueryClient()
  const state = (location.state as { verificationId?: string; phoneMasked?: string } | null) ?? {}
  const [code, setCode] = useState('')
  const [error, setError] = useState('')
  const [busy, setBusy] = useState(false)
  const verificationId = state.verificationId ?? ''
  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    if (!verificationId) { setError('Təsdiq sessiyası tapılmadı. Profil səhifəsindən yenidən telefon dəyişikliyi başladın.'); return }
    if (!/^\d{4}$/.test(code)) { setError('4 rəqəmli SMS kodunu daxil edin.'); return }
    setBusy(true); setError('')
    try {
      const response = await authApi.verifyPhoneChange({ verification_id: verificationId, code })
      queryClient.setQueryData(['auth', 'me'], response)
      navigate('/profile', { replace: true })
    } catch (caught) {
      const apiError = caught as AxiosError<ApiError>
      setError(apiError.response?.data?.error?.message ?? apiError.response?.data?.message ?? 'Telefon təsdiqi uğursuz oldu.')
    } finally { setBusy(false) }
  }
  const destination = state.phoneMasked ? state.phoneMasked + ' nömrəsinə' : 'Yeni telefon nömrənizə'
  return <div className="app-shell" data-theme="light"><MarketplaceSidebar theme="light" page="Profil" onNavigate={label => navigate(label === 'Profil' ? '/profile' : '/')} /><div className="workspace"><UnifiedTopbar page="Telefon təsdiqi" /><main className="account-page"><section className="account-card account-otp-card"><div className="account-card-heading"><span className="account-icon"><LockKeyhole size={20} /></span><div><h2>Yeni telefon nömrəsini təsdiqləyin</h2><p>{destination} göndərilən 4 rəqəmli kodu daxil edin.</p></div></div><form className="account-form" onSubmit={submit}><label>SMS təsdiq kodu<input autoComplete="one-time-code" inputMode="numeric" maxLength={4} required value={code} onChange={event => setCode(event.target.value.replace(/\D/g, '').slice(0, 4))} placeholder="0000" /></label>{error && <p className="account-alert is-error" role="alert">{error}</p>}<p className="account-help">Kod düzgün təsdiqlənənə qədər hesabınızda əvvəlki telefon nömrəsi saxlanılır.</p><button className="account-primary-button" type="submit" disabled={busy}>{busy ? 'Təsdiqlənir…' : 'Təsdiqlə'}</button><button className="account-secondary-button" type="button" onClick={() => navigate('/profile')}>Profilə qayıt</button></form></section></main></div></div>
}
