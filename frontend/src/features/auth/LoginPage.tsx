import { APP_NAME } from '../../config/app'
import logoDark from '../../assets/img/logo-dark.png'
import logoLight from '../../assets/img/logo-light.png'
import { useEffect, useMemo, useRef, useState, type FormEvent } from 'react'
import PhoneNumberField, { normalizePhoneNumber } from './PhoneNumberField'
import { Link, useLocation, useNavigate } from 'react-router-dom'
import type { AxiosError } from 'axios'
import { ArrowRight, Eye, EyeOff, LockKeyhole, Mail, Package, Truck } from 'lucide-react'
import { useAuth, useLogin } from './hooks/useAuth'
import type { ApiError } from '../../lib/api'
import { extractFieldErrors, focusFirstInvalidField } from '../../lib/formValidation'

export default function LoginPage() {
  const [login, setLogin] = useState('')
  const [loginMode, setLoginMode] = useState<'phone' | 'email'>('phone')
  const [phoneCountryIso2, setPhoneCountryIso2] = useState('AZ')
  const [phoneError, setPhoneError] = useState('')
  const [password, setPassword] = useState('')
  const [showPassword, setShowPassword] = useState(false)
  const auth = useAuth()
  const loginMutation = useLogin()
  const formRef = useRef<HTMLFormElement>(null)
  const [clientErrors, setClientErrors] = useState<Record<string, string>>({})
  const navigate = useNavigate()
  const location = useLocation()
  const destination = (location.state as { from?: { pathname?: string } } | null)?.from?.pathname

  useEffect(() => {
    if (auth.data?.data.user) navigate(destination || '/', { replace: true })
  }, [auth.data, destination, navigate])

  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    const normalizedLogin = loginMode === 'phone' ? normalizePhoneNumber(login, phoneCountryIso2) : login.trim()
    const localErrors: Record<string, string> = {}
    if (!login.trim()) localErrors.login = loginMode === 'phone' ? 'Telefon nömrəsi daxil edin.' : 'E-poçt ünvanını daxil edin.'
    else if (loginMode === 'phone' && !normalizedLogin) localErrors.login = 'Düzgün telefon nömrəsi daxil edin.'
    else if (loginMode === 'email' && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(login.trim())) localErrors.login = 'E-poçt ünvanını düzgün daxil edin.'
    if (!password) localErrors.password = 'Şifrəni daxil edin.'
    if (Object.keys(localErrors).length > 0) {
      setClientErrors(localErrors)
      setPhoneError(localErrors.login ?? '')
      focusFirstInvalidField(formRef.current, localErrors)
      return
    }
    setClientErrors({})
    setPhoneError('')
    try {
      await loginMutation.mutateAsync({ login: normalizedLogin ?? login.trim(), password })
    } catch (caught) {
      const responseData = (caught as AxiosError<ApiError & { data?: { verification_id?: string; phone_masked?: string } }>).response?.data
      if (responseData?.error?.code === 'phone_not_verified' && responseData.data?.verification_id) {
        navigate('/verify-phone?verification_id=' + encodeURIComponent(responseData.data.verification_id), {
          replace: true,
          state: {
            verificationId: responseData.data.verification_id,
            phoneMasked: responseData.data.phone_masked,
          },
        })
      }
    }
  }

  const error = loginMutation.error as AxiosError<ApiError> | null
  const errorData = error?.response?.data as (ApiError & { data?: { verification_id?: string; phone_masked?: string } }) | undefined
  const fieldErrors = useMemo(
    () => ({ ...extractFieldErrors(loginMutation.error), ...clientErrors }),
    [loginMutation.error, clientErrors],
  )
  useEffect(() => {
    if (loginMutation.isError && Object.keys(fieldErrors).length > 0) {
      focusFirstInvalidField(formRef.current, fieldErrors)
    }
  }, [loginMutation.isError, fieldErrors])
  const errorMessage = Object.keys(fieldErrors).length > 0 ? '' : (
    errorData?.error?.message
      ?? error?.response?.data?.message
      ?? (loginMutation.isError ? 'Giriş zamanı xəta baş verdi. Məlumatları yoxlayın.' : '')
  )

  return (
    <main className="auth-page" data-theme="light">
      <div className="auth-visual">
        <Link to="/" className="auth-brand" aria-label={`${APP_NAME} ana səhifə`}>
          <img src={logoLight} alt={APP_NAME} />
        </Link>
        <div className="auth-visual-copy">
          <span className="auth-eyebrow">LOGISTICS, CONNECTED</span>
          <h1>Daşınmalarınızı<br /><em>daha ağıllı</em> idarə edin.</h1>
          <p>Yük sahibləri və daşıyıcılar üçün vahid logistika platforması.</p>
          <div className="auth-feature-list">
            <span><Package size={18} /> Yükləri kəşf edin və idarə edin</span>
            <span><Truck size={18} /> Etibarlı daşıyıcılarla əlaqə qurun</span>
          </div>
        </div>
        <div className="auth-visual-footer">© {new Date().getFullYear()} {APP_NAME}. Bütün hüquqlar qorunur.</div>
      </div>
      <section className="auth-panel">
        <div className="auth-mobile-brand">
          <Link to="/"><img src={logoDark} alt={APP_NAME} /></Link>
        </div>
        <div className="auth-form-wrap">
          <span className="auth-eyebrow">XOŞ GƏLMİSİNİZ</span>
          <h2>Hesaba daxil olun</h2>
          <p className="auth-subtitle">Davam etmək üçün hesab məlumatlarınızı daxil edin.</p>
          <form ref={formRef} noValidate className="auth-form" onSubmit={handleSubmit}>
            <div className="auth-login-method" role="group" aria-label="Giriş üsulu">
              <button type="button" className={loginMode === 'phone' ? 'active' : ''} onClick={() => { loginMutation.reset(); setClientErrors({}); setLoginMode('phone'); setLogin(''); setPhoneError('') }}>Telefon</button>
              <button type="button" className={loginMode === 'email' ? 'active' : ''} onClick={() => { loginMutation.reset(); setClientErrors({}); setLoginMode('email'); setLogin(''); setPhoneError('') }}>E-poçt</button>
            </div>
            {loginMode === 'phone' ? (
              <label className="auth-field">
                <span>Telefon nömrəsi</span>
                <div className="auth-input-wrap auth-phone-input-wrap">
                  <PhoneNumberField name="login" countryIso2={phoneCountryIso2} value={login} onCountryChange={iso2 => { loginMutation.reset(); setClientErrors({}); setPhoneCountryIso2(iso2); setLogin(''); setPhoneError('') }} onChange={value => { loginMutation.reset(); setClientErrors({}); setLogin(value); setPhoneError('') }} autoComplete="tel" />
                </div>
                {(phoneError || fieldErrors.login) && <small className="auth-error" role="alert">{phoneError || fieldErrors.login}</small>}
              </label>
            ) : (
              <label className="auth-field">
                <span>E-poçt</span>
                <div className="auth-input-wrap"><Mail size={18} /><input name="login" data-validation-field="login" type="email" autoComplete="username" required value={login} onChange={event => { loginMutation.reset(); setClientErrors({}); setLogin(event.target.value) }} placeholder="name@example.com" /></div>
                {fieldErrors.login && <small className="auth-error" role="alert">{fieldErrors.login}</small>}
              </label>
            )}
            <label className="auth-field">
              <span>Şifrə</span>
              <div className="auth-input-wrap">
                <LockKeyhole size={18} />
                <input name="password" data-validation-field="password" autoComplete="current-password" type={showPassword ? 'text' : 'password'} required value={password} onChange={(event) => { loginMutation.reset(); setClientErrors({}); setPassword(event.target.value) }} placeholder="Şifrənizi daxil edin" />
                <button className="auth-password-toggle" type="button" onClick={() => setShowPassword(!showPassword)} aria-label={showPassword ? 'Şifrəni gizlət' : 'Şifrəni göstər'}>
                  {showPassword ? <EyeOff size={18} /> : <Eye size={18} />}
                </button>
              </div>
              {fieldErrors.password && <small className="auth-error" role="alert">{fieldErrors.password}</small>}
            </label>
            <p className="auth-forgot-password"><Link to="/forget-password">Şifrəni unutmusunuz?</Link></p>
            {errorMessage && <p className="auth-error" role="alert">{errorMessage}</p>}
            <button className="auth-submit" type="submit" disabled={loginMutation.isPending}>
              {loginMutation.isPending ? 'Daxil olunur…' : 'Daxil ol'} <ArrowRight size={18} />
            </button>
          </form>
          <p className="auth-switch">Hesabınız yoxdur? <Link to="/register">Qeydiyyatdan keçin</Link></p>
          <Link to="/" className="auth-back-link">Elanlara baxmağa davam et</Link>
        </div>
      </section>
    </main>
  )
}
