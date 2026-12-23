import { useEffect, useMemo, useRef, useState, type FormEvent } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import {
    Plus,
    Trash2,
    CreditCard,
    MapPin,
    Search,
    X,
    ChevronDown,
} from "lucide-react";
import { FontAwesomeIcon } from "@fortawesome/react-fontawesome";
import {
    faInstagram,
    faFacebook,
    faLinkedin,
    faYoutube,
    faTiktok,
    faXTwitter,
    faTelegram,
    faWhatsapp,
} from "@fortawesome/free-brands-svg-icons";
import { Link, useSearchParams } from "react-router-dom";
import { catalogApi, type Country, type Location } from "../catalog/catalogApi";
import "../loads/load-body-picker.css";
import "./business-places.css";
import { useAuth } from "../auth/hooks/useAuth";
import { MyWorkspaceSidebar } from "../marketplace/components/MyWorkspaceSidebar";
import { UnifiedTopbar } from "../marketplace/components/UnifiedTopbar";
import {
    businessPlacesApi,
    type PlaceSocial,
    type PlacePayload,
} from "./businessPlacesApi";

type SocialPlatform = {
    value: string;
    label: string;
    icon: typeof faInstagram;
};
const SOCIAL_PLATFORMS: SocialPlatform[] = [
    { value: "instagram", label: "Instagram", icon: faInstagram },
    { value: "facebook", label: "Facebook", icon: faFacebook },
    { value: "linkedin", label: "LinkedIn", icon: faLinkedin },
    { value: "youtube", label: "YouTube", icon: faYoutube },
    { value: "tiktok", label: "TikTok", icon: faTiktok },
    { value: "twitter", label: "X", icon: faXTwitter },
    { value: "telegram", label: "Telegram", icon: faTelegram },
    { value: "whatsapp", label: "WhatsApp", icon: faWhatsapp },
];
type LeafletMarker = {
    setLatLng: (p: [number, number]) => LeafletMarker;
    remove: () => void;
    on: (
        event: string,
        callback: (e: {
            target: { getLatLng: () => { lat: number; lng: number } };
        }) => void,
    ) => LeafletMarker;
};
type LeafletMap = {
    setView: (p: [number, number], z: number) => LeafletMap;
    on: (
        e: string,
        cb: (event: { latlng: { lat: number; lng: number } }) => void,
    ) => LeafletMap;
    remove: () => void;
};
type Leaflet = {
    map: (el: HTMLElement, opts?: Record<string, unknown>) => LeafletMap;
    tileLayer: (
        url: string,
        opts: Record<string, unknown>,
    ) => { addTo: (m: LeafletMap) => void };
    marker: (
        p: [number, number],
        opts?: Record<string, unknown>,
    ) => LeafletMarker & { addTo: (m: LeafletMap) => LeafletMarker };
};
function getLeaflet(): Promise<Leaflet> {
    const w = window as unknown as { L?: Leaflet };
    if (w.L) return Promise.resolve(w.L);
    return new Promise((resolve, reject) => {
        let s = document.getElementById(
            "place-map-script",
        ) as HTMLScriptElement | null;
        if (!s) {
            s = document.createElement("script");
            s.id = "place-map-script";
            s.src = "https://unpkg.com/leaflet@1.9.4/dist/leaflet.js";
            document.body.appendChild(s);
        }
        s.addEventListener("load", () => (w.L ? resolve(w.L) : reject()), {
            once: true,
        });
        s.addEventListener("error", reject, { once: true });
        if (!document.getElementById("place-map-css")) {
            const l = document.createElement("link");
            l.id = "place-map-css";
            l.rel = "stylesheet";
            l.href = "https://unpkg.com/leaflet@1.9.4/dist/leaflet.css";
            document.head.appendChild(l);
        }
    });
}

export default function BusinessPlacesPage() {
    const auth = useAuth();
    const client = useQueryClient();
    const [searchParams] = useSearchParams();
    const paymentResult = searchParams.get("payment");
    const owner = auth.data?.data.roles.includes("business_owner") ?? false;
    const places = useQuery({
        queryKey: ["business-places"],
        queryFn: businessPlacesApi.mine,
        enabled: owner,
    });
    useEffect(() => {
        if (paymentResult)
            client.invalidateQueries({ queryKey: ["business-places"] });
    }, [paymentResult, client]);
    const categories = useQuery({
        queryKey: ["business-place-categories"],
        queryFn: businessPlacesApi.categories,
    });
    const countries = useQuery({
        queryKey: ["catalog", "countries"],
        queryFn: catalogApi.countries,
    });
    const [countryId, setCountryId] = useState("");
    const [cityId, setCityId] = useState("");
    const [placeModalStep, setPlaceModalStep] = useState<"country" | "city">(
        "country",
    );
    const [placeModalCountry, setPlaceModalCountry] = useState<Country | null>(
        null,
    );
    const [placeModalSearch, setPlaceModalSearch] = useState("");
    const [placeModalOpen, setPlaceModalOpen] = useState<
        "country" | "city" | null
    >(null);
    const [socialDropdownIndex, setSocialDropdownIndex] = useState<
        number | null
    >(null);
    const [name, setName] = useState("");
    const [categoryId, setCategoryId] = useState("");
    const [description, setDescription] = useState("");
    const [address, setAddress] = useState("");
    const [lat, setLat] = useState("40.4093");
    const [lng, setLng] = useState("49.8671");
    const [phone, setPhone] = useState("");
    const [email, setEmail] = useState("");
    const [website, setWebsite] = useState("");
    const [socials, setSocials] = useState<PlaceSocial[]>([]);
    const [editingId, setEditingId] = useState<number | null>(null);
    const [promo, setPromo] = useState("");
    const [mapError, setMapError] = useState("");
    const mapEl = useRef<HTMLDivElement>(null);
    const mapRef = useRef<LeafletMap | null>(null);
    const markerRef = useRef<LeafletMarker | null>(null);
    const selectedCityCatalog = useQuery({
        queryKey: ["catalog", "locations", countryId, "selected-city"],
        queryFn: () => catalogApi.locations(Number(countryId)),
        enabled: !!countryId && !!cityId,
    });
    const cities = useQuery({
        queryKey: [
            "catalog",
            "locations",
            placeModalCountry?.id,
            placeModalSearch,
        ],
        queryFn: () =>
            catalogApi.locations(placeModalCountry!.id, placeModalSearch),
        enabled: !!placeModalCountry && placeModalStep === "city",
    });
    const countriesFiltered = useMemo(
        () =>
            (countries.data ?? []).filter((x) =>
                x.name.toLowerCase().includes(placeModalSearch.toLowerCase()),
            ),
        [countries.data, placeModalSearch],
    );
    const citiesFiltered = useMemo(
        () =>
            (cities.data ?? []).filter((x) =>
                x.name.toLowerCase().includes(placeModalSearch.toLowerCase()),
            ),
        [cities.data, placeModalSearch],
    );
    const selectedCountryName =
        (countries.data ?? []).find((x) => String(x.id) === countryId)?.name ??
        "Ölkə seçin";
    const selectedCityName =
        (selectedCityCatalog.data ?? []).find((x) => String(x.id) === cityId)
            ?.name ?? "Şəhər seçin";
    const openPlacePicker = (step: "country" | "city") => {
        setPlaceModalStep(step);
        setPlaceModalCountry(
            step === "city"
                ? ((countries.data ?? []).find(
                      (x) => String(x.id) === countryId,
                  ) ?? null)
                : null,
        );
        setPlaceModalSearch("");
        setPlaceModalOpen(step);
    };
    const pickPlaceCountry = (country: Country) => {
        setPlaceModalCountry(country);
        setPlaceModalStep("city");
        setPlaceModalSearch("");
    };
    const pickPlaceCity = (city: Location | null) => {
        if (!placeModalCountry) return;
        setCountryId(String(placeModalCountry.id));
        setCityId(city ? String(city.id) : "");
        setPlaceModalOpen(null);
    };
    useEffect(() => {
        if (!mapEl.current || mapRef.current) return;
        let cancelled = false;
        getLeaflet()
            .then((L) => {
                if (cancelled || !mapEl.current) return;
                const map = L.map(mapEl.current!).setView(
                    [Number(lat) || 40.4093, Number(lng) || 49.8671],
                    6,
                );
                L.tileLayer(
                    "https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png",
                    { maxZoom: 18, attribution: "© OpenStreetMap" },
                ).addTo(map);
                mapRef.current = map;
                markerRef.current = L.marker(
                    [Number(lat) || 40.4093, Number(lng) || 49.8671],
                    { draggable: true },
                ).addTo(map);
                markerRef.current.on("dragend", (e) => {
                    const point = e.target.getLatLng();
                    setLat(point.lat.toFixed(7));
                    setLng(point.lng.toFixed(7));
                });
                map.on("click", (e) => {
                    setLat(e.latlng.lat.toFixed(7));
                    setLng(e.latlng.lng.toFixed(7));
                    markerRef.current?.setLatLng([e.latlng.lat, e.latlng.lng]);
                });
            })
            .catch(() =>
                setMapError(
                    "Xəritə yüklənmədi. Koordinatları əl ilə daxil edin.",
                ),
            );
        return () => {
            cancelled = true;
            mapRef.current?.remove();
            mapRef.current = null;
        };
    }, []);
    const resetForm = () => {
        setEditingId(null);
        setName("");
        setAddress("");
        setPhone("");
        setEmail("");
        setWebsite("");
        setDescription("");
        setSocials([]);
    };
    const create = useMutation({
        mutationFn: (p: PlacePayload) => businessPlacesApi.create(p),
        onSuccess: async () => {
            await client.invalidateQueries({ queryKey: ["business-places"] });
            resetForm();
        },
    });
    const update = useMutation({
        mutationFn: ({
            id,
            payload,
        }: {
            id: number;
            payload: Partial<PlacePayload>;
        }) => businessPlacesApi.update(id, payload),
        onSuccess: async () => {
            await client.invalidateQueries({ queryKey: ["business-places"] });
            resetForm();
        },
    });
    const deactivate = useMutation({
        mutationFn: businessPlacesApi.deactivate,
        onSuccess: () =>
            client.invalidateQueries({ queryKey: ["business-places"] }),
    });
    const checkout = useMutation({
        mutationFn: ({ id, promo }: { id: number; promo: string }) =>
            businessPlacesApi.checkout(id, promo || undefined),
        onSuccess: (r) => window.location.assign(r.checkout_url),
    });
    const submit = (e: FormEvent) => {
        e.preventDefault();
        const payload: PlacePayload = {
            category_id: Number(categoryId),
            name,
            description,
            country_id: Number(countryId),
            location_id: cityId ? Number(cityId) : null,
            address,
            lat: Number(lat),
            lng: Number(lng),
            phone,
            email: email || null,
            website: website || null,
            socials: socials.length ? socials : null,
        };
        if (editingId) update.mutate({ id: editingId, payload });
        else create.mutate(payload);
    };
    const startEdit = (p: any) => {
        setEditingId(p.id);
        setCategoryId(String(p.category_id));
        setName(p.name);
        setDescription(p.description ?? "");
        setCountryId(String(p.country_id));
        setCityId(p.location_id ? String(p.location_id) : "");
        setAddress(p.address);
        setLat(String(p.lat));
        setLng(String(p.lng));
        setPhone(p.phone);
        setEmail(p.email ?? "");
        setWebsite(p.website ?? "");
        setSocials(Array.isArray(p.socials) ? p.socials : []);
        window.scrollTo({ top: 0, behavior: "smooth" });
    };
    if (auth.isLoading)
        return (
            <div className="app-shell" data-theme="light">
                <MyWorkspaceSidebar />
                <div className="workspace">
                    <UnifiedTopbar page="Məkanlarım" />
                    <main className="content-area">Yüklənir…</main>
                </div>
            </div>
        );
    if (!owner)
        return (
            <div className="app-shell" data-theme="light">
                <MyWorkspaceSidebar />
                <div className="workspace">
                    <UnifiedTopbar page="Məkanlarım" />
                    <main className="content-area">
                        <section className="form-page">
                            <h2>Bu bölmə məkan sahibi hesabı üçündür</h2>
                            <p>
                                Qeydiyyatdan keçərkən hesab növü olaraq “Məkan
                                sahibi” seçin.
                            </p>
                            <Link to="/register" className="primary-button">
                                Məkan sahibi kimi qeydiyyat
                            </Link>
                        </section>
                    </main>
                </div>
            </div>
        );
    return (
        <div className="app-shell" data-theme="light">
            <MyWorkspaceSidebar />
            <div className="workspace">
                <UnifiedTopbar page="Məkanlarım" />
                <main className="content-area">
                    <section className="form-page">
                        <div className="form-page-heading">
                            <div>
                                <span className="overline">
                                    BUSINESS PLACES
                                </span>
                                <h2>Məkanlarım</h2>
                                <p>
                                    Limitsiz sayda obyekt əlavə edin. Hər obyekt
                                    üçün ayrıca aylıq USD abunəliyi tələb
                                    olunur.
                                </p>
                            </div>
                        </div>
                        {paymentResult && (
                            <div
                                className={
                                    paymentResult === "success"
                                        ? "my-loads-state-success"
                                        : "my-loads-state-danger"
                                }
                                role="status"
                            >
                                {paymentResult === "success"
                                    ? "Ödəniş təsdiqləndi. Məkan abunəliyi aktivləşdirildi."
                                    : paymentResult === "success_card_not_saved"
                                      ? "Ödəniş alındı, lakin avtomatik yenilənmə üçün kart tokeni saxlanmadı."
                                      : paymentResult === "verification_pending"
                                        ? "Bank statusu yoxlanılır. Təkrar ödəniş yaratmayın, bir qədər sonra yeniləyin."
                                        : paymentResult === "processing"
                                          ? "Bank ödənişi emal edir."
                                          : "Ödəniş tamamlanmadı. Yenidən cəhd edə bilərsiniz."}
                            </div>
                        )}

                        <section
                            className="my-loads-section"
                            style={{ padding: 18, marginTop: 18, marginBottom: 18 }}
                        >
                            <h3>Əlavə etdiyim məkanlar</h3>
                            {places.isLoading ? (
                                <p>Yüklənir…</p>
                            ) : places.isError ? (
                                <p>Məkanları yükləmək mümkün olmadı.</p>
                            ) : !(places.data ?? []).length ? (
                                <p>Hələ məkan əlavə etməmisiniz.</p>
                            ) : (
                                (places.data ?? []).map((p) => (
                                    <article
                                        className="my-load-card"
                                        key={p.id}
                                    >
                                        <div className="my-load-card-main">
                                            <div className="my-load-card-top">
                                                <span className="my-load-id">
                                                    #{p.id}
                                                </span>
                                                <span className="my-load-status">
                                                    {p.subscription?.status ===
                                                    "active"
                                                        ? "Abunəlik aktiv"
                                                        : p.status ===
                                                            "published"
                                                          ? "Dərc olunub"
                                                          : "Ödəniş gözləyir"}
                                                </span>
                                            </div>
                                            <h4>{p.name}</h4>
                                            <p>
                                                {p.category_name} ·{" "}
                                                {p.country_name} ·{" "}
                                                {p.city_name ?? p.address}
                                            </p>
                                            <small>
                                                {p.phone}{" "}
                                                {p.email ? " · " + p.email : ""}
                                            </small>
                                            <div className="my-load-meta">
                                                <span>
                                                    Aylıq qiymət:{" "}
                                                    {Number(
                                                        p.monthly_price_usd ??
                                                            0,
                                                    ).toFixed(2)}{" "}
                                                    USD
                                                </span>
                                                <span>
                                                    {p.subscription?.ends_at
                                                        ? new Date(
                                                              p.subscription
                                                                  .ends_at,
                                                          ).toLocaleDateString(
                                                              "az-AZ",
                                                          )
                                                        : ""}
                                                </span>
                                            </div>
                                        </div>
                                        <div className="my-load-card-aside">
                                            <button
                                                className="outline-action"
                                                type="button"
                                                onClick={() => startEdit(p)}
                                            >
                                                Redaktə et
                                            </button>
                                            <button
                                                className="primary-button"
                                                type="button"
                                                onClick={() =>
                                                    checkout.mutate({
                                                        id: p.id,
                                                        promo,
                                                    })
                                                }
                                                disabled={
                                                    checkout.isPending ||
                                                    p.subscription?.status ===
                                                        "active"
                                                }
                                            >
                                                <CreditCard size={16} />{" "}
                                                Abunəlik ödə / Yenilə
                                            </button>
                                            <button
                                                className="outline-action-danger"
                                                type="button"
                                                onClick={() =>
                                                    deactivate.mutate(p.id)
                                                }
                                                disabled={deactivate.isPending}
                                            >
                                                <Trash2 size={15} /> Deaktiv et
                                            </button>
                                        </div>
                                    </article>
                                ))
                            )}
                            <label className="data-field">
                                <span>Promokod (ilk ödənişdə)</span>
                                <input
                                    value={promo}
                                    onChange={(e) => setPromo(e.target.value)}
                                    maxLength={64}
                                />
                            </label>
                            {checkout.isError && (
                                <p className="auth-error">
                                    Ödəniş başlatmaq mümkün olmadı. Aktiv bank
                                    sifarişini yoxlayın.
                                </p>
                            )}
                        </section>

                        <form
                            className="data-form"
                            onSubmit={submit}
                            style={{ padding: 18 }}
                        >
                            <h3 style={{ marginBottom: 18 }}>
                                {editingId
                                    ? "Məkanı redaktə et"
                                    : "Yeni məkan əlavə et"}
                            </h3>
                            <div className="data-form-grid">
                                <label className="data-field">
                                    <span>Obyekt növü *</span>
                                    <select
                                        required
                                        value={categoryId}
                                        onChange={(e) =>
                                            setCategoryId(e.target.value)
                                        }
                                    >
                                        <option value="">Növ seçin</option>
                                        {(categories.data ?? []).map((x) => (
                                            <option key={x.id} value={x.id}>
                                                {x.name}
                                            </option>
                                        ))}
                                    </select>
                                </label>
                                <label className="data-field">
                                    <span>Məkan adı *</span>
                                    <input
                                        required
                                        maxLength={200}
                                        value={name}
                                        onChange={(e) =>
                                            setName(e.target.value)
                                        }
                                    />
                                </label>
                                <label className="data-field">
                                    <span>Ölkə *</span>
                                    <button
                                        type="button"
                                        className="load-place-trigger"
                                        onClick={() =>
                                            openPlacePicker("country")
                                        }
                                    >
                                        <MapPin size={17} />{" "}
                                        {selectedCountryName}{" "}
                                        <Search size={16} />
                                    </button>
                                </label>
                                <label className="data-field">
                                    <span>Şəhər</span>
                                    <button
                                        type="button"
                                        className="load-place-trigger"
                                        disabled={!countryId}
                                        onClick={() => openPlacePicker("city")}
                                    >
                                        <MapPin size={17} /> {selectedCityName}{" "}
                                        <Search size={16} />
                                    </button>
                                </label>
                                <label className="data-field">
                                    <span>Ünvan *</span>
                                    <input
                                        required
                                        maxLength={255}
                                        value={address}
                                        onChange={(e) =>
                                            setAddress(e.target.value)
                                        }
                                    />
                                </label>
                                <label className="data-field">
                                    <span>Telefon *</span>
                                    <input
                                        required
                                        type="tel"
                                        placeholder="+994501234567"
                                        value={phone}
                                        onChange={(e) =>
                                            setPhone(e.target.value)
                                        }
                                    />
                                </label>
                                <label className="data-field">
                                    <span>E-poçt</span>
                                    <input
                                        type="email"
                                        value={email}
                                        onChange={(e) =>
                                            setEmail(e.target.value)
                                        }
                                    />
                                </label>
                                <label className="data-field">
                                    <span>Sayt</span>
                                    <input
                                        type="url"
                                        placeholder="https://example.com"
                                        value={website}
                                        onChange={(e) =>
                                            setWebsite(e.target.value)
                                        }
                                    />
                                </label>
                            </div>
                            <label className="data-field">
                                <span>Təsvir</span>
                                <textarea
                                    value={description}
                                    onChange={(e) =>
                                        setDescription(e.target.value)
                                    }
                                />
                            </label>
                            <div
                                className="data-field"
                                style={{ marginTop: 18, marginBottom: 18 }}
                            >
                                <span>Sosial şəbəkələr</span>
                                {socials.map((s, i) => (
                                    <div className="data-form-flex" key={i}>
                                        <div className="social-platform-picker">
                                            <button
                                                type="button"
                                                className="social-platform-trigger"
                                                aria-label="Platforma seçin"
                                                onClick={() =>
                                                    setSocialDropdownIndex(
                                                        socialDropdownIndex ===
                                                            i
                                                            ? null
                                                            : i,
                                                    )
                                                }
                                            >
                                                <FontAwesomeIcon
                                                    icon={
                                                        SOCIAL_PLATFORMS.find(
                                                            (p) =>
                                                                p.value ===
                                                                s.platform,
                                                        )?.icon ?? faInstagram
                                                    }
                                                />
                                                {SOCIAL_PLATFORMS.find(
                                                    (p) =>
                                                        p.value === s.platform,
                                                )?.label ?? "Platform seçin"}
                                                <ChevronDown size={15} />
                                            </button>
                                            {socialDropdownIndex === i && (
                                                <div className="social-platform-menu">
                                                    {SOCIAL_PLATFORMS.map(
                                                        (platform) => (
                                                            <button
                                                                type="button"
                                                                key={
                                                                    platform.value
                                                                }
                                                                onClick={() => {
                                                                    setSocials(
                                                                        (v) =>
                                                                            v.map(
                                                                                (
                                                                                    x,
                                                                                    j,
                                                                                ) =>
                                                                                    j ===
                                                                                    i
                                                                                        ? {
                                                                                              ...x,
                                                                                              platform:
                                                                                                  platform.value,
                                                                                          }
                                                                                        : x,
                                                                            ),
                                                                    );
                                                                    setSocialDropdownIndex(
                                                                        null,
                                                                    );
                                                                }}
                                                            >
                                                                <FontAwesomeIcon
                                                                    icon={
                                                                        platform.icon
                                                                    }
                                                                />{" "}
                                                                {platform.label}
                                                            </button>
                                                        ),
                                                    )}
                                                </div>
                                            )}
                                        </div>
                                        <input
                                            aria-label="Sosial link"
                                            type="url"
                                            placeholder="https://…"
                                            value={s.url}
                                            onChange={(e) =>
                                                setSocials((v) =>
                                                    v.map((x, j) =>
                                                        j === i
                                                            ? {
                                                                  ...x,
                                                                  url: e.target
                                                                      .value,
                                                              }
                                                            : x,
                                                    ),
                                                )
                                            }
                                        />
                                        <button
                                            type="button"
                                            className="outline-action-danger"
                                            style={{ minHeight: 43 }}
                                            onClick={() =>
                                                setSocials((v) =>
                                                    v.filter((_, j) => j !== i),
                                                )
                                            }
                                        >
                                            <Trash2 size={15} /> Sil
                                        </button>
                                    </div>
                                ))}
                                <button
                                    type="button"
                                    className="outline-action"
                                    style={{ marginTop: 8 }}
                                    onClick={() =>
                                        setSocials((v) => [
                                            ...v,
                                            { platform: "", url: "" },
                                        ])
                                    }
                                >
                                    <Plus size={15} /> Sosial şəbəkə əlavə et
                                </button>
                            </div>
                            <div className="data-field">
                                <small>
                                    Xəritədə dəqiq yeri seçin (markerə klik
                                    edin)
                                </small>
                                <div
                                    ref={mapEl}
                                    style={{
                                        height: 320,
                                        borderRadius: 12,
                                        overflow: "hidden",
                                    }}
                                />
                                {mapError && <small>{mapError}</small>}

                                <div className="place-coordinates">
                                    <span>
                                        <strong>Enlik (lat):</strong> {lat}
                                    </span>
                                    <span>
                                        <strong>Uzunluq (lng):</strong> {lng}
                                    </span>
                                </div>
                            </div>
                            {create.isError && (
                                <p className="auth-error">
                                    Məkan yaradılmadı. Sahələri və telefon
                                    formatını yoxlayın.
                                </p>
                            )}
                            <button
                                style={{ marginTop: 18 }}
                                type="submit"
                                className="primary-button"
                                disabled={create.isPending || update.isPending}
                            >
                                {create.isPending || update.isPending
                                    ? "Yadda saxlanılır…"
                                    : editingId
                                      ? "Dəyişiklikləri yadda saxla"
                                      : "Məkanı yarat"}
                            </button>
                            {editingId && (
                                <button
                                    type="button"
                                    className="brand-button"
                                    style={{ marginLeft: 8 }}
                                    onClick={resetForm}
                                >
                                    Redaktədən imtina
                                </button>
                            )}
                        </form>
                    </section>
                </main>
                {placeModalOpen && (
                    <div
                        className="load-modal-backdrop"
                        onMouseDown={(e) => {
                            if (e.target === e.currentTarget)
                                setPlaceModalOpen(null);
                        }}
                    >
                        <section
                            className="load-place-modal"
                            role="dialog"
                            aria-modal="true"
                            aria-labelledby="place-modal-title"
                        >
                            <header>
                                <div>
                                    <h3 id="place-modal-title">
                                        {placeModalStep === "country"
                                            ? "Ölkə seçin"
                                            : (placeModalCountry?.name ??
                                              "Şəhər seçin")}
                                    </h3>
                                    <p>Əvvəl ölkə, sonra şəhər seçin</p>
                                </div>
                                <button
                                    type="button"
                                    onClick={() => setPlaceModalOpen(null)}
                                    aria-label="Bağla"
                                >
                                    <X />
                                </button>
                            </header>
                            <label className="load-modal-search">
                                <Search size={18} />
                                <input
                                    autoFocus
                                    value={placeModalSearch}
                                    onChange={(e) =>
                                        setPlaceModalSearch(e.target.value)
                                    }
                                    placeholder={
                                        placeModalStep === "country"
                                            ? "Ölkə axtar…"
                                            : "Şəhər axtar…"
                                    }
                                />
                            </label>
                            <div className="load-modal-list">
                                {placeModalStep === "country" ? (
                                    countriesFiltered.map((country) => (
                                        <button
                                            type="button"
                                            key={country.id}
                                            onClick={() =>
                                                pickPlaceCountry(country)
                                            }
                                        >
                                            <img
                                                src={
                                                    country.iso2
                                                        ? `https://flagcdn.com/w40/${country.iso2.toLowerCase()}.png`
                                                        : ""
                                                }
                                                alt=""
                                            />{" "}
                                            {country.name}
                                        </button>
                                    ))
                                ) : cities.isLoading ? (
                                    <p>Şəhərlər yüklənir…</p>
                                ) : (
                                    <>
                                        <button
                                            type="button"
                                            onClick={() => pickPlaceCity(null)}
                                        >
                                            Şəhər göstərilməsin
                                        </button>
                                        {citiesFiltered.map((city) => (
                                            <button
                                                type="button"
                                                key={city.id}
                                                onClick={() =>
                                                    pickPlaceCity(city)
                                                }
                                            >
                                                {city.name}
                                            </button>
                                        ))}
                                    </>
                                )}
                            </div>
                            {placeModalStep === "city" && (
                                <button
                                    type="button"
                                    className="load-modal-back"
                                    onClick={() => {
                                        setPlaceModalStep("country");
                                        setPlaceModalCountry(null);
                                        setPlaceModalSearch("");
                                    }}
                                >
                                    Ölkə siyahısına qayıt
                                </button>
                            )}
                        </section>
                    </div>
                )}
            </div>
        </div>
    );
}
