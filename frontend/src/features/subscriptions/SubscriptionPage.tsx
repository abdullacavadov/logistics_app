import { APP_NAME } from "../../config/app";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { useSearchParams } from "react-router-dom";
import { RefreshCw } from "lucide-react";
import { useAuth } from "../auth/hooks/useAuth";
import { MyWorkspaceSidebar } from "../marketplace/components/MyWorkspaceSidebar";
import { UnifiedTopbar } from "../marketplace/components/UnifiedTopbar";
import { subscriptionsApi } from "./subscriptionsApi";
import { formatUsdPrice } from "../../lib/money";
import { useState } from "react";

export default function SubscriptionPage() {
    const auth = useAuth();
    const queryClient = useQueryClient();
    const [searchParams] = useSearchParams();
    const roles = auth.data?.data.roles ?? [];
    const isCarrier = roles.includes("carrier") || roles.includes("forwarder");
    const [promoCode, setPromoCode] = useState("");
    const paymentResult = searchParams.get("payment");
    const current = useQuery({
        queryKey: ["my-subscription"],
        queryFn: subscriptionsApi.mine,
        enabled: isCarrier,
    });
    const payments = useQuery({
        queryKey: ["my-subscription-payments"],
        queryFn: subscriptionsApi.payments,
        enabled: isCarrier,
    });
    const hasPreviousSuccessfulPayment =
        payments.data?.some((payment) => payment.status === "success") ?? false;
    const canUsePromoCode =
        !current.isLoading &&
        !payments.isLoading &&
        !current.data?.is_active &&
        !hasPreviousSuccessfulPayment;
    const quote = useQuery({
        queryKey: ["subscription-quote", canUsePromoCode ? promoCode : ""],
        queryFn: () =>
            subscriptionsApi.quote(canUsePromoCode ? promoCode : undefined),
        enabled: isCarrier,
    });

    const checkout = useMutation({
        mutationFn: () =>
            subscriptionsApi.checkout(canUsePromoCode ? promoCode : undefined),
        onSuccess: (result) => {
            window.location.assign(result.checkout_url);
        },
    });

    const cancel = useMutation({
        mutationFn: subscriptionsApi.cancel,
        onSuccess: async () => {
            await queryClient.invalidateQueries({
                queryKey: ["my-subscription"],
            });
        },
    });

    const refreshPayment = useMutation({
        mutationFn: subscriptionsApi.refreshPayment,
        onSuccess: async () => {
            await Promise.all([
                queryClient.invalidateQueries({
                    queryKey: ["my-subscription-payments"],
                }),
                queryClient.invalidateQueries({
                    queryKey: ["my-subscription"],
                }),
            ]);
        },
    });

    const quoteError = quote.error as {
        response?: {
            data?: { error?: { message?: string }; message?: string };
        };
    } | null;
    const quoteErrorText =
        quoteError?.response?.data?.error?.message ??
        quoteError?.response?.data?.message;
    const checkoutError = checkout.error as {
        response?: {
            data?: { error?: { message?: string }; message?: string };
        };
    } | null;
    const checkoutErrorText =
        checkoutError?.response?.data?.error?.message ??
        checkoutError?.response?.data?.message;
    const subscription = current.data?.subscription;
    const isActive = current.data?.is_active ?? false;

    const paymentMessages: Record<string, string> = {
        success: "Ödəniş təsdiqləndi və abunəliyiniz aktivləşdirildi.",
        success_card_not_saved:
            "Ödəniş təsdiqləndi. Lakin bank kart tokenini qaytarmadı; avtomatik yenilənmə aktiv deyil.",
        failed: "Ödəniş tamamlanmadı. Abunəliyi yenidən başlada bilərsiniz.",
        processing:
            "Bank ödənişi hələ emal edir. Bir qədər sonra səhifəni yeniləyin.",
        verification_pending:
            "Bank ödənişini təhlükəsiz təsdiqləmək mümkün olmadı. Təkrar ödəniş yaratmazdan əvvəl dəstək xidməti ilə əlaqə saxlayın.",
    };

    return (
        <div className="app-shell" data-theme="light">
            <MyWorkspaceSidebar />
            <div className="workspace">
                <UnifiedTopbar page="Tariflər və abunəlik" />
                <main className="content-area">
                    <section className="form-page">
                        <div className="form-page-heading">
                            <div>
                                <span className="overline">SUBSCRIPTION</span>
                                <h2>Aylıq daşıyıcı abunəliyi</h2>
                            </div>
                        </div>

                        {paymentResult && paymentMessages[paymentResult] && (
                            <div
                                className={
                                    paymentResult === "success"
                                        ? "my-loads-state-success"
                                        : "my-loads-state-danger"
                                }
                                role="status"
                            >
                                {paymentMessages[paymentResult]}
                                <a
                                    href="/pricing-analytics"
                                    className="brand-button"
                                >
                                    OK
                                </a>
                            </div>
                        )}

                        {!isCarrier && !auth.isLoading && (
                            <p className="my-loads-state">
                                Bu abunəlik yalnız sürücü və ekspeditor
                                hesabları üçündür.
                                <small>
                                    Qiymət vahid USD baza məbləğinin profil
                                    ölkənizin əmsalına vurulması ilə hesablanır.
                                </small>
                            </p>
                        )}

                        {isCarrier && (
                            <>
                                <section className="my-loads-stats">
                                    <article>
                                        <div>
                                            <small>Abunəlik statusu</small>
                                            <strong>
                                                {current.isLoading
                                                    ? "—"
                                                    : subscription?.status ===
                                                        "grace"
                                                      ? "Ödəniş üçün güzəşt müddəti"
                                                      : isActive
                                                        ? "Aktiv"
                                                        : subscription?.status ===
                                                            "payment_failed"
                                                          ? "Ödəniş uğursuz"
                                                          : "Aktiv deyil"}
                                            </strong>
                                        </div>
                                    </article>
                                    <article>
                                        <div>
                                            <small>Bitmə tarixi</small>
                                            <strong>
                                                {subscription?.ends_at
                                                    ? new Date(
                                                          subscription.ends_at,
                                                      ).toLocaleDateString(
                                                          "ru-RU",
                                                      )
                                                    : "—"}
                                            </strong>
                                        </div>
                                    </article>
                                    <article>
                                        <div>
                                            <small>Avtomatik yenilənmə</small>
                                            <strong>
                                                {subscription?.auto_renew
                                                    ? "Aktiv"
                                                    : "Deaktiv"}
                                            </strong>
                                        </div>
                                    </article>
                                </section>

                                <section className="my-loads-section">
                                    <div className="my-loads-section-heading">
                                        <div>
                                            <h3>
                                                Sizin region üzrə aylıq qiymət
                                            </h3>
                                        </div>
                                        <button
                                            className="my-loads-refresh"
                                            onClick={() => quote.refetch()}
                                            disabled={quote.isFetching}
                                        >
                                            <RefreshCw size={16} /> Yenilə
                                        </button>
                                    </div>
                                    {quote.isLoading ? (
                                        <div className="my-loads-state">
                                            Qiymət hesablanır…
                                        </div>
                                    ) : quote.isError ? (
                                        <div className="my-loads-state">
                                            <strong>
                                                Qiyməti hesablamaq mümkün olmadı
                                            </strong>
                                            <p>
                                                {quoteErrorText ??
                                                    "Administrator baza qiymətini və ölkə əmsalını təyin etməlidir."}
                                            </p>
                                        </div>
                                    ) : (
                                        quote.data && (
                                            <article className="my-load-card">
                                                <div className="my-load-card-main">
                                                    <h4>
                                                        {
                                                            quote.data
                                                                .country_name
                                                        }{" "}
                                                        (
                                                        {
                                                            quote.data
                                                                .country_iso2
                                                        }
                                                        )
                                                    </h4>
                                                    <div className="my-load-meta">
                                                        <span>
                                                            Baza qiyməti:{" "}
                                                            {formatUsdPrice(
                                                                quote.data
                                                                    .base_monthly_price_usd,
                                                                "USD",
                                                            )}
                                                        </span>
                                                        <span>
                                                            Ölkə əmsalı: ×
                                                            {Number(
                                                                quote.data
                                                                    .country_multiplier,
                                                            ).toFixed(2)}
                                                        </span>
                                                    </div>
                                                </div>
                                                <div className="my-load-card-aside">
                                                    <small>Aylıq yekun</small>
                                                    {quote.data
                                                        .discount_amount_usd >
                                                        0 && (
                                                        <del className="my-load-meta">
                                                            {formatUsdPrice(
                                                                quote.data
                                                                    .subtotal,
                                                                "USD",
                                                            )}
                                                        </del>
                                                    )}
                                                    <strong>
                                                        {formatUsdPrice(
                                                            quote.data.total,
                                                            "USD",
                                                        )}
                                                    </strong>
                                                </div>
                                            </article>
                                        )
                                    )}
                                    {isActive && subscription && (
                                        <div
                                            className="my-loads-state"
                                            style={{ minHeight: "20px" }}
                                        >
                                            <p>
                                                Hazırkı kart:{" "}
                                                {subscription.payment_card_display_name ??
                                                    "Məlumat yoxdur"}{" "}
                                                {subscription.payment_card_brand
                                                    ? `· ${subscription.payment_card_brand}`
                                                    : ""}
                                            </p>
                                            {subscription.payment_card_expiration && (
                                                <p>
                                                    Bitmə tarixi:{" "}
                                                    {new Date(
                                                        subscription.payment_card_expiration,
                                                    ).toLocaleDateString(
                                                        "ru-RU",
                                                    )}
                                                </p>
                                            )}
                                        </div>
                                    )}
                                    {checkoutErrorText && (
                                        <p className="auth-error" role="alert">
                                            {checkoutErrorText}
                                        </p>
                                    )}
                                    {cancel.isError && (
                                        <p className="auth-error" role="alert">
                                            Avtomatik yenilənməni dayandırmaq
                                            mümkün olmadı.
                                        </p>
                                    )}
                                    {refreshPayment.isError && (
                                        <p className="auth-error" role="alert">
                                            Bank ödəniş statusunu yoxlamaq
                                            mümkün olmadı. Bir qədər sonra
                                            yenidən cəhd edin.
                                        </p>
                                    )}
                                    {canUsePromoCode && (
                                        <div
                                            className="my-loads-state"
                                            style={{
                                                minHeight: "20px",
                                                flexDirection: "row",
                                                gap: 10,
                                                alignItems: "center",
                                            }}
                                        >
                                            <label
                                                className="data-field"
                                                style={{ width: "60%" }}
                                            >
                                                <input
                                                    value={promoCode}
                                                    onChange={(event) =>
                                                        setPromoCode(
                                                            event.target.value.toUpperCase(),
                                                        )
                                                    }
                                                    placeholder="Promokodu daxil edin (varsa)"
                                                    maxLength={64}
                                                />
                                            </label>
                                            <button
                                                type="button"
                                                className="brand-button"
                                                onClick={() => quote.refetch()}
                                                disabled={quote.isFetching}
                                                style={{ height: "43px" }}
                                            >
                                                Tətbiq et
                                            </button>
                                        </div>
                                    )}
                                    {quote.data && (
                                        <div
                                            style={{
                                                display: "flex",
                                                flexDirection: "column",
                                                gap: 5,
                                                padding: "0 35px",
                                                fontSize: "12px",
                                            }}
                                        >
                                            <span>
                                                Baza endirimi:{" "}
                                                {
                                                    quote.data
                                                        .automatic_discount_percent
                                                }
                                                %
                                            </span>
                                            {quote.data.promo_discount_percent >
                                                0 && (
                                                <span>
                                                    Promo endirimi:{" "}
                                                    {
                                                        quote.data
                                                            .promo_discount_percent
                                                    }
                                                    %
                                                </span>
                                            )}
                                        </div>
                                    )}
                                    <div className="data-form-actions">
                                        {!isActive && (
                                            <button
                                                className="primary-button"
                                                onClick={() =>
                                                    checkout.mutate()
                                                }
                                                disabled={
                                                    checkout.isPending ||
                                                    !quote.data
                                                        ?.payment_available
                                                }
                                            >
                                                {checkout.isPending
                                                    ? "Bank səhifəsi hazırlanır…"
                                                    : "Abunəlik al"}
                                            </button>
                                        )}
                                        {isActive &&
                                            subscription?.status ===
                                                "grace" && (
                                                <button
                                                    className="primary-button"
                                                    onClick={() =>
                                                        checkout.mutate()
                                                    }
                                                    disabled={
                                                        checkout.isPending ||
                                                        !quote.data
                                                            ?.payment_available
                                                    }
                                                >
                                                    {checkout.isPending
                                                        ? "Bank səhifəsi hazırlanır…"
                                                        : "Kartı yenilə və ödənişi et"}
                                                </button>
                                            )}
                                        {isActive &&
                                            subscription?.auto_renew && (
                                                <button
                                                    className="outline-action-danger"
                                                    onClick={() =>
                                                        cancel.mutate()
                                                    }
                                                    disabled={cancel.isPending}
                                                >
                                                    {cancel.isPending
                                                        ? "Dayandırılır…"
                                                        : "Avtomatik yenilənməni dayandır"}
                                                </button>
                                            )}
                                    </div>
                                    {!quote.data?.payment_available && (
                                        <p className="auth-subtitle">
                                            Kapital Bank merchant API
                                            məlumatları serverdə konfiqurasiya
                                            edilməyib. Ödəniş düyməsi
                                            konfiqurasiya tamamlanana qədər
                                            deaktivdir.
                                        </p>
                                    )}
                                    <p
                                        className="auth-subtitle"
                                        style={{
                                            padding: "0 35px",
                                            fontSize: "12px",
                                            textAlign: "right",
                                        }}
                                    >
                                        Kart məlumatları {APP_NAME} serverində
                                        saxlanmır.
                                    </p>
                                </section>
                                <section
                                    className="my-loads-section"
                                    style={{ marginTop: "30px" }}
                                >
                                    <div className="my-loads-section-heading">
                                        <div>
                                            <h3>Ödəniş tarixçəsi</h3>
                                            <p>
                                                Hər ödəniş üçün həmin anda
                                                tətbiq edilmiş USD baza qiyməti
                                                və ölkə əmsalı saxlanılır.
                                            </p>
                                        </div>
                                        <button
                                            className="my-loads-refresh"
                                            onClick={() => payments.refetch()}
                                            disabled={payments.isFetching}
                                        >
                                            Yenilə
                                        </button>
                                    </div>
                                    {payments.isLoading ? (
                                        <div className="my-loads-state">
                                            Ödəniş tarixçəsi yüklənir…
                                        </div>
                                    ) : payments.isError ? (
                                        <div className="my-loads-state">
                                            Ödəniş tarixçəsini yükləmək mümkün
                                            olmadı.
                                        </div>
                                    ) : !payments.data?.length ? (
                                        <div className="my-loads-state">
                                            Hələ ödəniş tarixçəsi yoxdur.
                                        </div>
                                    ) : (
                                        <div className="my-loads-list">
                                            {payments.data.map((payment) => {
                                                const statusLabel: Record<
                                                    string,
                                                    string
                                                > = {
                                                    success: "Ödənilib",
                                                    failed: "Uğursuz",
                                                    processing: "Yoxlanılır",
                                                    initiated: "Başladılıb",
                                                    cancelled: "Ləğv edilib",
                                                    refunded: "Geri qaytarılıb",
                                                };
                                                return (
                                                    <article
                                                        className="my-load-card"
                                                        key={payment.id}
                                                    >
                                                        <div className="my-load-card-main">
                                                            <div className="my-load-card-top">
                                                                <span className="my-load-id">
                                                                    PAY-
                                                                    {payment.id}
                                                                </span>
                                                                <span className="my-load-status">
                                                                    {statusLabel[
                                                                        payment
                                                                            .status
                                                                    ] ??
                                                                        payment.status}
                                                                </span>
                                                            </div>
                                                            <h4>
                                                                {payment.country_name ??
                                                                    "Ölkə qeydi yoxdur"}
                                                                {payment.country_iso2
                                                                    ? ` · ${payment.country_iso2}`
                                                                    : ""}
                                                            </h4>
                                                            <div className="my-load-meta">
                                                                <span>
                                                                    {new Date(
                                                                        payment.created_at,
                                                                    ).toLocaleString(
                                                                        "az-AZ",
                                                                    )}
                                                                </span>
                                                                <span>
                                                                    Baza:{" "}
                                                                    {payment.base_amount_usd ===
                                                                    null
                                                                        ? "—"
                                                                        : formatUsdPrice(
                                                                              payment.base_amount_usd,
                                                                              "USD",
                                                                          )}{" "}
                                                                    · Əmsal:{" "}
                                                                    {payment.country_multiplier ===
                                                                    null
                                                                        ? "—"
                                                                        : `×${Number(payment.country_multiplier).toFixed(4)}`}
                                                                </span>
                                                                {payment.failure_reason && (
                                                                    <span>
                                                                        {
                                                                            payment.failure_reason
                                                                        }
                                                                    </span>
                                                                )}
                                                                {payment.status ===
                                                                    "processing" &&
                                                                    [
                                                                        "PartiallyPaid",
                                                                        "AmountOrCurrencyMismatch",
                                                                        "CreationUnverified",
                                                                    ].includes(
                                                                        payment.provider_status ??
                                                                            "",
                                                                    ) && (
                                                                        <small className="auth-error">
                                                                            Əl
                                                                            ilə
                                                                            yoxlama
                                                                            tələb
                                                                            olunur.
                                                                            Təkrar
                                                                            ödəniş
                                                                            təhlükəsizlik
                                                                            səbəbi
                                                                            ilə
                                                                            bloklanıb.
                                                                        </small>
                                                                    )}
                                                                {payment.status ===
                                                                    "processing" &&
                                                                    ![
                                                                        "PartiallyPaid",
                                                                        "AmountOrCurrencyMismatch",
                                                                        "CreationUnverified",
                                                                    ].includes(
                                                                        payment.provider_status ??
                                                                            "",
                                                                    ) && (
                                                                        <button
                                                                            type="button"
                                                                            className="outline-action"
                                                                            disabled={
                                                                                refreshPayment.isPending
                                                                            }
                                                                            onClick={() =>
                                                                                refreshPayment.mutate(
                                                                                    payment.id,
                                                                                )
                                                                            }
                                                                        >
                                                                            {refreshPayment.isPending &&
                                                                            refreshPayment.variables ===
                                                                                payment.id
                                                                                ? "Yoxlanılır…"
                                                                                : "Bank statusunu yoxla"}
                                                                        </button>
                                                                    )}
                                                            </div>
                                                        </div>
                                                        <div className="my-load-card-aside">
                                                            <small>
                                                                {payment.paid_at
                                                                    ? "Ödəniş tarixi"
                                                                    : "Məbləğ"}
                                                            </small>
                                                            <strong>
                                                                {formatUsdPrice(
                                                                    payment.amount,
                                                                    "USD",
                                                                )}
                                                            </strong>
                                                            {payment.paid_at && (
                                                                <small>
                                                                    {new Date(
                                                                        payment.paid_at,
                                                                    ).toLocaleDateString(
                                                                        "az-AZ",
                                                                    )}
                                                                </small>
                                                            )}
                                                        </div>
                                                    </article>
                                                );
                                            })}
                                        </div>
                                    )}
                                </section>
                            </>
                        )}
                    </section>
                </main>
            </div>
        </div>
    );
}
