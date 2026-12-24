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
    Copy,
    ImagePlus,
    GripVertical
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
import { Link, useNavigate, useSearchParams } from "react-router-dom";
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

type PlaceImageDraft = { key: string; id?: number; file?: File; url: string };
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
    const navigate = useNavigate();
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
    const [images, setImages] = useState<PlaceImageDraft[]>([]);
    const [imageError, setImageError] = useState("");
    const imageInputRef = useRef<HTMLInputElement>(null);
    const draggedImageKey = useRef<string | null>(null);
    const [editingId, setEditingId] = useState<number | null>(null);
    const [urlErrors, setUrlErrors] = useState<Record<string, string>>({});
    const formRef = useRef<HTMLFormElement>(null);
    const [mapError, setMapError] = useState("");
    const mapEl = useRef<HTMLDivElement>(null);
    const mapRef = useRef<LeafletMap | null>(null);
    const coordinatesRef = useRef({ lat, lng });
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
        coordinatesRef.current = { lat, lng };
        const point: [number, number] = [Number(lat) || 40.4093, Number(lng) || 49.8671];
        markerRef.current?.setLatLng(point);
        mapRef.current?.setView(point, 14);
    }, [lat, lng]);
    useEffect(() => {
        if (!mapEl.current || mapRef.current) return;
        let cancelled = false;
        getLeaflet()
            .then((L) => {
                if (cancelled || !mapEl.current) return;
                const map = L.map(mapEl.current!).setView(
                    [Number(coordinatesRef.current.lat) || 40.4093, Number(coordinatesRef.current.lng) || 49.8671],
                    6,
                );
                L.tileLayer(
                    "https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png",
                    { maxZoom: 18, attribution: "© OpenStreetMap" },
                ).addTo(map);
                mapRef.current = map;
                markerRef.current = L.marker(
                    [Number(coordinatesRef.current.lat) || 40.4093, Number(coordinatesRef.current.lng) || 49.8671],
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
        images.forEach((image) => { if (image.file) URL.revokeObjectURL(image.url); });
        setImages([]);
        setImageError("");
        setUrlErrors({});
    };
    const handleUrlErrors = (error: any) => {
        const serverErrors = error?.response?.data?.errors ?? {};
        const next: Record<string, string> = {};
        if (serverErrors.website?.[0]) next.website = serverErrors.website[0];
        const socialError = Object.entries(serverErrors).find(([key]) => key.startsWith("socials.") && key.endsWith(".url"));
        if (socialError) next.socials = String((socialError[1] as string[])[0] ?? "URL düzgün deyil.");
        const imageValidation = serverErrors.images?.[0] ?? serverErrors.image_order?.[0] ?? serverErrors["images.0"]?.[0];
        setImageError(imageValidation ? String(imageValidation) : "");
        setUrlErrors(next);
        if (Object.keys(next).length) requestAnimationFrame(() => {
            const target = formRef.current?.querySelector<HTMLElement>(`[data-url-error="${Object.keys(next)[0]}"]`);
            target?.scrollIntoView({ behavior: "smooth", block: "center" }); target?.focus();
        });
    };
    const validateUrls = () => {
        const next: Record<string, string> = {};
        const validUrl = (value: string) => { try { const u = new URL(value); return u.protocol === "http:" || u.protocol === "https:"; } catch { return false; } };
        if (website && !validUrl(website)) next.website = "Sayt ünvanını https://example.com formatında daxil edin.";
        if (socials.some((s) => s.url && !validUrl(s.url))) next.socials = "Sosial şəbəkə linkini http:// və ya https:// ilə daxil edin.";
        setUrlErrors(next);
        if (Object.keys(next).length) requestAnimationFrame(() => {
            const target = formRef.current?.querySelector<HTMLElement>(`[data-url-error="${Object.keys(next)[0]}"]`);
            target?.scrollIntoView({ behavior: "smooth", block: "center" }); target?.focus();
        });
        return !Object.keys(next).length;
    };
    const create = useMutation({
        mutationFn: ({ payload, imageItems }: { payload: PlacePayload; imageItems: PlaceImageDraft[] }) => businessPlacesApi.create(payload, imageItems.flatMap((item) => item.file ? [item.file] : [])),
        onSuccess: async (place) => {
            await client.invalidateQueries({ queryKey: ["business-places"] });
            resetForm();
            navigate(`/my/business-places/checkout/${place.id}`);
        },
        onError: (error: any) => handleUrlErrors(error),
    });
    const update = useMutation({
        mutationFn: ({
            id,
            payload,
            imageItems,
        }: {
            id: number;
            payload: Partial<PlacePayload>;
            imageItems: PlaceImageDraft[];
        }) => businessPlacesApi.update(id, payload, imageItems),
        onSuccess: async () => {
            await client.invalidateQueries({ queryKey: ["business-places"] });
            resetForm();
        },
        onError: (error: any) => handleUrlErrors(error),
    });
    const deactivate = useMutation({
        mutationFn: businessPlacesApi.deactivate,
        onSuccess: () =>
            client.invalidateQueries({ queryKey: ["business-places"] }),
    });
    const addSelectedImages = (files: FileList | null) => {
        if (!files?.length) return;
        const selected = Array.from(files).filter((file) => {
            const validType = ["image/jpeg", "image/png", "image/webp"].includes(file.type);
            if (!validType || file.size > 5 * 1024 * 1024) {
                showToast("Şəkil JPG, PNG və ya WEBP olmalı, 5 MB-dan böyük olmamalıdır.");
                return false;
            }
            return true;
        });
        const remaining = 10 - images.length;
        if (selected.length > remaining) showToast("Maksimum 10 şəkil əlavə etmək olar.");
        const accepted = selected.slice(0, Math.max(0, remaining));
        setImageError("");
        setImages((current) => [...current, ...accepted.map((file) => ({
            key: "new-" + Date.now() + "-" + Math.random().toString(36).slice(2),
            file,
            url: URL.createObjectURL(file),
        }))]);
        if (imageInputRef.current) imageInputRef.current.value = "";
    };
    const removeImage = (key: string) => {
        setImageError("");
        setImages((current) => {
            const image = current.find((item) => item.key === key);
            if (image?.file) URL.revokeObjectURL(image.url);
            return current.filter((item) => item.key !== key);
        });
    };
    const moveImage = (fromKey: string, toKey: string) => {
        setImageError("");
        setImages((current) => {
            const from = current.findIndex((item) => item.key === fromKey);
            const to = current.findIndex((item) => item.key === toKey);
            if (from < 0 || to < 0 || from === to) return current;
            const next = [...current];
            const moved = next.splice(from, 1)[0];
            next.splice(to, 0, moved);
            return next;
        });
    };


    const submit = (e: FormEvent) => {
        e.preventDefault();
        if (!validateUrls()) return;
        if (images.length < 1 || images.length > 10) {
            setImageError("Məkan üçün minimum 1, maksimum 10 şəkil seçilməlidir.");
            showToast("Məkan üçün minimum 1, maksimum 10 şəkil seçin.");
            return;
        }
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
        if (editingId) update.mutate({ id: editingId, payload, imageItems: images });
        else create.mutate({ payload, imageItems: images });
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
        images.forEach((image) => { if (image.file) URL.revokeObjectURL(image.url); });
        setImages((p.images ?? []).map((image: any) => ({ key: "existing-" + image.id, id: image.id, url: image.url })));
        setImageError("");
        setUrlErrors({});
        if (mapRef.current && markerRef.current) {
            const point: [number, number] = [Number(p.lat), Number(p.lng)];
            markerRef.current.setLatLng(point);
            mapRef.current.setView(point, 14);
        }
        requestAnimationFrame(() => formRef.current?.scrollIntoView({ behavior: "smooth", block: "start" }));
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
                            <h3>Mənim bizneslərim</h3>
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
                                                    ID: pl-{p.id}
                                                </span>
                                                <button
                                                    className="place-code-copy"
                                                    type="button"
                                                    onClick={() => {
                                                        navigator.clipboard.writeText(`pl-${p.id}`);
                                                        showToast("Məkan identifikasiyası kopyalandı");
                                                    }}
                                                >
                                                    <Copy size={16} />
                                                </button>
                                                <span className={`my-load-status ${p.status === "deactivated" ? "status-muted" : p.subscription?.status === "active" ? "status-success" : p.subscription?.status === "payment_failed" || p.status === "rejected" ? "status-danger" : "status-warning"}`}>
                                                    {p.status === "deactivated" ? "Deaktiv" : p.subscription?.status === "active" ? "Abunəlik aktiv" : p.subscription?.status === "payment_failed" || p.status === "rejected" ? "Ödəniş xətası" : "Ödəniş gözləyir"}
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
                                                              "ru-RU",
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
                                            {p.subscription?.status === "active" ? <button className="primary-button" type="button" disabled><CreditCard size={16} /> Abunəlik aktivdir</button> : <Link className="primary-button" to={`/my/business-places/checkout/${p.id}`}><CreditCard size={16} /> Abunəlik ödə / Yenilə</Link>}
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
                            
                        </section>

                        <form
                            ref={formRef}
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
                                        data-url-error="website"
                                        type="text"
                                        placeholder="https://example.com"
                                        value={website}
                                        onChange={(e) => {
                                            setWebsite(e.target.value);
                                            if (urlErrors.website) setUrlErrors((v) => ({ ...v, website: "" }));
                                        }}
                                    />
                                    {urlErrors.website && <small className="field-error">{urlErrors.website}</small>}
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
                                            data-url-error="socials"
                                            aria-label="Sosial link"
                                            type="text"
                                            placeholder="https://…"
                                            value={s.url}
                                            onChange={(e) => {
                                                setSocials((v) => v.map((x, j) => j === i ? { ...x, url: e.target.value } : x));
                                                if (urlErrors.socials) setUrlErrors((v) => ({ ...v, socials: "" }));
                                            }}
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
                                {urlErrors.socials && <small className="field-error">{urlErrors.socials}</small>}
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

                            <div className="data-field place-image-field">
                                <div className="place-image-heading">
                                    <div>
                                        <span>Şəkillər *</span>
                                        <small>Minimum 1, maksimum 10 şəkil. İlk şəkil əsas şəkil olacaq.</small>
                                    </div>
                                    <span className="place-image-count">{images.length}/10</span>
                                </div>
                                <input ref={imageInputRef} type="file" accept="image/jpeg,image/png,image/webp" multiple hidden onChange={(event) => addSelectedImages(event.target.files)} />
                                {imageError && <small className="field-error">{imageError}</small>}
                                <div className="place-image-grid">
                                    {images.map((image, index) => (
                                        <div className="place-image-item" key={image.key} draggable
                                            onDragStart={(event) => { draggedImageKey.current = image.key; event.dataTransfer.effectAllowed = "move"; }}
                                            onDragOver={(event) => event.preventDefault()}
                                            onDrop={(event) => { event.preventDefault(); if (draggedImageKey.current) moveImage(draggedImageKey.current, image.key); draggedImageKey.current = null; }}
                                            onDragEnd={() => { draggedImageKey.current = null; }}>
                                            <img src={image.url} alt={"Məkan şəkli " + (index + 1)} />
                                            <div className="place-image-tools">
                                                <span className="place-image-drag"><GripVertical size={15} /> Sıralamaq üçün sürüşdür</span>
                                                <button type="button" aria-label="Şəkli sil" onClick={() => removeImage(image.key)}><X size={16} /></button>
                                            </div>
                                            {index === 0 && <span className="place-image-main">Əsas şəkil</span>}
                                        </div>
                                    ))}
                                    {images.length < 10 && (
                                        <button type="button" className="place-image-add" onClick={() => imageInputRef.current?.click()}>
                                            <ImagePlus size={24} /><span>Şəkil əlavə et</span><small>{10 - images.length} yer qalıb</small>
                                        </button>
                                    )}
                                </div>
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
                            {(create.isError || update.isError) && !Object.values(urlErrors).some(Boolean) && <p className="auth-error">Məkan yadda saxlanılmadı. Sahələri və telefon formatını yoxlayın.</p>}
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
