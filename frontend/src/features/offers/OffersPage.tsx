import { useNavigate } from "react-router-dom";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { Plus, Route, XCircle, RefreshCw, Copy } from "lucide-react";
import carrierIcon from '../../assets/img/icons/carrier.svg'
import { useAuth } from "../auth/hooks/useAuth";
import { formatUsdPrice } from "../../lib/money";
import { MyWorkspaceSidebar } from "../marketplace/components/MyWorkspaceSidebar";
import { UnifiedTopbar } from "../marketplace/components/UnifiedTopbar";
import { routesApi, type CarrierRoute } from "./routesApi";
import { subscriptionsApi } from "../subscriptions/subscriptionsApi";

const statusLabel: Record<CarrierRoute["status"], string> = {
    pending_moderation: "Moderasiya gözləyir",
    active: "Aktiv",
    rejected: "Rədd edilib",
    cancelled: "Ləğv edilib",
};

export default function OffersPage() {
    const navigate = useNavigate();
    const auth = useAuth();
    const roles = auth.data?.data.roles ?? [];
    const isCarrier = roles.includes("carrier") || roles.includes("forwarder");
    const isForwarder = roles.includes("forwarder");
    const client = useQueryClient();
    const routes = useQuery({
        queryKey: ["my-routes"],
        queryFn: routesApi.mine,
        enabled: isCarrier,
    });
    const subscription = useQuery({
        queryKey: ["my-subscription"],
        queryFn: subscriptionsApi.mine,
        enabled: isCarrier,
    });
    const cancel = useMutation({
        mutationFn: routesApi.cancel,
        onSuccess: () => client.invalidateQueries({ queryKey: ["my-routes"] }),
    });
    const routeError = routes.error as {
        response?: {
            data?: { message?: string; error?: { message?: string } };
        };
        message?: string;
    } | null;
    const routeErrorText =
        routeError?.response?.data?.error?.message ??
        routeError?.response?.data?.message ??
        routeError?.message ??
        "Marşrutları əldə etmək mümkün olmadı.";
    const hasActiveSubscription = subscription.data?.is_active ?? false;
    const activeOrPendingRoutes = (routes.data ?? []).filter((route) =>
        ["active", "pending_moderation"].includes(route.status),
    ).length;
    const canCreateRoute = isForwarder || activeOrPendingRoutes < 1;

    function showToast(arg0: string) {
        const toast = document.createElement("div");
        toast.textContent = arg0;
        toast.setAttribute("role", "status");
        toast.setAttribute("aria-live", "polite");
        Object.assign(toast.style, {
            position: "fixed",
            right: "50%",
            bottom: "50%",
            transform: "translate(50%, 50%)",
            zIndex: "10000",
            padding: "12px 16px",
            borderRadius: "8px",
            background: "#1f2937",
            color: "#fff",
            boxShadow: "0 4px 12px rgba(0, 0, 0, 0.2)",
        });
        document.body.appendChild(toast);
        window.setTimeout(() => toast.remove(), 2000);
    }

    return (
        <div className="app-shell" data-theme="light">
            <MyWorkspaceSidebar />
            <div className="workspace">
                <UnifiedTopbar page="Marşrutlarım" />
                <main className="content-area">
                    <section className="form-page">
                        <div className="form-page-heading">
                            <div>
                                <span className="overline">
                                    CARRIER WORKSPACE
                                </span>
                                <h2>Marşrutlarım</h2>
                                <p>Daşıma marşrutlarınızı idarə edin.</p>
                            </div>
                            {isCarrier &&
                                hasActiveSubscription &&
                                canCreateRoute && (
                                    <button
                                        className="primary-button"
                                        onClick={() =>
                                            navigate("/my/routes/new")
                                        }
                                    >
                                        <Plus size={16} /> Marşrut əlavə et
                                    </button>
                                )}
                        </div>

                        {isCarrier &&
                            hasActiveSubscription &&
                            !canCreateRoute && (
                                <p className="my-loads-state">
                                    Daşıyıcı hesabı yalnız 1 aktiv marşrut
                                    yarada bilər. Mövcud marşrutu ləğv etdikdən
                                    sonra yenisini yarada bilərsiniz.
                                </p>
                            )}

                        {!auth.isLoading && !isCarrier && (
                            <section className="my-loads-section">
                                <div className="my-loads-state">
                                    <img src={carrierIcon} alt="Daşıyıcı" width={120} height={120} style={{ filter: "invert(0.5)" }} />
                                    <strong style={{ display: "flex", alignItems: "center", gap: 5, color: "#e74c3c" }}>
                                            <XCircle size={20} /> Daşıyıcı
                                            hesabı tələb olunur
                                    </strong>
                                    <p>
                                        Marşrut yaratmaq və idarə etmək yalnız
                                        daşıyıcı hesabları üçün mümkündür.
                                    </p>
                                </div>
                            </section>
                        )}

                        {isCarrier &&
                            !subscription.isLoading &&
                            !hasActiveSubscription && (
                                <section className="my-loads-section">
                                    <div className="my-loads-state">
                                        <strong>
                                            Aktiv abunəlik tələb olunur
                                        </strong>
                                        <p>
                                            Marşrut yaratmaq üçün əvvəlcə aylıq
                                            daşıyıcı abunəliyini aktivləşdirin.
                                        </p>
                                        <button
                                            className="primary-button"
                                            onClick={() =>
                                                navigate("/pricing-analytics")
                                            }
                                        >
                                            Abunəliyə keç
                                        </button>
                                    </div>
                                </section>
                            )}

                        {isCarrier && hasActiveSubscription && (
                            <section className="my-loads-section">
                                <div className="my-loads-section-heading">
                                    <div>
                                        <h3>Marşrut siyahısı</h3>
                                        <p>
                                            {routes.data?.length ?? 0} marşrut
                                        </p>
                                    </div>
                                    <button
                                        className="my-loads-refresh"
                                        onClick={() => routes.refetch()}
                                        disabled={routes.isFetching}
                                    >
                                        <RefreshCw size={16} /> Yenilə
                                    </button>
                                </div>
                                {routes.isLoading ? (
                                    <div className="my-loads-state">
                                        Marşrutlar yüklənir…
                                    </div>
                                ) : routes.isError ? (
                                    <div className="my-loads-state">
                                        <strong>
                                            Marşrutları əldə etmək mümkün olmadı
                                        </strong>
                                        <p>{routeErrorText}</p>
                                        <button
                                            className="my-loads-refresh"
                                            onClick={() => routes.refetch()}
                                        >
                                            Yenidən yoxla
                                        </button>
                                    </div>
                                ) : !routes.data?.length ? (
                                    <div className="my-loads-state">
                                        <Route size={30} />
                                        <strong>
                                            Hələ marşrut əlavə etməmisiniz
                                        </strong>
                                        <p>İlk marşrutunuzu yaradın.</p>
                                        <button
                                            className="primary-button"
                                            onClick={() =>
                                                navigate("/my/routes/new")
                                            }
                                        >
                                            <Plus size={16} /> Marşrut əlavə et
                                        </button>
                                    </div>
                                ) : (
                                    <div className="my-loads-list">
                                        {routes.data.map((route) => (
                                            <article
                                                className="my-load-card"
                                                key={route.id}
                                            >
                                                <div className="my-load-card-main">
                                                    <div className="my-load-card-top">
                                                        <span className="my-load-id">
                                                            ID: RTE-{route.id}
                                                        </span>
                                                        <button className="route-code-copy" type="button" onClick={() => {
                                                            navigator.clipboard.writeText(`RTE-${route.id}`);
                                                            showToast("Marşrut identifikasiyası kopyalandı");
                                                        }}>
                                                            <Copy size={16} />
                                                        </button>
                                                        <span
                                                            className={`my-load-status status-${
                                                                route.status ===
                                                                "active"
                                                                    ? "published"
                                                                    : route.status ===
                                                                        "pending_moderation"
                                                                      ? "pending"
                                                                      : "cancelled"
                                                            }`}
                                                        >
                                                            {
                                                                statusLabel[
                                                                    route.status
                                                                ]
                                                            }
                                                        </span>
                                                    </div>
                                                    <h4>
                                                        {route.from_country_name ??
                                                            "—"}
                                                        {route.from_location_name
                                                            ? `, ${route.from_location_name}`
                                                            : ""}{" "}
                                                        →{" "}
                                                        {route.to_country_id ===
                                                        null
                                                            ? "İstənilən istiqamət"
                                                            : (route.to_country_name ??
                                                              "—")}
                                                        {route.to_location_name
                                                            ? `, ${route.to_location_name}`
                                                            : ""}
                                                    </h4>
                                                    <div className="my-load-meta">
                                                        <span>
                                                            {route.is_ready_for_loading
                                                                ? "Yüklənməyə hazırdır"
                                                                : route.loading_date
                                                                  ? new Date(
                                                                        route.loading_date,
                                                                    ).toLocaleDateString(
                                                                        "az-AZ",
                                                                    )
                                                                  : "Tarix göstərilməyib"}
                                                        </span>
                                                        <span>
                                                            {Number(
                                                                route.weight_tons,
                                                            ).toLocaleString(
                                                                "az-AZ",
                                                            )}{" "}
                                                            ton ·{" "}
                                                            {route.quantity}{" "}
                                                            maşın ·{" "}
                                                            {route.load_vehicle_type_name ??
                                                                "Yük yeri növü"}
                                                            <br />
                                                            {route.price_negotiable ||
                                                            route.price === null
                                                                ? "Qiymət razılaşma ilə"
                                                                : formatUsdPrice(
                                                                      route.price,
                                                                      route.currency,
                                                                  )}
                                                            {route.additional_info ? (
                                                                <>
                                                                    <br />
                                                                    {
                                                                        route.additional_info
                                                                    }
                                                                </>
                                                            ) : null}
                                                        </span>
                                                    </div>
                                                </div>
                                                <div className="my-load-actions">
                                                    {route.status ===
                                                        "active" && (
                                                        <button
                                                            className="outline-action is-danger"
                                                            disabled={
                                                                cancel.isPending
                                                            }
                                                            onClick={() =>
                                                                cancel.mutate(
                                                                    route.id,
                                                                )
                                                            }
                                                        >
                                                            <XCircle
                                                                size={14}
                                                            />{" "}
                                                            Ləğv et
                                                        </button>
                                                    )}
                                                </div>
                                            </article>
                                        ))}
                                    </div>
                                )}
                            </section>
                        )}
                    </section>
                </main>
            </div>
        </div>
    );
}
