import { useState, type FormEvent } from 'react'
import { Link, useLocation, useNavigate } from 'react-router-dom'
import type { AxiosError } from 'axios'
import { ArrowRight, LockKeyhole } from 'lucide-react'
import { useResendPhoneCode, useVerifyPhone } from './hooks/useAuth'
import logoLight from '../../assets/img/logo-light.png'

type VerificationState = {
  verificationId?: string
  phoneMasked?: string
}

type VerificationError = {
  error?: { message?: string }
  message?: string
}

export default function VerifyPhonePage() {
  const location = useLocation()
  const navigate = useNavigate()
  const state = (location.state as VerificationState | null) ?? {}
  const verificationId = state.verificationId ?? ''
  const phoneMasked = state.phoneMasked ?? ''
  const [code, setCode] = useState('')
  const verifyMutation = useVerifyPhone()
  const resendMutation = useResendPhoneCode()

  if (!verificationId) {
    return <main className="auth-page" data-theme="light"><section className="auth-panel">
      <div className="auth-form-wrap">
        <h2>Təsdiq sessiyası tapılmadı</h2>
        <p className="auth-subtitle">Telefon təsdiqinə davam etmək üçün qeydiyyatı yenidən başladın.</p>
        <Link className="auth-submit" to="/register">Qeydiyyata qayıt</Link>
      </div>
    </section></main>
  }

  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    try {
      await verifyMutation.mutateAsync({ verification_id: verificationId, code })
      navigate('/', { replace: true })
    } catch {
      // API validation errors are displayed below.
    }
  }

  async function handleResend() {
    try {
      const response = await resendMutation.mutateAsync({ verification_id: verificationId })
      setCode('')
      if (!response.data.verification_id) return
    } catch {
      // API errors are displayed below.
    }
  }

  const verifyError = verifyMutation.error as AxiosError<VerificationError> | null
  const resendError = resendMutation.error as AxiosError<VerificationError> | null
  const errorMessage = verifyError?.response?.data?.error?.message
    ?? verifyError?.response?.data?.message
    ?? resendError?.response?.data?.error?.message
    ?? resendError?.response?.data?.message

  return (
    <main className="auth-page" data-theme="light">
      <div className="auth-visual">
        <Link to="/" className="auth-brand" aria-label="Yoldaş ana səhifə">
          <img src={logoLight} alt="Yoldaş" />
        </Link>
        <div className="auth-visual-copy">
          <span className="auth-eyebrow">PHONE VERIFICATION</span>
          <h1>Hesabınızı<br /><em>təhlükəsiz</em> təsdiqləyin.</h1>
          <p>Telefon nömrəsinin təsdiqi hesabınıza giriş üçün tələb olunur.</p>
        </div>
        <div className="auth-visual-footer">© {new Date().getFullYear()} LogisticsApp. Bütün hüquqlar qorunur.</div>
      </div>
      <section className="auth-panel">
        <div className="auth-mobile-brand"><Link to="/"><img src={logoLight} alt="Yoldaş" /></Link></div>
        <div className="auth-form-wrap">
          <span className="auth-eyebrow">SMS TƏSDİQİ</span>
          <h2>Telefon nömrənizi təsdiqləyin</h2>
          <p className="auth-subtitle">{phoneMasked ? <><strong>{phoneMasked}</strong> nömrəsinə göndərilən 6 rəqəmli kodu daxil edin.</> : 'SMS ilə göndərilən 6 rəqəmli kodu daxil edin.'}</p>
          <form className="auth-form" onSubmit={handleSubmit}>
            <label className="auth-field">
              <span>Təsdiq kodu</span>
              <div className="auth-input-wrap">
                <LockKeyhole size={18} />
                <input
                  autoComplete="one-time-code"
                  inputMode="numeric"
                  pattern="[0-9]{6}"
                  maxLength={6}
                  required
                  value={code}
                  onChange={event => setCode(event.target.value.replace(/\\D/g, '').slice(0, 6))}
                  placeholder="000000"
                />
              </div>
            </label>
            {errorMessage && <p className="auth-error" role="alert">{errorMessage}</p>}
            <button className="auth-submit" type="submit" disabled={verifyMutation.isPending || code.length !== 6}>
              {verifyMutation.isPending ? 'Təsdiqlənir…' : 'Təsdiqlə və davam et'} <ArrowRight size={18} />
            </button>
          </form>
          <p className="auth-switch">Kod gəlmədi? <button type="button" className="auth-inline-button" onClick={handleResend} disabled={resendMutation.isPending}>{resendMutation.isPending ? 'Göndərilir…' : 'Yenidən göndər'}</button></p>
          <Link to="/login" className="auth-back-link">Giriş səhifəsinə qayıt</Link>
        </div>
      </section>
    </main>
  )
}
