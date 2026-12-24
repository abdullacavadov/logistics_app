import { useEffect, useRef, useState } from "react";
import { useQuery } from "@tanstack/react-query";
import { Link } from "react-router-dom";
import {
    Search,
    MapPin,
    ArrowRight,
    Store,
    Hotel,
    Warehouse,
    Truck,
} from "lucide-react";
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
const categoryIcon = (name: string) => {
    const value = name.toLowerCase();
    if (value.includes("otel")) return Hotel;
    if (value.includes("anbar")) return Warehouse;
    if (value.includes("logistika") || value.includes("ydm")) return Truck;
    return Store;
};
export default function PublicBusinessPlacesPage() {
    const [search, setSearch] = useState("");
    const [category, setCategory] = useState("");
    const [countryId, setCountryId] = useState("");
    const [cityId, setCityId] = useState("");
    const [selected, setSelected] = useState<number | null>(null);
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
                await api.get<{ data: Array<{ id: number; name: string }> }>(
                    "/business-place-categories",
                )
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
        ],
        queryFn: async () =>
            (
                await api.get<{ data: Place[] }>("/business-places", {
                    params: {
                        search: search || undefined,
                        category_id: category || undefined,
                        country_id: countryId || undefined,
                        location_id: cityId || undefined,
                    },
                })
            ).data.data,
        staleTime: 30000,
    });
    const places = placesQuery.data ?? [];
    const categories = categoriesQuery.data ?? [];
    const active = places.find((p) => p.id === selected) ?? null;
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
                    const marker = L.marker([
                        Number(place.lat),
                        Number(place.lng),
                    ]).addTo(map);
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
                            Məkanlarıma keç <ArrowRight size={17} />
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
                        <aside className="public-places-results">
                            {active ? (
                                <article className="public-place-detail">
                                    <button
                                        className="public-place-back"
                                        onClick={() => setSelected(null)}
                                    >
                                        ← Bütün məkanlar
                                    </button>
                                    {active.images[0] && (
                                        <img
                                            className="public-place-cover"
                                            src={active.images[0].url}
                                            alt={active.name}
                                        />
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
                                                place.category_name,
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
                                                        setSelected(place.id)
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
                                                    <span className="public-place-row-icon">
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
        </div>
    );
}
