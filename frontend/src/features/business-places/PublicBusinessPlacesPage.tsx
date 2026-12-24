import { useEffect, useRef, useState, createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { useQuery } from "@tanstack/react-query";
import { Link, useSearchParams } from "react-router-dom";
import {
    Search,
    MapPin,
    ArrowRight,
    Store,
    Hotel,
    Warehouse,
    Truck,
    Building2,
    MapPin as MapPinIcon,
    Navigation,
    Share2,
    Fuel,
    Utensils,
    Wrench,
} from "lucide-react";
import googleMapsIcon from "../../assets/img/maps-icon/google-maps.webp";
import wazeIcon from "../../assets/img/maps-icon/waze.png";
import appleMapsIcon from "../../assets/img/maps-icon/apple-maps.jpg";
import { api } from "../../lib/api";
import { MyWorkspaceSidebar } from "../marketplace/components/MyWorkspaceSidebar";
import { UnifiedTopbar } from "../marketplace/components/UnifiedTopbar";
import "./public-business-places.css";

type Place = {
    id: number;
    name: string;
    description: string | null;
    address: string;
    lat: number | string;
    lng: number | string;
    phone: string;
    email: string | null;
    website: string | null;
    category_id: number;
    category_name: string;
    category_color: string | null;
    category_icon: string | null;
    country_name: string | null;
    city_name: string | null;
    images: Array<{ id: number; url: string; sort_order: number }>;
};
type PublicLeafletMarker = {
    addTo: (map: PublicLeafletMap) => PublicLeafletMarker;
    bindTooltip: (
        text: string,
        opts?: Record<string, unknown>,
    ) => PublicLeafletMarker;
    on: (event: string, cb: () => void) => PublicLeafletMarker;
    remove: () => void;
};
type PublicLeafletMap = {
    setView: (point: [number, number], zoom: number) => PublicLeafletMap;
    fitBounds: (
        bounds: unknown,
        opts?: Record<string, unknown>,
    ) => PublicLeafletMap;
    remove: () => void;
};
type PublicLeaflet = {
    map: (el: HTMLElement, opts?: Record<string, unknown>) => PublicLeafletMap;
    tileLayer: (
        url: string,
        opts: Record<string, unknown>,
    ) => { addTo: (map: PublicLeafletMap) => void };
    marker: (
        point: [number, number],
        opts?: Record<string, unknown>,
    ) => PublicLeafletMarker;
    divIcon: (opts: Record<string, unknown>) => unknown;
    latLngBounds: (points: [number, number][]) => unknown;
};
function loadLeaflet(): Promise<PublicLeaflet> {
    if (window.L) return Promise.resolve(window.L as unknown as PublicLeaflet);
    return new Promise((resolve, reject) => {
        let script = document.getElementById(
            "public-places-leaflet",
        ) as HTMLScriptElement | null;
        if (!script) {
            script = document.createElement("script");
            script.id = "public-places-leaflet";
            script.src = "https://unpkg.com/leaflet@1.9.4/dist/leaflet.js";
            document.head.appendChild(script);
        }
        script.addEventListener(
            "load",
            () =>
                window.L
                    ? resolve(window.L as unknown as PublicLeaflet)
                    : reject(),
            { once: true },
        );
        script.addEventListener("error", reject, { once: true });
        if (!document.getElementById("public-places-leaflet-css")) {
            const link = document.createElement("link");
            link.id = "public-places-leaflet-css";
            link.rel = "stylesheet";
            link.href = "https://unpkg.com/leaflet@1.9.4/dist/leaflet.css";
            document.head.appendChild(link);
        }
    });
}
const categoryIcon = (key: string | null | undefined) => {
    const icons: Record<string, typeof Store> = {
        store: Store,
        hotel: Hotel,
        warehouse: Warehouse,
        truck: Truck,
        "building-2": Building2,
        "map-pin": MapPinIcon,
        fuel: Fuel,
        utensils: Utensils,
        wrench: Wrench,
    };
    return icons[key ?? ""] ?? MapPinIcon;
};
const categoryColor = (value: string | null | undefined) =>
    value && /^#[0-9a-fA-F]{6}$/.test(value) ? value : "#2563eb";
export default function PublicBusinessPlacesPage() {
    const [search, setSearch] = useState("");
    const [category, setCategory] = useState("");
    const [countryId, setCountryId] = useState("");
    const [cityId, setCityId] = useState("");
    const [searchParams, setSearchParams] = useSearchParams();
    const sharedPlaceId = searchParams.get("place");
    const [selected, setSelected] = useState<number | null>(() => {
        const initialId = Number(searchParams.get("place"));
        return Number.isInteger(initialId) && initialId > 0 ? initialId : null;
    });
    const [shareMessage, setShareMessage] = useState("");
    const [galleryIndex, setGalleryIndex] = useState<number | null>(null);
    const sheetTouchStart = useRef<number | null>(null);
    const galleryTouchStart = useRef<{ x: number; y: number } | null>(null);
    const mapElement = useRef<HTMLDivElement>(null);
    const mapInstance = useRef<PublicLeafletMap | null>(null);
    const countriesQuery = useQuery({
        queryKey: ["catalog", "countries"],
        queryFn: async () =>
            (
                await api.get<{ data: Array<{ id: number; name: string }> }>(
                    "/catalog/countries",
                )
            ).data.data,
        staleTime: 300000,
    });
    const citiesQuery = useQuery({
        queryKey: ["catalog", "locations", countryId],
        queryFn: async () =>
            (
                await api.get<{ data: Array<{ id: number; name: string }> }>(
                    "/catalog/locations",
                    { params: { country_id: countryId, per_page: 100 } },
                )
            ).data.data,
        enabled: Boolean(countryId),
        staleTime: 300000,
    });
    const categoriesQuery = useQuery({
        queryKey: ["business-place-categories"],
        queryFn: async () =>
            (
                await api.get<{
                    data: Array<{
                        id: number;
                        name: string;
                        marker_color: string | null;
                        marker_icon: string | null;
                    }>;
                }>("/business-place-categories")
            ).data.data,
        staleTime: 300000,
    });
    const placesQuery = useQuery({
        queryKey: [
            "public-business-places",
            search,
            category,
            countryId,
            cityId,
            sharedPlaceId,
        ],
        queryFn: async () =>
            (
                await api.get<{ data: Place[] }>("/business-places", {
                    params: {
                        search: search || undefined,
                        category_id: category || undefined,
                        country_id: countryId || undefined,
                        location_id: cityId || undefined,
                        place_id: sharedPlaceId || undefined,
                    },
                })
            ).data.data,
        staleTime: 30000,
    });
    const places = placesQuery.data ?? [];
    const categories = categoriesQuery.data ?? [];
    const active = places.find((p) => p.id === selected) ?? null;
    const selectPlace = (id: number | null) => {
        setSelected(id);
        setShareMessage("");
        const nextParams = new URLSearchParams(searchParams);
        if (id === null) nextParams.delete("place");
        else nextParams.set("place", String(id));
        setSearchParams(nextParams, { replace: false });
    };
    useEffect(() => {
        const id = Number(sharedPlaceId);
        setSelected(Number.isInteger(id) && id > 0 ? id : null);
    }, [sharedPlaceId]);
    const activeImages = active
        ? [...active.images].sort((a, b) => a.sort_order - b.sort_order)
        : [];
    const galleryImage =
        galleryIndex === null ? null : (activeImages[galleryIndex] ?? null);
    const latitude =
        active && String(active.lat).trim() !== "" ? Number(active.lat) : NaN;
    const longitude =
        active && String(active.lng).trim() !== "" ? Number(active.lng) : NaN;
    const hasCoordinates =
        Number.isFinite(latitude) &&
        Number.isFinite(longitude) &&
        latitude >= -90 &&
        latitude <= 90 &&
        longitude >= -180 &&
        longitude <= 180;
    const sharePlace = async () => {
        if (!active) return;
        const url = new URL(window.location.pathname, window.location.origin);
        url.searchParams.set("place", String(active.id));
        const link = url.toString();
        const coordinates = hasCoordinates
            ? `\nKoordinatlar: ${latitude}, ${longitude}`
            : "";
        const text = `${active.name}\n${active.address}${coordinates}\n${link}`;
        try {
            if (navigator.share) {
                await navigator.share({
                    title: active.name,
                    text: `${active.name}\n${active.address}${coordinates}`,
                    url: link,
                });
                setShareMessage("Paylaşım pəncərəsi açıldı.");
            } else if (navigator.clipboard?.writeText) {
                await navigator.clipboard.writeText(text);
                setShareMessage("Məkan linki və məlumatları kopyalandı.");
            } else {
                window.prompt("Məkan linkini kopyalayın:", text);
            }
        } catch (error) {
            if (error instanceof Error && error.name === "AbortError") return;
            setShareMessage(
                "Paylaşmaq mümkün olmadı. Linki brauzerin ünvan sətrindən kopyalayın.",
            );
        }
    };
    useEffect(() => {
        if (galleryIndex === null) return;
        const onKeyDown = (event: KeyboardEvent) => {
            if (event.key === "Escape") setGalleryIndex(null);
            if (event.key === "ArrowRight")
                setGalleryIndex((index) =>
                    index === null ? null : (index + 1) % activeImages.length,
                );
            if (event.key === "ArrowLeft")
                setGalleryIndex((index) =>
                    index === null
                        ? null
                        : (index - 1 + activeImages.length) %
                          activeImages.length,
                );
        };
        document.addEventListener("keydown", onKeyDown);
        const previousOverflow = document.body.style.overflow;
        document.body.style.overflow = "hidden";
        return () => {
            document.removeEventListener("keydown", onKeyDown);
            document.body.style.overflow = previousOverflow;
        };
    }, [galleryIndex, activeImages.length]);
    useEffect(() => {
        if (!mapElement.current) return;
        let cancelled = false;
        loadLeaflet()
            .then((L) => {
                if (cancelled || !mapElement.current) return;
                mapInstance.current?.remove();
                const map = L.map(mapElement.current).setView(
                    [40.4093, 49.8671],
                    5,
                );
                L.tileLayer(
                    "https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png",
                    { maxZoom: 19, attribution: "© OpenStreetMap" },
                ).addTo(map);
                mapInstance.current = map;
                const valid = places.filter(
                    (p) =>
                        Number.isFinite(Number(p.lat)) &&
                        Number.isFinite(Number(p.lng)),
                );
                valid.forEach((place) => {
                    const Icon = categoryIcon(place.category_icon);
                    const color = categoryColor(place.category_color);
                    const svg = renderToStaticMarkup(
                        createElement(Icon, { size: 18, strokeWidth: 2.4 }),
                    );
                    const markerIcon = L.divIcon({
                        className: "public-map-marker-host",
                        html: `<div class="public-map-marker" style="--marker-color:${color}"><span>${svg}</span></div>`,
                        iconSize: [32, 36],
                        iconAnchor: [16, 34],
                    });
                    const marker = L.marker(
                        [Number(place.lat), Number(place.lng)],
                        { icon: markerIcon },
                    ).addTo(map);
                    marker.bindTooltip(place.name, { direction: "top" });
                    marker.on("click", () => setSelected(place.id));
                });
                if (valid.length === 1)
                    map.setView(
                        [Number(valid[0].lat), Number(valid[0].lng)],
                        13,
                    );
                else if (valid.length > 1) {
                    const bounds = L.latLngBounds(
                        valid.map(
                            (p) =>
                                [Number(p.lat), Number(p.lng)] as [
                                    number,
                                    number,
                                ],
                        ),
                    );
                    map.fitBounds(bounds, { padding: [35, 35], maxZoom: 12 });
                }
            })
            .catch(() => {});
        return () => {
            cancelled = true;
            mapInstance.current?.remove();
            mapInstance.current = null;
        };
    }, [places]);
    return (
        <div className="app-shell public-places-shell">
            <MyWorkspaceSidebar />
            <div className="main-area" style={{ width: "100%" }}>
                <UnifiedTopbar page="Məkanlar" />
                <main className="public-places-page">
                    <header className="public-places-heading">
                        <div>
                            <span className="public-places-eyebrow">
                                YOLDAŞ MƏKANLAR
                            </span>
                            <h1>Biznes məkanlarını kəşf et</h1>
                            <p>
                                Yaxınlıqdakı mağaza, otel, anbar və logistika
                                mərkəzlərini xəritədə tap.
                            </p>
                        </div>
                        <Link
                            className="public-places-owner-link"
                            to="/my/business-places"
                        >
                            Biznesini əlavə et <ArrowRight size={17} />
                        </Link>
                    </header>
                    <section className="public-places-toolbar">
                        <label className="public-places-search">
                            <Search size={18} />
                            <input
                                value={search}
                                onChange={(e) => setSearch(e.target.value)}
                                placeholder="Məkan, ünvan və ya şəhər axtar..."
                            />
                        </label>
                        <select
                            value={category}
                            onChange={(e) => setCategory(e.target.value)}
                        >
                            <option value="">Bütün kateqoriyalar</option>
                            {categories.map((c) => (
                                <option key={c.id} value={c.id}>
                                    {c.name}
                                </option>
                            ))}
                        </select>
                        <select
                            value={countryId}
                            onChange={(e) => {
                                setCountryId(e.target.value);
                                setCityId("");
                            }}
                        >
                            <option value="">Bütün ölkələr</option>
                            {(countriesQuery.data ?? []).map((c) => (
                                <option key={c.id} value={c.id}>
                                    {c.name}
                                </option>
                            ))}
                        </select>
                        {countryId && (
                            <select
                                value={cityId}
                                onChange={(e) => setCityId(e.target.value)}
                            >
                                <option value="">Bütün şəhərlər</option>
                                {(citiesQuery.data ?? []).map((c) => (
                                    <option key={c.id} value={c.id}>
                                        {c.name}
                                    </option>
                                ))}
                            </select>
                        )}
                        <span className="public-places-count">
                            {places.length} məkan
                        </span>
                    </section>
                    <section className="public-places-workspace">
                        <div
                            className="public-places-map"
                            id="public-business-places-map"
                            ref={mapElement}
                        />
                        {active && (
                            <button
                                className="public-places-backdrop"
                                aria-label="Məkan məlumatlarını bağla"
                                onClick={() => selectPlace(null)}
                            />
                        )}
                        <aside
                            className={
                                "public-places-results" +
                                (active ? " is-sheet" : "")
                            }
                        >
                            {active ? (
                                <article className="public-place-detail">
                                    <div
                                        className="public-place-sheet-handle"
                                        onTouchStart={(event) => {
                                            sheetTouchStart.current =
                                                event.touches[0]?.clientY ??
                                                null;
                                        }}
                                        onTouchEnd={(event) => {
                                            const startY =
                                                sheetTouchStart.current;
                                            const endY =
                                                event.changedTouches[0]
                                                    ?.clientY;
                                            sheetTouchStart.current = null;
                                            if (
                                                startY !== null &&
                                                endY !== undefined &&
                                                endY - startY > 65
                                            )
                                                selectPlace(null);
                                        }}
                                    >
                                        <span />
                                    </div>
                                    <button
                                        className="public-place-back"
                                        onClick={() => selectPlace(null)}
                                    >
                                        ← Bütün məkanlar
                                    </button>
                                    {activeImages[0] && (
                                        <button
                                            type="button"
                                            className="public-place-cover-button"
                                            onClick={() => setGalleryIndex(0)}
                                            aria-label="Məkan şəkillərini tam ekranda aç"
                                        >
                                            <img
                                                className="public-place-cover"
                                                src={activeImages[0].url}
                                                alt={active.name}
                                            />
                                            {activeImages.length > 1 && (
                                                <span className="public-place-image-count">
                                                    {activeImages.length} şəkil
                                                </span>
                                            )}
                                        </button>
                                    )}
                                    <span className="public-place-category">
                                        {active.category_name}
                                    </span>
                                    <h2>{active.name}</h2>
                                    <p>
                                        <MapPin size={15} />
                                        {[
                                            active.city_name,
                                            active.country_name,
                                            active.address,
                                        ]
                                            .filter(Boolean)
                                            .join(", ")}
                                    </p>
                                    {active.description && (
                                        <div className="public-place-description">
                                            {active.description}
                                        </div>
                                    )}
                                    {active.phone && (
                                        <a href={"tel:" + active.phone}>
                                            {active.phone}
                                        </a>
                                    )}
                                    {active.website && (
                                        <a
                                            href={active.website}
                                            target="_blank"
                                            rel="noreferrer"
                                        >
                                            Veb-sayt
                                        </a>
                                    )}
                                    <div className="public-place-actions">
                                        {hasCoordinates ? (
                                            <div className="public-place-route-actions">
                                                <span>
                                                    <Navigation size={15} />{" "}
                                                    Marşrut aç
                                                </span>
                                                <div style={{ display: "inline-flex", justifyContent: "space-between", width: "100%" }}>
                                                    <a
                                                        href={`https://www.google.com/maps/dir/?api=1&destination=${latitude},${longitude}`}
                                                        target="_blank"
                                                        rel="noopener noreferrer"
                                                        style={{
                                                            display: "flex",
                                                            alignItems:
                                                                "center",
                                                            flexDirection:
                                                                "column",
                                                            gap: "5px",
                                                            width: "30%",
                                                            textAlign: "center",
                                                        }}
                                                    >
                                                        <img
                                                            src={googleMapsIcon}
                                                            alt="Google Maps"
                                                            style={{
                                                                height: "50px",
                                                            }}
                                                        />
                                                    </a>
                                                    <a
                                                        href={`https://waze.com/ul?ll=${latitude},${longitude}&navigate=yes`}
                                                        target="_blank"
                                                        rel="noopener noreferrer"
                                                        style={{
                                                            display: "flex",
                                                            alignItems:
                                                                "center",
                                                            flexDirection:
                                                                "column",
                                                            gap: "5px",
                                                            width: "30%",
                                                            textAlign: "center",
                                                        }}
                                                    >
                                                        <img
                                                            src={wazeIcon}
                                                            alt="Waze"
                                                            style={{
                                                                height: "50px",
                                                            }}
                                                        />
                                                    </a>
                                                    <a
                                                        href={`https://maps.apple.com/?daddr=${latitude},${longitude}&dirflg=d`}
                                                        target="_blank"
                                                        rel="noopener noreferrer"
                                                        style={{
                                                            display: "flex",
                                                            alignItems:
                                                                "center",
                                                            flexDirection:
                                                                "column",
                                                            gap: "5px",
                                                            width: "30%",
                                                            textAlign: "center",
                                                        }}
                                                    >
                                                        <img
                                                            src={appleMapsIcon}
                                                            alt="Apple Maps"
                                                            style={{
                                                                height: "50px",
                                                            }}
                                                        />
                                                    </a>
                                                </div>
                                            </div>
                                        ) : (
                                            <span className="public-place-no-coordinates">
                                                Marşrut üçün koordinatlar mövcud
                                                deyil.
                                            </span>
                                        )}
                                        <button
                                            type="button"
                                            className="public-place-share"
                                            onClick={sharePlace}
                                        >
                                            <Share2 size={16} /> Paylaş
                                        </button>
                                    </div>
                                    {shareMessage && (
                                        <span
                                            className="public-place-share-message"
                                            role="status"
                                        >
                                            {shareMessage}
                                        </span>
                                    )}
                                </article>
                            ) : (
                                <>
                                    <div className="public-places-results-head">
                                        <strong>Məkanlar</strong>
                                        <span>{places.length} nəticə</span>
                                    </div>
                                    {placesQuery.isLoading ? (
                                        <p className="public-places-empty">
                                            Məkanlar yüklənir...
                                        </p>
                                    ) : placesQuery.isError ? (
                                        <p className="public-places-empty">
                                            Məkanları yükləmək mümkün olmadı.
                                        </p>
                                    ) : places.length === 0 ? (
                                        <p className="public-places-empty">
                                            Axtarışa uyğun dərc edilmiş məkan
                                            tapılmadı.
                                        </p>
                                    ) : (
                                        places.map((place) => {
                                            const Icon = categoryIcon(
                                                place.category_icon,
                                            );
                                            return (
                                                <button
                                                    className={
                                                        "public-place-row" +
                                                        (selected === place.id
                                                            ? " is-selected"
                                                            : "")
                                                    }
                                                    key={place.id}
                                                    onClick={() =>
                                                        selectPlace(place.id)
                                                    }
                                                >
                                                    {place.images[0] && (
                                                        <img
                                                            src={
                                                                place.images[0]
                                                                    .url
                                                            }
                                                            alt=""
                                                        />
                                                    )}
                                                    <span
                                                        className="public-place-row-icon"
                                                        style={{
                                                            color: categoryColor(
                                                                place.category_color,
                                                            ),
                                                        }}
                                                    >
                                                        <Icon size={18} />
                                                    </span>
                                                    <span className="public-place-row-copy">
                                                        <strong>
                                                            {place.name}
                                                        </strong>
                                                        <small>
                                                            {
                                                                place.category_name
                                                            }{" "}
                                                            ·{" "}
                                                            {[
                                                                place.city_name,
                                                                place.country_name,
                                                            ]
                                                                .filter(Boolean)
                                                                .join(", ")}
                                                        </small>
                                                    </span>
                                                </button>
                                            );
                                        })
                                    )}
                                </>
                            )}
                        </aside>
                    </section>
                </main>
            </div>
            {galleryIndex !== null &&
                galleryImage &&
                activeImages.length > 0 && (
                    <div
                        className="public-place-gallery"
                        role="dialog"
                        aria-modal="true"
                        aria-label={
                            active
                                ? active.name + " şəkil qalereyası"
                                : "Şəkil qalereyası"
                        }
                        onClick={() => setGalleryIndex(null)}
                    >
                        <button
                            className="public-place-gallery-close"
                            onClick={() => setGalleryIndex(null)}
                            aria-label="Qalereyanı bağla"
                        >
                            ×
                        </button>
                        <span className="public-place-gallery-counter">
                            {galleryIndex + 1} / {activeImages.length}
                        </span>
                        <button
                            className="public-place-gallery-nav is-prev"
                            aria-label="Əvvəlki şəkil"
                            onClick={(event) => {
                                event.stopPropagation();
                                setGalleryIndex(
                                    (galleryIndex - 1 + activeImages.length) %
                                        activeImages.length,
                                );
                            }}
                        >
                            ‹
                        </button>
                        <div
                            className="public-place-gallery-stage"
                            onClick={(event) => event.stopPropagation()}
                            onTouchStart={(event) => {
                                galleryTouchStart.current = {
                                    x: event.touches[0].clientX,
                                    y: event.touches[0].clientY,
                                };
                            }}
                            onTouchEnd={(event) => {
                                const origin = galleryTouchStart.current;
                                galleryTouchStart.current = null;
                                if (!origin) return;
                                const dx =
                                    event.changedTouches[0].clientX - origin.x;
                                const dy =
                                    event.changedTouches[0].clientY - origin.y;
                                if (
                                    Math.abs(dx) > 45 &&
                                    Math.abs(dx) > Math.abs(dy)
                                ) {
                                    setGalleryIndex((index) =>
                                        index === null
                                            ? null
                                            : (index +
                                                  (dx < 0 ? 1 : -1) +
                                                  activeImages.length) %
                                              activeImages.length,
                                    );
                                }
                            }}
                        >
                            <img
                                src={galleryImage.url}
                                alt={
                                    (active?.name ?? "Məkan") +
                                    " — şəkil " +
                                    (galleryIndex + 1)
                                }
                            />
                        </div>
                        <button
                            className="public-place-gallery-nav is-next"
                            aria-label="Növbəti şəkil"
                            onClick={(event) => {
                                event.stopPropagation();
                                setGalleryIndex(
                                    (galleryIndex + 1) % activeImages.length,
                                );
                            }}
                        >
                            ›
                        </button>
                    </div>
                )}
        </div>
    );
}
