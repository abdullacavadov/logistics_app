import { useCallback, useEffect, useState } from "react";
import { useSearchParams } from "react-router-dom";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { MyWorkspaceSidebar } from "../marketplace/components/MyWorkspaceSidebar";
import { UnifiedTopbar } from "../marketplace/components/UnifiedTopbar";
import { api } from "../../lib/api";
import { formatUsdPrice } from "../../lib/money";
import { Eye, EyeOff, MapPin } from "lucide-react"

type Assignment = {
    id: number;
    load_id: number;
    driver_user_id: number;
    status: string;
    initiated_by: string;
    load_title: string;
    driver_name: string;
    shipper_name: string;
    vehicle_name: string | null;
    from_name: string | null;
    to_name: string | null;
    from_address: string | null;
    to_address: string | null;
    from_lat: number | string | null;
    from_lng: number | string | null;
    to_lat: number | string | null;
    to_lng: number | string | null;
    viewer_role: "driver" | "shipper";
};
type Application = {
    id: number;
    load_id: number;
    carrier_id: number;
    status: string;
    price: number | null;
    currency: string | null;
    message: string | null;
    load_title: string;
    carrier_name: string;
    carrier_phone: string | null;
    load_vehicle_type_name: string | null;
    weight_kg: number | string;
    from_name: string | null;
    to_name: string | null;
    from_customs_location: string | null;
    to_customs_location: string | null;
    pickup_from: string;
    load_price: number | null;
    price_negotiable: boolean;
    quantity: number | null;
    viewer_role: "driver" | "shipper";
};
type Location = {
    latitude: string;
    longitude: string;
    accuracy_m: string | null;
    recorded_at: string;
};

const statusLabels: Record<string, string> = {
    pending: "Gözləyir",
    accepted: "Sürücüyə verilib",
    assigned: "Sürücü təyin edilib",
    loading: "Yüklənir",
    in_transit: "Yoldadır",
    delivered: "Çatdırılıb",
    completed: "Tamamlanıb",
    rejected: "Rədd edilib",
    cancelled: "Ləğv edilib",
};

export default function AssignmentsPage() {
    const client = useQueryClient();
    const [expandedApplication, setExpandedApplication] = useState<
        number | null
    >(null);
    const [searchParams] = useSearchParams();
    const assignments = useQuery({
        queryKey: ["my-assignments"],
        queryFn: async () =>
            (await api.get<{ data: Assignment[] }>("/my/assignments")).data
                .data,
        refetchInterval: 15000,
    });
    const applications = useQuery({
        queryKey: ["my-applications"],
        queryFn: async () =>
            (await api.get<{ data: Application[] }>("/my/applications")).data
                .data,
        refetchInterval: 15000,
    });
    const refresh = async () => {
        await client.invalidateQueries({ queryKey: ["my-assignments"] });
        await client.invalidateQueries({ queryKey: ["my-applications"] });
        await client.invalidateQueries({ queryKey: ["notifications"] });
    };
    useEffect(() => {
        const applicationId = Number(searchParams.get("applicationId"));
        if (applicationId > 0) {
            setExpandedApplication(applicationId);
            void api
                .post(`/applications/${applicationId}/viewed`, {})
                .then(() =>
                    client.invalidateQueries({ queryKey: ["notifications"] }),
                )
                .catch(() => undefined);
        }
    }, [searchParams, client]);
    const markApplicationViewed = async (id: number) => {
        setExpandedApplication((current) => (current === id ? null : id));
        try {
            await api.post(`/applications/${id}/viewed`, {});
            await client.invalidateQueries({ queryKey: ["notifications"] });
        } catch {
            // Keep the driver details visible even if marking the notification read fails.
        }
    };
    const applicationStatusClass = (status: string) =>
        status === "pending"
            ? "status-pending"
            : ["rejected", "cancelled"].includes(status)
              ? "status-cancelled"
              : "status-published";
    const respond = useMutation({
        mutationFn: async ({
            id,
            decision,
        }: {
            id: number;
            decision: "accept" | "reject";
        }) => api.post(`/assignments/${id}/respond`, { decision }),
        onSuccess: refresh,
    });
    const decide = useMutation({
        mutationFn: async ({
            id,
            decision,
        }: {
            id: number;
            decision: "accept" | "reject";
        }) => api.post(`/applications/${id}/decision`, { decision }),
        onSuccess: refresh,
    });
    const changeStatus = useMutation({
        mutationFn: async ({ id, status }: { id: number; status: string }) =>
            api.post(`/assignments/${id}/status`, { status }),
        onSuccess: refresh,
    });
    const [locations, setLocations] = useState<Record<number, Location | null>>(
        {},
    );

const loadLocation = useCallback(async (id: number) => {
        try {
            const response = await api.get<{ data: Location }>(
                `/assignments/${id}/location`,
            );
            setLocations((current) => ({
                ...current,
                [id]: response.data.data,
            }));
        } catch {
            setLocations((current) => ({ ...current, [id]: null }));
        }
    }, []);

    useEffect(() => {
        const trackable = assignments.data?.filter(
            (item) =>
                item.viewer_role === "shipper" &&
                ["accepted", "assigned", "loading", "in_transit", "delivered"].includes(item.status),
        ) ?? [];
        if (!trackable.length) return;

        // Poll the driver's latest coordinates while the shipper is viewing assignments.
        trackable.forEach((item) => void loadLocation(item.id));
        const interval = window.setInterval(() => {
            trackable.forEach((item) => void loadLocation(item.id));
        }, 10000);
        return () => window.clearInterval(interval);
    }, [assignments.data, loadLocation]);

    return (
        <div className="app-shell" data-theme="light">
            <MyWorkspaceSidebar />
            <div className="workspace">
                <UnifiedTopbar page="Sifarişlər və müraciətlər" />
                <main className="content-area">
                    <section className="form-page">
                        <div className="form-page-heading">
                            <div>
                                <span className="overline">
                                    DRIVER & SHIPPER WORKSPACE
                                </span>
                                <h2>Sifarişlərim</h2>
                                <p>
                                    Sürücü sifarişləri, yük müraciətləri və avtomatik GPS izləmə.
                                </p>
                            </div>
                        </div>
                        {assignments.isLoading ? (
                            <div className="my-loads-state">
                                Sifarişlər yüklənir…
                            </div>
                        ) : assignments.isError ? (
                            <div className="my-loads-state">
                                Sifarişləri əldə etmək mümkün olmadı.
                            </div>
                        ) : !assignments.data?.length ? (
                            <div className="my-loads-state">
                                Təsdiqlənmiş sifariş yoxdur.
                            </div>
                        ) : (
                            <div className="my-loads-list">
                                {assignments.data.map((item) => (
                                    <article
                                        className="my-load-card"
                                        key={item.id}
                                    >
                                        <div className="my-load-card-main">
                                            <div className="my-load-card-top">
                                                <span className="my-load-id">
                                                    ORD-{item.id}
                                                </span>
                                                <span className="my-load-status status-published">
                                                    {statusLabels[
                                                        item.status
                                                    ] ?? item.status}
                                                </span>
                                            </div>
                                            <h4>{item.load_title}</h4>
                                            <div className="my-load-meta">
                                                <span>
                                                    {item.viewer_role ===
                                                    "driver"
                                                        ? "Yük sahibi: " +
                                                          item.shipper_name
                                                        : "Sürücü: " +
                                                          item.driver_name}
                                                </span>
                                                <span>
                                                    {item.vehicle_name ??
                                                        "Nəqliyyat vasitəsi"}
                                                </span>
                                                <span>
                                                    {item.initiated_by ===
                                                    "shipper"
                                                        ? "Yük sahibinin sifarişi"
                                                        : "Sürücü müraciəti"}
                                                </span>
                                            </div>
                                            {item.viewer_role === "shipper" &&
                                                [
                                                    "accepted",
                                                    "assigned",
                                                    "loading",
                                                    "in_transit",
                                                    "delivered",
                                                ].includes(item.status) && (
                                                    <div className="assignment-gps-tracking">
                                                        <div className="assignment-gps-heading">
                                                            <strong><MapPin size={16} /> Sürücünün canlı GPS mövqeyi</strong>
                                                            <button className="outline-action" onClick={() => loadLocation(item.id)}>
                                                                Yenilə
                                                            </button>
                                                        </div>
                                                        {locations[item.id] ? (
                                                            <>
                                                                <p className="assignment-gps-coordinates">
                                                                    {Number(locations[item.id]?.latitude).toFixed(5)}, {Number(locations[item.id]?.longitude).toFixed(5)}
                                                                    <span>Son yenilənmə: {new Date(locations[item.id]!.recorded_at).toLocaleString()}</span>
                                                                </p>
                                                                <iframe
                                                                    className="assignment-gps-map"
                                                                    title={`ORD-${item.id} sürücünün GPS mövqeyi`}
                                                                    loading="lazy"
                                                                    referrerPolicy="no-referrer-when-downgrade"
                                                                    src={(() => {
                                                                        const lat = Number(locations[item.id]!.latitude);
                                                                        const lng = Number(locations[item.id]!.longitude);
                                                                        const pad = 0.012;
                                                                        return `https://www.openstreetmap.org/export/embed.html?bbox=${lng - pad}%2C${lat - pad}%2C${lng + pad}%2C${lat + pad}&layer=mapnik&marker=${lat}%2C${lng}`;
                                                                    })()}
                                                                />
                                                                <a className="outline-action" href={`https://www.openstreetmap.org/?mlat=${locations[item.id]?.latitude}&mlon=${locations[item.id]?.longitude}#map=15/${locations[item.id]?.latitude}/${locations[item.id]?.longitude}`} target="_blank" rel="noreferrer">
                                                                    Xəritəni böyük aç
                                                                </a>
                                                            </>
                                                        ) : (
                                                            <p className="assignment-gps-empty">
                                                                Sürücüdən GPS məlumatı hələ alınmayıb. Məkan icazəsi və internet bağlantısını yoxlayın.
                                                            </p>
                                                        )}
                                                    </div>
                                                )}
                                        </div>
                                        <div className="my-load-actions">
                                            {item.viewer_role === "driver" &&
                                                ["accepted", "assigned", "loading", "in_transit", "delivered"].includes(item.status) && (
                                                    <div className="assignment-navigation-actions">
                                                        {(item.from_lat != null && item.from_lng != null || item.from_address || item.from_name) && (
                                                            <a className="primary-button" href={`https://www.google.com/maps/dir/?api=1&destination=${encodeURIComponent(item.from_lat != null && item.from_lng != null ? `${item.from_lat},${item.from_lng}` : [item.from_address, item.from_name].filter(Boolean).join(", "))}&travelmode=driving`} target="_blank" rel="noreferrer">
                                                                Yük ünvanına get
                                                            </a>
                                                        )}
                                                        {(item.to_lat != null && item.to_lng != null || item.to_address || item.to_name) && (
                                                            <a className="outline-action" href={`https://www.google.com/maps/dir/?api=1&destination=${encodeURIComponent(item.to_lat != null && item.to_lng != null ? `${item.to_lat},${item.to_lng}` : [item.to_address, item.to_name].filter(Boolean).join(", "))}&travelmode=driving`} target="_blank" rel="noreferrer">
                                                                Çatdırılma ünvanına get
                                                            </a>
                                                        )}
                                                    </div>
                                                )}

                                            {item.viewer_role === "driver" &&
                                                item.initiated_by ===
                                                    "shipper" &&
                                                item.status === "pending" && (
                                                    <>
                                                        <button
                                                            className="primary-button"
                                                            onClick={() =>
                                                                respond.mutate({
                                                                    id: item.id,
                                                                    decision:
                                                                        "accept",
                                                                })
                                                            }
                                                        >
                                                            Qəbul et
                                                        </button>
                                                        <button
                                                            className="outline-action is-danger"
                                                            onClick={() =>
                                                                respond.mutate({
                                                                    id: item.id,
                                                                    decision:
                                                                        "reject",
                                                                })
                                                            }
                                                        >
                                                            Rədd et
                                                        </button>
                                                    </>
                                                )}
                                            {item.viewer_role === "shipper" &&
                                                item.initiated_by ===
                                                    "shipper" &&
                                                item.status === "pending" && (
                                                    <button
                                                        className="outline-action is-danger"
                                                        onClick={() =>
                                                            changeStatus.mutate(
                                                                {
                                                                    id: item.id,
                                                                    status: "cancelled",
                                                                },
                                                            )
                                                        }
                                                    >
                                                        Sifarişi geri götür
                                                    </button>
                                                )}
                                            {item.viewer_role === "shipper" &&
                                                item.status === "delivered" && (
                                                    <button
                                                        className="primary-button"
                                                        onClick={() =>
                                                            changeStatus.mutate(
                                                                {
                                                                    id: item.id,
                                                                    status: "completed",
                                                                },
                                                            )
                                                        }
                                                    >
                                                        Tamamlanmanı təsdiqlə
                                                    </button>
                                                )}
                                        </div>
                                    </article>
                                ))}
                            </div>
                        )}
                        <section className="my-loads-section">
                            <div className="my-loads-section-heading">
                                <div>
                                    <h3>Yük müraciətləri</h3>
                                    <p>
                                        Sürücünün göndərdiyi müraciətlər və sizə
                                        gələn müraciətlər
                                    </p>
                                </div>
                                <button
                                    className="my-loads-refresh"
                                    onClick={() => applications.refetch()}
                                    disabled={applications.isFetching}
                                >
                                    Yenilə
                                </button>
                            </div>
                            {applications.isLoading ? (
                                <div className="my-loads-state">
                                    Müraciətlər yüklənir…
                                </div>
                            ) : applications.isError ? (
                                <div className="my-loads-state">
                                    Müraciətləri əldə etmək mümkün olmadı.
                                </div>
                            ) : !applications.data?.length ? (
                                <div className="my-loads-state">
                                    Müraciət yoxdur.
                                </div>
                            ) : (
                                <div className="my-loads-list">
                                    {applications.data.map((app) => (
                                        <article
                                            className="my-load-card"
                                            key={app.id}
                                        >
                                            <div className="my-load-card-main">
                                                <div className="my-load-card-top">
                                                    <span className="my-load-id">
                                                        APP-{app.id}
                                                    </span>
                                                    <span
                                                        className={`my-load-status ${applicationStatusClass(app.status)}`}
                                                    >
                                                        {statusLabels[
                                                            app.status
                                                        ] ?? app.status}
                                                    </span>
                                                </div>
                                                <h4>{app.load_title}</h4>
                                                <div className="application-load-details">
                                                    <div><span>Maşın</span><strong>{app.load_vehicle_type_name || "Göstərilməyib"}</strong></div>
                                                    <div><span>Çəki</span><strong>{(Number(app.weight_kg)/1000).toLocaleString("ru-ru")} ton</strong></div>
                                                    <div><span>Rota</span><strong>{app.from_name || "—"}{app.from_customs_location ? " (" + app.from_customs_location + ")" : ""} → {app.to_name || "—"}{app.to_customs_location ? " (" + app.to_customs_location + ")" : ""}</strong></div>
                                                    <div><span>Yükləmə tarixi</span><strong>{app.pickup_from ? new Date(app.pickup_from + "T00:00:00").toLocaleDateString("ru-ru") : "—"}</strong></div>
                                                    <div><span>Elan qiyməti</span><strong>{app.load_price == null ? (app.price_negotiable ? "Razılaşma ilə" : "Göstərilməyib") : formatUsdPrice(app.load_price, "USD")}</strong></div>
                                                    <div><span>Yük sayı</span><strong>{app.quantity ?? 1}</strong></div>
                                                </div>
                                                <div className="my-load-meta">
                                                    <span>
                                                        {app.viewer_role ===
                                                        "shipper"
                                                            ? "Sürücü: " +
                                                              app.carrier_name
                                                            : "Müraciətiniz"}
                                                    </span>
                                                    
                                                </div>
                                                {app.message && (
                                                    <p>{app.message}</p>
                                                )}
                                                {app.viewer_role ===
                                                    "shipper" && (
                                                    <button
                                                        className="outline-action"
                                                        style={{ marginTop: "8px" }}
                                                        onClick={() =>
                                                            void markApplicationViewed(
                                                                app.id,
                                                            )
                                                        }
                                                    >
                                                        {expandedApplication ===
                                                        app.id
                                                            ? <><EyeOff size={16} /> Sürücü kontaktını gizlət</>
                                                            : <><Eye size={16} /> Sürücü kontaktına bax</>}
                                                    </button>
                                                )}
                                                {expandedApplication ===
                                                    app.id &&
                                                    app.viewer_role ===
                                                        "shipper" && (
                                                        <div className="application-driver-details">
                                                            <strong>
                                                                {
                                                                    app.carrier_name
                                                                }
                                                            </strong>
                                                            {app.carrier_phone && (
                                                                <a
                                                                    href={`tel:${app.carrier_phone}`}
                                                                >
                                                                    {
                                                                        app.carrier_phone
                                                                    }
                                                                </a>
                                                            )}
                                                            
                                                        </div>
                                                    )}
                                            </div>
                                            {app.viewer_role === "shipper" &&
                                                app.status === "pending" && (
                                                    <div className="my-load-actions">
                                                        <button
                                                            className="primary-button"
                                                            onClick={() =>
                                                                decide.mutate({
                                                                    id: app.id,
                                                                    decision:
                                                                        "accept",
                                                                })
                                                            }
                                                        >
                                                            Təsdiqlə
                                                        </button>
                                                        <button
                                                            className="outline-action is-danger"
                                                            onClick={() =>
                                                                decide.mutate({
                                                                    id: app.id,
                                                                    decision:
                                                                        "reject",
                                                                })
                                                            }
                                                        >
                                                            Rədd et
                                                        </button>
                                                    </div>
                                                )}
                                        </article>
                                    ))}
                                </div>
                            )}
                        </section>
                        {(respond.isError ||
                            decide.isError ||
                            changeStatus.isError) && (
                            <p className="auth-error" role="alert">
                                {(decide.error as any)?.response?.data?.error
                                    ?.message ||
                                    (respond.error as any)?.response?.data
                                        ?.error?.message ||
                                    (changeStatus.error as any)?.response?.data
                                        ?.error?.message ||
                                    "Əməliyyat tamamlanmadı. Sifariş statusunu və icazələri yoxlayın."}
                            </p>
                        )}
                        <small className="form-hint">
                            Sürücü təsdiqlənmiş sifarişdə olarkən GPS brauzer icazəsi ilə avtomatik paylaşılır. İzləmə brauzer və cihazın aktivlik qaydalarından asılıdır.
                        </small>
                    </section>
                </main>
            </div>
        </div>
    );
}
