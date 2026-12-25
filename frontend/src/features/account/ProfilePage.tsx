import { useEffect, useState, type FormEvent } from 'react'
import { Link, useNavigate } from 'react-router-dom'
import { useQuery, useQueryClient } from '@tanstack/react-query'
import { Eye, EyeOff, KeyRound, UserRound, ShieldCheck } from 'lucide-react'
import type { AxiosError } from 'axios'
import PhoneNumberField, { normalizePhoneNumber } from '../auth/PhoneNumberField'
import { useAuth } from '../auth/hooks/useAuth'
import { authApi } from '../auth/api/authApi'
import { api, type ApiError } from '../../lib/api'
import { MarketplaceSidebar } from '../marketplace/components/MarketplaceSidebar'
import { UnifiedTopbar } from '../marketplace/components/UnifiedTopbar'

type Country = { id: number; name: string }
type AccountError = ApiError

export default function ProfilePage() {
  const auth = useAuth()
  const queryClient = useQueryClient()
  const navigate = useNavigate()
  const user = auth.data?.data.user
  const countries = useQuery({ queryKey: ['catalog', 'countries'], queryFn: async () => (await api.get<{ data: Country[] }>('/catalog/countries')).data.data, staleTime: 300000 })
  const [name, setName] = useState('')
  const [email, setEmail] = useState('')
  const [phone, setPhone] = useState('')
  const [phoneCountry, setPhoneCountry] = useState('AZ')
  const [profileMessage, setProfileMessage] = useState('')
  const [profileError, setProfileError] = useState('')
  const [passwordOpen, setPasswordOpen] = useState(false)
  const [currentPassword, setCurrentPassword] = useState('')
  const [newPassword, setNewPassword] = useState('')
  const [confirmPassword, setConfirmPassword] = useState('')
  const [showCurrentPassword, setShowCurrentPassword] = useState(false)
  const [showNewPassword, setShowNewPassword] = useState(false)
  const [showConfirmPassword, setShowConfirmPassword] = useState(false)
  const [passwordMessage, setPasswordMessage] = useState('')
  const [passwordError, setPasswordError] = useState('')
  const [savingProfile, setSavingProfile] = useState(false)
  const [savingPassword, setSavingPassword] = useState(false)

  useEffect(() => {
    if (user) {
      setName(user.name ?? '')
      setEmail(user.email ?? '')
      setPhone(user.phone ?? '')
    }
  }, [user?.id, user?.name, user?.email, user?.phone])

  async function submitProfile(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    setProfileMessage('')
    setProfileError('')
    if (!name.trim()) { setProfileError('Ad və soyad daxil edin.'); return }
    const normalizedPhone = normalizePhoneNumber(phone, phoneCountry)
    if (!normalizedPhone) { setProfileError('Telefon nömrəsini düzgün daxil edin.'); return }
    setSavingProfile(true)
    try {
      const response = await authApi.updateProfile({ name: name.trim(), email: email.trim() || null })
      queryClient.setQueryData(['auth', 'me'], response)
      if (normalizedPhone !== user?.phone) {
        const otp = await authApi.requestPhoneChange({ phone: normalizedPhone })
        navigate('/profile/verify-phone', { state: { verificationId: otp.data.verification_id, phoneMasked: otp.data.phone_masked } })
        return
      }
      setProfileMessage(response.message ?? 'Profil məlumatları yeniləndi.')
    } catch (caught) {
      const error = caught as AxiosError<AccountError>
      setProfileError(error.response?.data?.error?.message ?? (error.response?.status === 429 ? `Sorğu limiti dolub. ${Math.max(1, Math.ceil(Number(error.response.headers['retry-after'] ?? 60) / 60))} dəqiqə sonra yenidən cəhd edin.` : error.response?.data?.message) ?? 'Profil məlumatlarını saxlamaq mümkün olmadı.')
    } finally {
      setSavingProfile(false)
    }
  }

  async function submitPassword(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    setPasswordMessage('')
    setPasswordError('')
    if (newPassword.length < 8) { setPasswordError('Yeni şifrə ən azı 8 simvol olmalıdır.'); return }
    if (newPassword !== confirmPassword) { setPasswordError('Yeni şifrələrin təkrarı uyğun deyil.'); return }
    setSavingPassword(true)
    try {
      const response = await authApi.updatePassword({ current_password: currentPassword, password: newPassword, password_confirmation: confirmPassword })
      setPasswordMessage(response.message)
      setCurrentPassword('')
      setNewPassword('')
      setConfirmPassword('')
    } catch (caught) {
      const error = caught as AxiosError<AccountError>
      setPasswordError(error.response?.data?.error?.message ?? error.response?.data?.message ?? 'Şifrəni yeniləmək mümkün olmadı.')
    } finally {
      setSavingPassword(false)
    }
  }

  const roleLabels: Record<string, string> = { shipper: 'Yük sahibi', carrier: 'Daşıyıcı', forwarder: 'Ekspeditor', business_owner: 'Məkan sahibi', admin: 'Administrator' }
  const role = auth.data?.data.roles?.map(item => roleLabels[item] ?? item).join(', ') || '—'
  const countryId = user?.country_id
  const country = countries.data?.find(item => item.id === countryId)?.name ?? '—'

  return <div className="app-shell" data-theme="light">
    <MarketplaceSidebar theme="light" page="Profil" onNavigate={label => navigate(label === 'Profil' ? '/profile' : label === 'Yadda saxlanılanlar' ? '/saved' : '/')} />
    <div className="workspace">
      <UnifiedTopbar page="Profil" />
      <main className="account-page">
        <section className="account-card">
          <div className="account-card-heading"><span className="account-icon"><UserRound size={20} /></span><div><h2>Profil məlumatları</h2><p>Hesabınızın əsas məlumatlarını yeniləyin.</p></div></div>
          <form className="account-form" onSubmit={submitProfile}>
            <label>Ad və soyad<input autoComplete="name" required maxLength={150} value={name} onChange={event => setName(event.target.value)} /></label>
            <label>Telefon nömrəsi<div className="account-phone-wrap"><PhoneNumberField name="phone" countryIso2={phoneCountry} value={phone} onCountryChange={setPhoneCountry} onChange={setPhone} autoComplete="tel" /></div><small>Telefon dəyişdiriləndə yeni nömrəyə SMS təsdiq kodu göndəriləcək. Təsdiqə qədər əvvəlki nömrə hesabda qalır.</small></label>
            <label>E-poçt<input type="email" autoComplete="email" maxLength={190} value={email} onChange={event => setEmail(event.target.value)} placeholder="name@example.com" /></label>
            <div className="account-readonly-grid"><label>Qeydiyyat ölkəsi<input value={country} readOnly disabled /></label><label>Hesab tipi<input value={role} readOnly disabled /></label></div>
            {profileError && <p className="account-alert is-error" role="alert">{profileError}</p>}
            {profileMessage && <p className="account-alert is-success" role="status">{profileMessage}</p>}
            <button className="account-primary-button" type="submit" disabled={savingProfile}>{savingProfile ? 'Saxlanılır…' : 'Məlumatları saxla'}</button>
          </form>
        </section>
        <section className="account-card">
          <div className="account-card-heading"><span className="account-icon"><ShieldCheck size={20} /></span><div><h2>Hesab təhlükəsizliyi</h2><p>Şifrənizi yeniləyin və hesab girişini qoruyun.</p></div></div>
          {!passwordOpen ? <button className="account-secondary-button" onClick={() => setPasswordOpen(true)}><KeyRound size={17} /> Şifrəni yenilə</button> : <form className="account-form" onSubmit={submitPassword}>
            <label>Cari şifrə<div className="account-password-wrap"><input type={showCurrentPassword ? 'text' : 'password'} autoComplete="current-password" required value={currentPassword} onChange={event => setCurrentPassword(event.target.value)} /><button className="account-password-toggle" type="button" aria-label={showCurrentPassword ? 'Cari şifrəni gizlət' : 'Cari şifrəni göstər'} onClick={() => setShowCurrentPassword(value => !value)}>{showCurrentPassword ? <EyeOff size={18} /> : <Eye size={18} />}</button></div><Link className="account-forgot-link" to="/forget-password">Şifrəni unutmuşam</Link></label>
            <label>Yeni şifrə<div className="account-password-wrap"><input type={showNewPassword ? 'text' : 'password'} autoComplete="new-password" minLength={8} required value={newPassword} onChange={event => setNewPassword(event.target.value)} /><button className="account-password-toggle" type="button" aria-label={showNewPassword ? 'Yeni şifrəni gizlət' : 'Yeni şifrəni göstər'} onClick={() => setShowNewPassword(value => !value)}>{showNewPassword ? <EyeOff size={18} /> : <Eye size={18} />}</button></div></label>
            <label>Yeni şifrənin təkrarı<div className="account-password-wrap"><input type={showConfirmPassword ? 'text' : 'password'} autoComplete="new-password" minLength={8} required value={confirmPassword} onChange={event => setConfirmPassword(event.target.value)} /><button className="account-password-toggle" type="button" aria-label={showConfirmPassword ? 'Şifrə təkrarını gizlət' : 'Şifrə təkrarını göstər'} onClick={() => setShowConfirmPassword(value => !value)}>{showConfirmPassword ? <EyeOff size={18} /> : <Eye size={18} />}</button></div></label>
            {passwordError && <p className="account-alert is-error" role="alert">{passwordError}</p>}
            {passwordMessage && <p className="account-alert is-success" role="status">{passwordMessage}</p>}
            <div className="account-form-actions"><button className="account-primary-button" type="submit" disabled={savingPassword}>{savingPassword ? 'Yenilənir…' : 'Şifrəni yenilə'}</button><button className="account-secondary-button" type="button" onClick={() => { setPasswordOpen(false); setPasswordError(''); setPasswordMessage('') }}>Ləğv et</button></div>
          </form>}
        </section>
      </main>
    </div>
  </div>
}
