import { APP_NAME } from '../../config/app'
import logoDark from '../../assets/img/logo-dark.png'
import logoLight from '../../assets/img/logo-light.png'
import { useEffect, useMemo, useRef, useState, type FormEvent } from 'react'
import { Link, useLocation, useNavigate, useSearchParams } from 'react-router-dom'
import type { AxiosError } from 'axios'
import { ArrowRight, LockKeyhole } from 'lucide-react'
import { useResendPhoneCode, useVerifyPhone } from './hooks/useAuth'
import { extractFieldErrors, focusFirstInvalidField } from '../../lib/formValidation'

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
  const [searchParams, setSearchParams] = useSearchParams()
  const state = (location.state as VerificationState | null) ?? {}
  const verificationId = searchParams.get('verification_id') ?? state.verificationId ?? ''
  const phoneMasked = state.phoneMasked ?? ''
  const [code, setCode] = useState('')
  const [clientError, setClientError] = useState('')
  const formRef = useRef<HTMLFormElement>(null)
  const verifyMutation = useVerifyPhone()
  const resendMutation = useResendPhoneCode()
  const fieldErrors = useMemo(
    () => ({ ...extractFieldErrors(verifyMutation.error), ...(clientError ? { code: clientError } : {}) }),
    [verifyMutation.error, clientError],
  )
  useEffect(() => {
    if (verifyMutation.isError && Object.keys(fieldErrors).length > 0) {
      focusFirstInvalidField(formRef.current, fieldErrors)
    }
  }, [verifyMutation.isError, fieldErrors])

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
    if (!/^\d{6}$/.test(code)) {
      setClientError('6 rəqəmli təsdiq kodunu daxil edin.')
      focusFirstInvalidField(formRef.current, { code: '6 rəqəmli təsdiq kodunu daxil edin.' })
      return
    }
    setClientError('')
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
      setClientError('')
      verifyMutation.reset()
      if (response.data.verification_id) {
        setSearchParams({ verification_id: response.data.verification_id }, { replace: true })
      }
    } catch {
      // API errors are displayed below.
    }
  }

  const verifyError = verifyMutation.error as AxiosError<VerificationError> | null
  const resendError = resendMutation.error as AxiosError<VerificationError> | null
  const errorMessage = Object.keys(fieldErrors).length > 0 ? '' : (
    verifyError?.response?.data?.error?.message
      ?? verifyError?.response?.data?.message
      ?? resendError?.response?.data?.error?.message
      ?? resendError?.response?.data?.message
  )

  return (
    <main className="auth-page" data-theme="light">
      <div className="auth-visual">
        <Link to="/" className="auth-brand" aria-label={`${APP_NAME} ana səhifə`}>
          <img src={logoLight} alt={APP_NAME} />
        </Link>
        <div className="auth-visual-copy">
          <span className="auth-eyebrow">PHONE VERIFICATION</span>
          <h1>Hesabınızı<br /><em>təhlükəsiz</em> təsdiqləyin.</h1>
          <p>Telefon nömrəsinin təsdiqi hesabınıza giriş üçün tələb olunur.</p>
        </div>
        <div className="auth-visual-footer">© {new Date().getFullYear()} {APP_NAME}. Bütün hüquqlar qorunur.</div>
      </div>
      <section className="auth-panel">
        <div className="auth-mobile-brand"><Link to="/"><img src={logoDark} alt={APP_NAME} /></Link></div>
        <div className="auth-form-wrap">
          <span className="auth-eyebrow">SMS TƏSDİQİ</span>
          <h2>Telefon nömrənizi təsdiqləyin</h2>
          <p className="auth-subtitle">{phoneMasked ? <><strong>{phoneMasked}</strong> nömrəsinə göndərilən 6 rəqəmli kodu daxil edin.</> : 'SMS ilə göndərilən 6 rəqəmli kodu daxil edin.'}</p>
          <form ref={formRef} noValidate className="auth-form" onSubmit={handleSubmit}>
            <label className="auth-field">
              <span>Təsdiq kodu</span>
              <div className="auth-input-wrap">
                <LockKeyhole size={18} />
                <input
                  name="code"
                  data-validation-field="code"
                  autoComplete="one-time-code"
                  inputMode="numeric"
                  pattern="[0-9]{6}"
                  maxLength={6}
                  required
                  value={code}
                  onChange={event => { verifyMutation.reset(); resendMutation.reset(); setClientError(''); setCode(event.target.value.replace(/\D/g, '').slice(0, 6)) }}
                  placeholder="000000"
                />
              </div>
              {fieldErrors.code && <small className="auth-error" role="alert">{fieldErrors.code}</small>}
            </label>
            {errorMessage && <p className="auth-error" role="alert">{errorMessage}</p>}
            <button className="auth-submit" type="submit" disabled={verifyMutation.isPending}>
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
