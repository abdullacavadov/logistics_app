import { useState } from "react";
import { useMutation, useQuery } from "@tanstack/react-query";
import { Link, useParams } from "react-router-dom";
import { CreditCard, ArrowLeft, Tag } from "lucide-react";
import { MyWorkspaceSidebar } from "../marketplace/components/MyWorkspaceSidebar";
import { UnifiedTopbar } from "../marketplace/components/UnifiedTopbar";
import { businessPlacesApi } from "./businessPlacesApi";

export default function BusinessPlaceCheckoutPage() {
    const { id: rawId } = useParams();
    const id = Number(rawId);
    const [promoInput, setPromoInput] = useState("");
    const [appliedPromo, setAppliedPromo] = useState("");
    const placeQuery = useQuery({
        queryKey: ["business-places"],
        queryFn: businessPlacesApi.mine,
    });
    const baseQuote = useQuery({
        queryKey: ["business-place-quote", id, ""],
        queryFn: () => businessPlacesApi.quote(id),
        enabled: Number.isInteger(id) && id > 0,
        retry: false,
    });
    const place = placeQuery.data?.find((p) => p.id === id);
    const quote = useQuery({
        queryKey: ["business-place-quote", id, appliedPromo],
        queryFn: () => businessPlacesApi.quote(id, appliedPromo || undefined),
        enabled: Number.isInteger(id) && id > 0,
        retry: false,
    });
    const checkout = useMutation({
        mutationFn: () =>
            businessPlacesApi.checkout(id, appliedPromo || undefined),
        onSuccess: (result) => window.location.assign(result.checkout_url),
    });
    const quoteData = quote.data ?? baseQuote.data;
    const promoError =
        (quote.error as any)?.response?.data?.errors?.promo_code?.[0] ??
        (appliedPromo && quote.isError
            ? (quote.error as any)?.response?.data?.error?.message
            : null);
    const applyPromo = () => setAppliedPromo(promoInput.trim());
    return (
        <div className="app-shell" data-theme="light">
            <MyWorkspaceSidebar />
            <div className="workspace">
                <UnifiedTopbar page="Məkan abunəliyi" />
                <main className="content-area">
                    <section className="form-page business-place-checkout">
                        <div className="form-page-heading">
                            <div>
                                <span className="overline">
                                    MONTHLY SUBSCRIPTION
                                </span>
                                <h2>Abunəlik ödənişi</h2>
                                <p>
                                    Qiyməti və endirimləri yoxlayın. Bank
                                    ödənişinə yalnız təsdiqdən sonra
                                    keçəcəksiniz.
                                </p>
                            </div>
                            <Link
                                to="/my/business-places"
                                className="outline-action"
                            >
                                <ArrowLeft size={15} /> Məkanlara qayıt
                            </Link>
                        </div>
                        {placeQuery.isLoading || baseQuote.isLoading ? (
                            <div className="my-loads-state">
                                Qiymət hesablanır…
                            </div>
                        ) : placeQuery.isError ||
                          !place ||
                          baseQuote.isError ? (
                            <div className="my-loads-state-danger">
                                Məkan və ya abunə qiyməti yüklənmədi. Məkanlar
                                siyahısına qayıdıb yenidən cəhd edin.
                            </div>
                        ) : (
                            quoteData && (
                                <>
                                    <section className="my-loads-section place-checkout-summary">
                                        <div>
                                            <small>Məkan</small>
                                            <h3>{place.name}</h3>
                                            <p>
                                                {place.category_name} ·{" "}
                                                {place.country_name} ·{" "}
                                                {place.city_name ??
                                                    place.address}
                                            </p>
                                        </div>
                                        <div className="place-checkout-price-row">
                                            <span>Baza aylıq qiymət</span>
                                            <strong>
                                                {Number(
                                                    quoteData.base_price_usd,
                                                ).toFixed(2)}{" "}
                                                USD
                                            </strong>
                                        </div>
                                        {Number(
                                            quoteData.country_multiplier,
                                        ) !== 1 && (
                                            <div className="place-checkout-price-row">
                                                <span>
                                                    Ölkə əmsalı (
                                                    {
                                                        quoteData.country_multiplier
                                                    }
                                                    ×)
                                                </span>
                                                <strong>
                                                    {Number(
                                                        quoteData.subtotal_usd,
                                                    ).toFixed(2)}{" "}
                                                    USD
                                                </strong>
                                            </div>
                                        )}
                                        {quoteData.automatic_discount_percent >
                                            0 && (
                                            <div className="place-checkout-price-row">
                                                <span>
                                                    Avtomatik endirim (
                                                    {
                                                        quoteData.automatic_discount_percent
                                                    }
                                                    %)
                                                </span>
                                                <strong className="place-checkout-discount">
                                                    −
                                                    {Number(
                                                        (quoteData.subtotal_usd *
                                                            quoteData.automatic_discount_percent) /
                                                            100,
                                                    ).toFixed(2)}{" "}
                                                    USD
                                                </strong>
                                            </div>
                                        )}
                                        {quoteData.promo_discount_percent >
                                            0 && (
                                            <div className="place-checkout-price-row">
                                                <span>
                                                    Promokod endirimi (
                                                    {
                                                        quoteData.promo_discount_percent
                                                    }
                                                    %)
                                                </span>
                                                <strong className="place-checkout-discount">
                                                    −
                                                    {Number(
                                                        (quoteData.subtotal_usd *
                                                            (1 -
                                                                quoteData.automatic_discount_percent /
                                                                    100) *
                                                            quoteData.promo_discount_percent) /
                                                            100,
                                                    ).toFixed(2)}{" "}
                                                    USD
                                                </strong>
                                            </div>
                                        )}
                                        <div className="place-checkout-price-row place-checkout-total">
                                            <span>Ödəniləcək məbləğ / ay</span>
                                            <strong>
                                                {Number(
                                                    quoteData.total,
                                                ).toFixed(2)}{" "}
                                                USD
                                            </strong>
                                        </div>
                                    </section>
                                    <section
                                        className="my-loads-section place-checkout-promo"
                                        style={{
                                            display: "flex",
                                            flexDirection: "column",
                                            gap: "12px",
                                            border: "1px solid var(--brand-orange)",
                                        }}
                                    >
                                        <label className="data-field">
                                            <span>
                                                <Tag size={15} /> Promokod
                                                (yalnız ilk abunəlik ödənişində)
                                            </span>
                                            <input
                                                value={promoInput}
                                                maxLength={64}
                                                placeholder="Promokodu daxil edin"
                                                onChange={(e) =>
                                                    setPromoInput(
                                                        e.target.value,
                                                    )
                                                }
                                            />
                                        </label>
                                        {promoError && (
                                            <small className="field-error">
                                                {promoError}
                                            </small>
                                        )}
                                        <button
                                            type="button"
                                            className="outline-action"
                                            onClick={applyPromo}
                                            disabled={quote.isFetching}
                                        >
                                            Promokodu tətbiq et
                                        </button>
                                        {appliedPromo && !promoError && (
                                            <small className="place-promo-applied">
                                                Promokod qiymət hesablamasına
                                                tətbiq edildi.
                                            </small>
                                        )}
                                    </section>
                                    <div className="place-checkout-confirm">
                                    
                                        <p>
                                            <small>
                                                <strong>Qeyd:</strong> Kart məlumatları serverimizdə saxlanılmır. Ödəniş prosesi <strong>Birbank</strong> tərəfindən həyata keçirilir.
                                            </small>
                                        </p>
                                        <button
                                            type="button"
                                            className="primary-button"
                                            onClick={() => checkout.mutate()}
                                            disabled={
                                                checkout.isPending ||
                                                quote.isFetching ||
                                                !!promoError
                                            }
                                        >
                                            <CreditCard size={17} />
                                            {checkout.isPending
                                                ? "Ödəniş sorğusu hazırlanır…"
                                                : "Bank ödənişinə keç"}
                                        </button>
                                        {checkout.isError && (
                                            <small className="field-error">
                                                {(checkout.error as any)
                                                    ?.response?.data?.error
                                                    ?.message ??
                                                    "Bank ödənişini başlatmaq mümkün olmadı. Əvvəlki ödəniş sorğusunun statusunu yoxlayın."}
                                            </small>
                                        )}
                                    </div>
                                </>
                            )
                        )}
                    </section>
                </main>
            </div>
        </div>
    );
}
