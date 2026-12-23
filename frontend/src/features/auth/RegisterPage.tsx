import { APP_NAME } from "../../config/app";
import logoDark from "../../assets/img/logo-dark.png";
import logoLight from "../../assets/img/logo-light.png";
import { useEffect, useMemo, useRef, useState, type FormEvent } from "react";
import { useQuery } from "@tanstack/react-query";
import { catalogApi } from "../catalog/catalogApi";
import { Link, useNavigate } from "react-router-dom";
import {
    ArrowRight,
    Eye,
    EyeOff,
    LockKeyhole,
    Mail,
    UserRound,
} from "lucide-react";
import type { AxiosError } from "axios";
import { useAuth, useRegister } from "./hooks/useAuth";
import type { RegisterPayload } from "./api/authApi";
import PhoneNumberField, { normalizePhoneNumber } from "./PhoneNumberField";
import {
    extractFieldErrors,
    focusFirstInvalidField,
} from "../../lib/formValidation";

type RegisterErrors = {
    message?: string;
    errors?: Record<string, string[]>;
    error?: { message?: string };
};

export default function RegisterPage() {
    const navigate = useNavigate();
    const auth = useAuth();
    const registerMutation = useRegister();
    const formRef = useRef<HTMLFormElement>(null);
    const [clientErrors, setClientErrors] = useState<Record<string, string>>(
        {},
    );
    const [name, setName] = useState("");
    const [phone, setPhone] = useState("");
    const [phoneCountryIso2, setPhoneCountryIso2] = useState("AZ");
    const [phoneError, setPhoneError] = useState("");
    const [email, setEmail] = useState("");
    const [password, setPassword] = useState("");
    const [passwordConfirmation, setPasswordConfirmation] = useState("");
    const countries = useQuery({
        queryKey: ["catalog", "countries"],
        queryFn: catalogApi.countries,
    });
    const [countryId, setCountryId] = useState("");
    const [role, setRole] = useState<RegisterPayload["role"]>("shipper");
    const [terms, setTerms] = useState(false);
    const [showPassword, setShowPassword] = useState(false);

    useEffect(() => {
        if (auth.data?.data.user) navigate("/", { replace: true });
    }, [auth.data, navigate]);

    async function handleSubmit(event: FormEvent<HTMLFormElement>) {
        event.preventDefault();
        const normalizedPhone = normalizePhoneNumber(phone, phoneCountryIso2);
        const localErrors: Record<string, string> = {};
        if (!name.trim()) localErrors.name = "Ad və soyad daxil edin.";
        if (!phone.trim()) localErrors.phone = "Telefon nömrəsi mütləqdir.";
        else if (!normalizedPhone)
            localErrors.phone =
                "Seçilmiş ölkəyə uyğun düzgün telefon nömrəsi daxil edin.";
        if (email.trim() && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email.trim()))
            localErrors.email = "E-poçt ünvanını düzgün daxil edin.";
        if (!countryId) localErrors.country_id = "Qeydiyyat ölkəsini seçin.";
        if (password.length < 8)
            localErrors.password = "Şifrə ən azı 8 simvol olmalıdır.";
        if (passwordConfirmation !== password)
            localErrors.password_confirmation = "Şifrələr eyni deyil.";
        if (!terms)
            localErrors.terms = "İstifadə şərtlərini qəbul etməlisiniz.";
        if (Object.keys(localErrors).length > 0) {
            setClientErrors(localErrors);
            setPhoneError(localErrors.phone ?? "");
            focusFirstInvalidField(formRef.current, localErrors);
            return;
        }
        if (!normalizedPhone) {
            // Mövcud telefon validasiyası mexanizminə uyğun xəta göstər
            return;
        }
        setClientErrors({});
        setPhoneError("");
        const payload: RegisterPayload = {
            name: name.trim(),
            phone: normalizedPhone,
            email: email.trim() || undefined,
            password,
            password_confirmation: passwordConfirmation,
            country_id: Number(countryId),
            role,
            terms,
        };
        try {
            const response = await registerMutation.mutateAsync(payload);
            navigate(
                "/verify-phone?verification_id=" +
                    encodeURIComponent(response.data.verification_id),
                {
                    replace: true,
                    state: {
                        verificationId: response.data.verification_id,
                        phoneMasked: response.data.phone_masked,
                    },
                },
            );
        } catch (caught) {
            const apiData = (
                caught as AxiosError<
                    RegisterErrors & {
                        data?: {
                            verification_id?: string;
                            phone_masked?: string;
                        };
                    }
                >
            ).response?.data;
            if (apiData?.data?.verification_id) {
                navigate(
                    "/verify-phone?verification_id=" +
                        encodeURIComponent(apiData.data.verification_id),
                    {
                        replace: true,
                        state: {
                            verificationId: apiData.data.verification_id,
                            phoneMasked: apiData.data.phone_masked,
                        },
                    },
                );
            }
        }
    }

    const error = registerMutation.error as AxiosError<RegisterErrors> | null;
    const fieldErrors = useMemo(
        () => ({
            ...extractFieldErrors(registerMutation.error),
            ...clientErrors,
        }),
        [registerMutation.error, clientErrors],
    );
    useEffect(() => {
        if (registerMutation.isError && Object.keys(fieldErrors).length > 0) {
            focusFirstInvalidField(formRef.current, fieldErrors);
        }
    }, [registerMutation.isError, fieldErrors]);
    const errorMessage =
        Object.keys(fieldErrors).length > 0
            ? ""
            : (error?.response?.data?.error?.message ??
              error?.response?.data?.message ??
              (registerMutation.isError
                  ? "Qeydiyyat zamanı xəta baş verdi. Məlumatları yoxlayın."
                  : ""));

    return (
        <main className="auth-page auth-page-register" data-theme="light">
            <div className="auth-visual">
                <Link
                    to="/"
                    className="auth-brand"
                    aria-label={`${APP_NAME} ana səhifə`}
                >
                    <img src={logoLight} alt={APP_NAME} />
                </Link>
                <div className="auth-visual-copy">
                    <span className="auth-eyebrow">YOUR LOGISTICS NETWORK</span>
                    <h1>
                        Logistika
                        <br />
                        <em>şəbəkəniz</em> bir addımda.
                    </h1>
                    <p>
                        Hesab yaradın, elanları idarə edin və yeni
                        tərəfdaşlıqlar qurun.
                    </p>
                </div>
                <div className="auth-visual-footer">
                    © {new Date().getFullYear()} {APP_NAME}. Bütün hüquqlar
                    qorunur.
                </div>
            </div>
            <section className="auth-panel">
                <div className="auth-mobile-brand">
                    <Link to="/">
                        <img src={logoDark} alt={APP_NAME} />
                    </Link>
                </div>
                <div className="auth-form-wrap auth-form-wrap-wide">
                    <span className="auth-eyebrow">
                        {APP_NAME.toLocaleUpperCase("az-AZ")} PLATFORMASINA
                        QOŞULUN
                    </span>
                    <h2>Yeni hesab yaradın</h2>
                    <p className="auth-subtitle">
                        Başlamaq üçün məlumatlarınızı daxil edin.
                    </p>
                    <form
                        ref={formRef}
                        noValidate
                        className="auth-form"
                        onSubmit={handleSubmit}
                    >
                        <label className="auth-field">
                            <span>Ad və soyad</span>
                            <div className="auth-input-wrap">
                                <UserRound size={18} />
                                <input
                                    name="name"
                                    data-validation-field="name"
                                    required
                                    maxLength={150}
                                    autoComplete="name"
                                    value={name}
                                    onChange={(e) => {
                                        registerMutation.reset();
                                        setClientErrors({});
                                        setName(e.target.value);
                                    }}
                                    placeholder="Adınız və soyadınız"
                                />
                                {fieldErrors.name && (
                                    <small className="auth-error" role="alert">
                                        {fieldErrors.name}
                                    </small>
                                )}
                            </div>
                        </label>
                        <label className="auth-field">
                            <span>Qeydiyyat ölkəsi</span>
                            <select
                                name="country_id"
                                data-validation-field="country_id"
                                className="auth-select"
                                value={countryId}
                                onChange={(e) => {
                                    registerMutation.reset();
                                    setClientErrors({});
                                    setCountryId(e.target.value);
                                    const selected = countries.data?.find(
                                        (country) =>
                                            country.id ===
                                            Number(e.target.value),
                                    );
                                    if (selected) {
                                        setPhoneCountryIso2(selected.iso2);
                                        setPhone("");
                                        setPhoneError("");
                                    }
                                }}
                                required
                                disabled={
                                    countries.isLoading || countries.isError
                                }
                            >
                                <option value="">
                                    {countries.isLoading
                                        ? "Ölkələr yüklənir…"
                                        : "Ölkə seçin"}
                                </option>
                                {(countries.data ?? []).map((country) => (
                                    <option key={country.id} value={country.id}>
                                        {country.name}
                                    </option>
                                ))}
                            </select>
                            {fieldErrors.country_id && (
                                <small className="auth-error" role="alert">
                                    {fieldErrors.country_id}
                                </small>
                            )}
                            {countries.isError && (
                                <small className="auth-error">
                                    Ölkə siyahısını yükləmək mümkün olmadı.
                                    Səhifəni yeniləyin.
                                </small>
                            )}
                        </label>
                        <div className="auth-form-row">
                            <label className="auth-field">
                                <span>
                                    Telefon <small>(məcburidir)</small>
                                </span>
                                <div className="auth-input-wrap auth-phone-input-wrap">
                                    <PhoneNumberField
                                        name="phone"
                                        required
                                        countryIso2={phoneCountryIso2}
                                        value={phone}
                                        onCountryChange={(iso2) => {
                                            registerMutation.reset();
                                            setClientErrors({});
                                            setPhoneCountryIso2(iso2);
                                            setPhone("");
                                            setPhoneError("");
                                        }}
                                        onChange={(value) => {
                                            registerMutation.reset();
                                            setClientErrors({});
                                            setPhone(value);
                                            setPhoneError("");
                                        }}
                                    />
                                </div>
                                {(phoneError || fieldErrors.phone) && (
                                    <small className="auth-error" role="alert">
                                        {phoneError || fieldErrors.phone}
                                    </small>
                                )}
                            </label>
                            <label className="auth-field">
                                <span>E-poçt</span>
                                <div className="auth-input-wrap">
                                    <Mail size={18} />
                                    <input
                                        name="email"
                                        data-validation-field="email"
                                        type="email"
                                        autoComplete="email"
                                        value={email}
                                        onChange={(e) => {
                                            registerMutation.reset();
                                            setClientErrors({});
                                            setEmail(e.target.value);
                                        }}
                                        placeholder="name@example.com"
                                    />
                                    {fieldErrors.email && (
                                        <small
                                            className="auth-error"
                                            role="alert"
                                        >
                                            {fieldErrors.email}
                                        </small>
                                    )}
                                </div>
                            </label>
                        </div>

                        <label className="auth-field">
                            <span>Hesab növü</span>
                            <select
                                name="role"
                                data-validation-field="role"
                                className="auth-select"
                                value={role}
                                onChange={(e) => {
                                    registerMutation.reset();
                                    setClientErrors({});
                                    setRole(
                                        e.target
                                            .value as RegisterPayload["role"],
                                    );
                                }}
                            >
                                <option value="shipper">Yük sahibi</option>
                                <option value="carrier">Daşıyıcı</option>
                                <option value="forwarder">Ekspeditor</option>
                                <option value="business_owner">Məkan sahibi (mağaza, otel, YDM və s.)</option>
                            </select>
                            {fieldErrors.role && (
                                <small className="auth-error" role="alert">
                                    {fieldErrors.role}
                                </small>
                            )}
                        </label>
                        <div className="auth-form-row">
                            <label className="auth-field">
                                <span>Şifrə</span>
                                <div className="auth-input-wrap">
                                    <LockKeyhole size={18} />
                                    <input
                                        name="password"
                                        data-validation-field="password"
                                        required
                                        minLength={8}
                                        autoComplete="new-password"
                                        type={
                                            showPassword ? "text" : "password"
                                        }
                                        value={password}
                                        onChange={(e) => {
                                            registerMutation.reset();
                                            setClientErrors({});
                                            setPassword(e.target.value);
                                        }}
                                        placeholder="Minimum 8 simvol"
                                    />
                                    <button
                                        className="auth-password-toggle"
                                        type="button"
                                        onClick={() =>
                                            setShowPassword(!showPassword)
                                        }
                                        aria-label={
                                            showPassword
                                                ? "Şifrəni gizlət"
                                                : "Şifrəni göstər"
                                        }
                                    >
                                        {showPassword ? (
                                            <EyeOff size={17} />
                                        ) : (
                                            <Eye size={17} />
                                        )}
                                    </button>
                                </div>
                                {fieldErrors.password && (
                                    <small className="auth-error" role="alert">
                                        {fieldErrors.password}
                                    </small>
                                )}
                            </label>
                            <label className="auth-field">
                                <span>Şifrənin təkrarı</span>
                                <div className="auth-input-wrap">
                                    <LockKeyhole size={18} />
                                    <input
                                        name="password_confirmation"
                                        data-validation-field="password_confirmation"
                                        required
                                        minLength={8}
                                        autoComplete="new-password"
                                        type={
                                            showPassword ? "text" : "password"
                                        }
                                        value={passwordConfirmation}
                                        onChange={(e) => {
                                            registerMutation.reset();
                                            setClientErrors({});
                                            setPasswordConfirmation(
                                                e.target.value,
                                            );
                                        }}
                                        placeholder="Şifrəni təkrarlayın"
                                    />
                                    <button
                                        className="auth-password-toggle"
                                        type="button"
                                        onClick={() =>
                                            setShowPassword(!showPassword)
                                        }
                                        aria-label={
                                            showPassword
                                                ? "Şifrəni gizlət"
                                                : "Şifrəni göstər"
                                        }
                                    >
                                        {showPassword ? (
                                            <EyeOff size={17} />
                                        ) : (
                                            <Eye size={17} />
                                        )}
                                    </button>
                                </div>
                                {fieldErrors.password_confirmation && (
                                    <small className="auth-error" role="alert">
                                        {fieldErrors.password_confirmation}
                                    </small>
                                )}
                            </label>
                        </div>
                        <label className="auth-terms">
                            <input
                                name="terms"
                                data-validation-field="terms"
                                type="checkbox"
                                checked={terms}
                                onChange={(e) => {
                                    registerMutation.reset();
                                    setClientErrors({});
                                    setTerms(e.target.checked);
                                }}
                                required
                            />
                            <span>
                                Qeydiyyatdan keçməklə{" "}
                                <Link to="/terms" target="_blank">
                                    İstifadə şərtlərini
                                </Link>{" "}
                                qəbul edirəm.
                            </span>
                            {fieldErrors.terms && (
                                <small className="auth-error" role="alert">
                                    {fieldErrors.terms}
                                </small>
                            )}
                        </label>
                        {errorMessage && (
                            <p className="auth-error" role="alert">
                                {errorMessage}
                            </p>
                        )}
                        <button
                            className="auth-submit"
                            type="submit"
                            disabled={registerMutation.isPending}
                        >
                            {registerMutation.isPending
                                ? "Hesab yaradılır…"
                                : "Qeydiyyatı tamamla"}{" "}
                            <ArrowRight size={18} />
                        </button>
                    </form>
                    <p className="auth-switch">
                        Artıq hesabınız var? <Link to="/login">Daxil olun</Link>
                    </p>
                </div>
            </section>
        </main>
    );
}
