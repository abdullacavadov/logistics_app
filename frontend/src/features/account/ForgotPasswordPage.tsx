import { useEffect, useState, type FormEvent } from "react";
import { Link, useNavigate } from "react-router-dom";
import type { AxiosError } from "axios";
import { ArrowRight, LockKeyhole } from "lucide-react";
import logoLight from "../../assets/img/logo-light.png";
import PhoneNumberField, {
    normalizePhoneNumber,
} from "../auth/PhoneNumberField";
import { authApi } from "../auth/api/authApi";
import type { ApiError } from "../../lib/api";

export default function ForgotPasswordPage() {
    const navigate = useNavigate();
    const [phone, setPhone] = useState("");
    const [phoneCountry, setPhoneCountry] = useState("AZ");
    const [verificationId, setVerificationId] = useState("");
    const [code, setCode] = useState("");
    const [password, setPassword] = useState("");
    const [confirmation, setConfirmation] = useState("");
    const [error, setError] = useState("");
    const [message, setMessage] = useState("");
    const [busy, setBusy] = useState(false);
    const [resendCountdown, setResendCountdown] = useState(0);
    useEffect(() => {
        if (resendCountdown <= 0) return;
        const timer = window.setTimeout(() => setResendCountdown((value) => Math.max(0, value - 1)), 1000);
        return () => window.clearTimeout(timer);
    }, [resendCountdown]);

    async function requestCode(event: FormEvent<HTMLFormElement>) {
        event.preventDefault();
        const normalized = normalizePhoneNumber(phone, phoneCountry);
        if (!normalized) {
            setError("Telefon nömrəsini düzgün daxil edin.");
            return;
        }
        setBusy(true);
        setError("");
        try {
            const response = await authApi.requestPasswordReset({
                phone: normalized,
            });
            setVerificationId(response.data.verification_id);
            setPhone(normalized);
            setMessage(response.message);
            setCode("");
            setResendCountdown(60);
        } catch (caught) {
            const apiError = caught as AxiosError<ApiError>;
            setError(
                apiError.response?.data?.error?.message ??
                    (apiError.response?.status === 429
                        ? `Sorğu limiti dolub. ${Math.max(1, Math.ceil(Number(apiError.response.headers["retry-after"] ?? 60) / 60))} dəqiqə sonra yenidən cəhd edin.`
                        : apiError.response?.data?.message) ??
                    "SMS sorğusu göndərilə bilmədi.",
            );
        } finally {
            setBusy(false);
        }
    }
    async function resendCode() {
        if (!verificationId || busy || resendCountdown > 0) return;
        setBusy(true);
        setError("");
        try {
            const response = await authApi.resendPasswordReset({ verification_id: verificationId });
            setCode("");
            setMessage(response.message);
            setResendCountdown(60);
        } catch (caught) {
            const apiError = caught as AxiosError<ApiError>;
            const retryAfter = Number(apiError.response?.headers["retry-after"] ?? 0);
            const bodyRetryAfter = Number((apiError.response?.data as { error?: { retry_after?: number } } | undefined)?.error?.retry_after ?? 0);
            setResendCountdown(Math.max(retryAfter, bodyRetryAfter));
            setError(apiError.response?.data?.error?.message ?? apiError.response?.data?.message ?? "Yeni SMS kodu göndərilmədi.");
        } finally {
            setBusy(false);
        }
    }

    async function reset(event: FormEvent<HTMLFormElement>) {
        event.preventDefault();
        if (!/^\d{4}$/.test(code)) {
            setError("4 rəqəmli SMS kodunu daxil edin.");
            return;
        }
        if (password.length < 8) {
            setError("Yeni şifrə ən azı 8 simvol olmalıdır.");
            return;
        }
        if (password !== confirmation) {
            setError("Şifrələrin təkrarı uyğun deyil.");
            return;
        }
        setBusy(true);
        setError("");
        try {
            await authApi.resetPassword({
                verification_id: verificationId,
                code,
                password,
                password_confirmation: confirmation,
            });
            navigate("/login", {
                replace: true,
                state: { passwordResetSuccess: true },
            });
        } catch (caught) {
            const apiError = caught as AxiosError<ApiError>;
            setError(
                apiError.response?.data?.error?.message ??
                    apiError.response?.data?.message ??
                    "Şifrəni yeniləmək mümkün olmadı.",
            );
        } finally {
            setBusy(false);
        }
    }
    return (
        <main className="auth-page" data-theme="light">
            <div className="auth-visual">
                <Link to="/" className="auth-brand">
                    <img src={logoLight} alt="YolDaş" className="auth-brand-logo" />
                </Link>
                <div className="auth-visual-copy">
                    <h1>
                        Hesabınıza
                        <br />
                        <em>yenidən</em> giriş əldə edin.
                    </h1>
                    <p>
                        Telefon təsdiqi ilə hesab şifrənizi təhlükəsiz
                        yeniləyin.
                    </p>
                </div>
            </div>
            <section className="auth-panel">
                <div className="auth-form-wrap">
                    <span className="auth-eyebrow">ŞİFRƏ BƏRPASI</span>
                    <h2>
                        {verificationId
                            ? "Yeni şifrə yaradın"
                            : "Şifrənizi unutmusunuz?"}
                    </h2>
                    <p className="auth-subtitle">
                        {verificationId
                            ? "SMS kodunu və yeni şifrənizi daxil edin."
                            : "Hesabınıza bağlı telefon nömrəsini daxil edin. Təsdiq kodu SMS ilə göndəriləcək."}
                    </p>
                    {message && verificationId && <p className="auth-subtitle" role="status">{message}</p>}
                    {!verificationId ? (
                        <form className="auth-form" onSubmit={requestCode}>
                            <label className="auth-field">
                                <span>Telefon nömrəsi</span>
                                <div className="auth-input-wrap auth-phone-input-wrap">
                                    <PhoneNumberField
                                        name="phone"
                                        countryIso2={phoneCountry}
                                        value={phone}
                                        onCountryChange={setPhoneCountry}
                                        onChange={setPhone}
                                        autoComplete="tel"
                                    />
                                </div>
                            </label>
                            {error && (
                                <p className="auth-error" role="alert">
                                    {error}
                                </p>
                            )}
                            <button
                                className="auth-submit"
                                type="submit"
                                disabled={busy}
                            >
                                {busy ? "Göndərilir…" : "Təsdiq kodu al"}{" "}
                                <ArrowRight size={18} />
                            </button>
                        </form>
                    ) : (
                        <form className="auth-form" onSubmit={reset}>
                            <label className="auth-field">
                                <span>SMS kodu</span>
                                <div className="auth-input-wrap">
                                    <LockKeyhole size={18} />
                                    <input
                                        autoComplete="one-time-code"
                                        inputMode="numeric"
                                        maxLength={4}
                                        required
                                        value={code}
                                        onChange={(event) =>
                                            setCode(
                                                event.target.value
                                                    .replace(/\D/g, "")
                                                    .slice(0, 4),
                                            )
                                        }
                                        placeholder="0000"
                                    />
                                </div>
                            </label>
                            <label className="auth-field">
                                <span>Yeni şifrə</span>
                                <div className="auth-input-wrap">
                                    <LockKeyhole size={18} />
                                    <input
                                        type="password"
                                        autoComplete="new-password"
                                        minLength={8}
                                        required
                                        value={password}
                                        onChange={(event) =>
                                            setPassword(event.target.value)
                                        }
                                    />
                                </div>
                            </label>
                            <label className="auth-field">
                                <span>Yeni şifrənin təkrarı</span>
                                <div className="auth-input-wrap">
                                    <LockKeyhole size={18} />
                                    <input
                                        type="password"
                                        autoComplete="new-password"
                                        minLength={8}
                                        required
                                        value={confirmation}
                                        onChange={(event) =>
                                            setConfirmation(event.target.value)
                                        }
                                    />
                                </div>
                            </label>
                            {error && (
                                <p className="auth-error" role="alert">
                                    {error}
                                </p>
                            )}
                            <button
                                className="auth-submit"
                                type="submit"
                                disabled={busy}
                            >
                                {busy ? "Yenilənir…" : "Şifrəni yenilə"}{" "}
                                <ArrowRight size={18} />
                            </button>
                            <p className="auth-switch">
                                Kod gəlmədi?{" "}
                                <button type="button" className="auth-inline-button" onClick={resendCode} disabled={busy || resendCountdown > 0}>
                                    {busy ? "Göndərilir…" : resendCountdown > 0 ? `Yenidən göndər (${resendCountdown}s)` : "Yenidən göndər"}
                                </button>
                            </p>
                            <p className="auth-subtitle" role="status" aria-live="polite">
                                {resendCountdown > 0 ? `Yeni kod istəməzdən əvvəl ${resendCountdown} saniyə gözləyin.` : "Yeni kod göndərə bilərsiniz."}
                            </p>
                        </form>
                    )}
                    <p className="auth-switch">
                        <Link to="/login">Giriş səhifəsinə qayıt</Link>
                    </p>
                </div>
            </section>
        </main>
    );
}
