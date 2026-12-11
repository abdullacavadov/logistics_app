import { useEffect, useMemo, useRef, useState, type FormEvent } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { Link, useNavigate, useParams } from "react-router-dom";
import { Search, X, MapPin, ChevronDown } from "lucide-react";
import {
    catalogApi,
    getCatalogLocale,
    type CatalogLocale,
    type Country,
    type LoadVehicleType,
    type Location,
} from "../catalog/catalogApi";
import "./load-body-picker.css";
import { loadsApi } from "./api/loadsApi";
import { useAuth } from "../auth/hooks/useAuth";
import { useLoad, myLoadsQueryKey, loadsQueryKey } from "./hooks/useLoads";
import type { CreateLoadPayload } from "./types";
import { MyWorkspaceSidebar } from "../marketplace/components/MyWorkspaceSidebar";
import { UnifiedTopbar } from "../marketplace/components/UnifiedTopbar";
import LocationMapPicker from "./LocationMapPicker";
import { extractFieldErrors, focusFirstInvalidField } from "../../lib/formValidation";

type Target = "from" | "to";

// Vite processes these assets and returns their production-safe URLs.
const vehicleTypeImageUrls = import.meta.glob(
    "../../assets/img/vehicle-types/*",
    { eager: true, import: "default", query: "?url" },
) as Record<string, string>;

function getVehicleTypeImage(
    imagePath: string | null | undefined,
): string | undefined {
    if (!imagePath) return undefined;

    // DB values may be filenames, relative paths, or legacy Windows/URL paths.
    const filename = imagePath.replace(/\\/g, "/").split("/").pop();
    if (!filename) return undefined;

    const match = Object.entries(vehicleTypeImageUrls).find(
        ([path]) =>
            path.split("/").pop()?.toLowerCase() === filename.toLowerCase(),
    );
    return match?.[1];
}
type State = {
    cargo_type_id: string;
    from_country_id: string;
    from_location_id: string;
    from_location_name: string;
    from_lat: string;
    from_lng: string;
    from_customs_location: string;
    to_country_id: string;
    to_location_id: string;
    to_location_name: string;
    to_lat: string;
    to_lng: string;
    to_customs_location: string;
    weight_ton: string;
    volume_m3: string;
    count: string;
    load_vehicle_type_id: string;
    date_mode: "ready" | "choose";
    pickup_from: string;
    description: string;
    is_hazardous: boolean;
    price_mode: "negotiable" | "fixed";
    price: string;
};
const today = () => {
    const d = new Date();
    return (
        d.getFullYear() +
        "-" +
        String(d.getMonth() + 1).padStart(2, "0") +
        "-" +
        String(d.getDate()).padStart(2, "0")
    );
};
const LOAD_BODY_CATEGORY_LABELS: Record<
    string,
    Record<CatalogLocale, string>
> = {
    tent: { az: "Tent", ru: "Тент", en: "Curtainsider", tr: "Tent" },
    mega_tent: {
        az: "Mega tent",
        ru: "Мега-тент",
        en: "Mega curtainsider",
        tr: "Mega tent",
    },
    refrigerator: {
        az: "Soyuduculu yarımqoşqu",
        ru: "Рефрижератор",
        en: "Refrigerated trailer",
        tr: "Frigorifik",
    },
    car_carrier: {
        az: "Avtodaşıyan",
        ru: "Автовоз",
        en: "Car carrier",
        tr: "Araç taşıyıcı",
    },
    low_loader: {
        az: "Alçaq platformalı",
        ru: "Низкорамный трал",
        en: "Low loader",
        tr: "Lowbed",
    },
    container_carrier: {
        az: "Konteyner daşıyıcı",
        ru: "Контейнеровоз",
        en: "Container carrier",
        tr: "Konteyner taşıyıcı",
    },
    other: { az: "Digər", ru: "Другое", en: "Other", tr: "Diğer" },
};

function cityCoordinates(
    locations: Location[] | undefined,
    cityName: string,
): { lat: number; lng: number } | null {
    const city = locations?.find(
        (item) => item.name.toLowerCase() === cityName.toLowerCase(),
    );
    return city?.lat != null && city.lng != null
        ? { lat: Number(city.lat), lng: Number(city.lng) }
        : null;
}

function loadBodyCategoryLabel(
    category: string,
    locale: CatalogLocale,
): string {
    return (
        LOAD_BODY_CATEGORY_LABELS[category]?.[locale] ??
        category.replaceAll("_", " ")
    );
}

const initial: State = {
    cargo_type_id: "",
    from_country_id: "",
    from_location_id: "",
    from_location_name: "",
    from_lat: "",
    from_lng: "",
    from_customs_location: "",
    to_country_id: "",
    to_location_id: "",
    to_location_name: "",
    to_lat: "",
    to_lng: "",
    to_customs_location: "",
    weight_ton: "",
    volume_m3: "",
    count: "",
    load_vehicle_type_id: "",
    date_mode: "ready",
    pickup_from: today(),
    description: "",
    is_hazardous: false,
    price_mode: "negotiable",
    price: "",
};

export default function LoadFormPage() {
    const { id } = useParams();
    const parsedLoadId = id === undefined ? null : Number(id);
    const editing = id !== undefined;
    const validLoadId =
        parsedLoadId !== null &&
        Number.isSafeInteger(parsedLoadId) &&
        parsedLoadId > 0;
    const loadId = validLoadId ? parsedLoadId : null;
    const navigate = useNavigate();
    const auth = useAuth();
    const canCreateLoad = auth.data?.data.roles.some(role => ['shipper', 'carrier', 'forwarder'].includes(role)) ?? false;
    const qc = useQueryClient();
    const catalogLocale = getCatalogLocale();
    const loadQuery = useLoad(editing && validLoadId ? loadId : null);
    useEffect(() => {
        if (editing && !validLoadId) navigate("/my/loads", { replace: true });
    }, [editing, validLoadId, navigate]);
    const countriesQ = useQuery({
        queryKey: ["catalog", "countries", catalogLocale],
        queryFn: catalogApi.countries,
    });
    const cargoQ = useQuery({
        queryKey: ["catalog", "cargo-types"],
        queryFn: catalogApi.cargoTypes,
    });
    const bodiesQ = useQuery({
        queryKey: ["catalog", "load-vehicle-types", catalogLocale],
        queryFn: catalogApi.loadVehicleTypes,
    });
    const [form, setForm] = useState<State>(initial);
    const formRef = useRef<HTMLFormElement>(null);
    const [clientErrors, setClientErrors] = useState<Record<string, string>>({});
    const [mapSyncHint, setMapSyncHint] = useState<{ from: string; to: string }>({ from: "", to: "" });
    const [target, setTarget] = useState<Target | null>(null);
    const [step, setStep] = useState<"country" | "city">("country");
    const [country, setCountry] = useState<Country | null>(null);
    const [search, setSearch] = useState("");
    const [bodyModalOpen, setBodyModalOpen] = useState(false);
    const [bodySearch, setBodySearch] = useState("");
    const [activeBodyCategory, setActiveBodyCategory] = useState<string | null>(
        null,
    );
    const modalCities = useQuery({
        queryKey: [
            "catalog",
            "locations",
            country?.id,
            "modal",
            search,
            catalogLocale,
        ],
        queryFn: () => catalogApi.locations(country!.id, search),
        enabled: !!country && step === "city",
    });
    const fromMapCityQ = useQuery({
        queryKey: ["catalog", "map-city", form.from_country_id, form.from_location_name],
        queryFn: () => catalogApi.locations(Number(form.from_country_id), form.from_location_name),
        enabled: Boolean(form.from_country_id && form.from_location_name),
    });
    const toMapCityQ = useQuery({
        queryKey: ["catalog", "map-city", form.to_country_id, form.to_location_name],
        queryFn: () => catalogApi.locations(Number(form.to_country_id), form.to_location_name),
        enabled: Boolean(form.to_country_id && form.to_location_name),
    });
    const countries = countriesQ.data ?? [];
    const bodies = bodiesQ.data ?? [];
    const bodyGroups = useMemo(() => {
        const grouped = new Map<string, LoadVehicleType[]>();
        for (const body of bodies) {
            const items = grouped.get(body.category) ?? [];
            items.push(body);
            grouped.set(body.category, items);
        }
        return Array.from(grouped, ([key, items]) => ({
            key,
            label: loadBodyCategoryLabel(key, catalogLocale),
            imagePath: items[0]?.image_path ?? "",
            items,
        }));
    }, [bodies, catalogLocale]);
    const bodyGroupsFiltered = useMemo(() => {
        const query = bodySearch.trim().toLocaleLowerCase();
        if (!query) return bodyGroups;
        return bodyGroups.filter(
            (group) =>
                group.label.toLocaleLowerCase().includes(query) ||
                group.items.some((item) =>
                    item.name.toLocaleLowerCase().includes(query),
                ),
        );
    }, [bodyGroups, bodySearch]);
    const activeBodyGroup =
        bodyGroups.find((group) => group.key === activeBodyCategory) ?? null;
    const activeBodyItems = useMemo(() => {
        if (!activeBodyGroup) return [];
        const query = bodySearch.trim().toLocaleLowerCase();
        if (
            !query ||
            activeBodyGroup.label.toLocaleLowerCase().includes(query)
        ) {
            return activeBodyGroup.items;
        }
        return activeBodyGroup.items.filter((item) =>
            item.name.toLocaleLowerCase().includes(query),
        );
    }, [activeBodyGroup, bodySearch]);
    const cargo = (cargoQ.data ?? []).find(
        (x) => String(x.id) === form.cargo_type_id,
    );
    const selectedLoadVehicle = bodies.find((item) => String(item.id) === form.load_vehicle_type_id) ?? null;
    const vehicleValidationError = useMemo(() => {
        if (!selectedLoadVehicle) return null;
        const weightTon = Number(form.weight_ton);
        if (!form.weight_ton || !Number.isFinite(weightTon) || weightTon <= 0) return "Çəki düzgün daxil edilməlidir.";
        const weightLimit = selectedLoadVehicle.category === "low_loader"
            ? 60
            : selectedLoadVehicle.category === "car_carrier"
              ? 20
              : 24;
        if (weightTon > weightLimit) return `Bu nəqliyyat vasitəsi üçün maksimum yük ${weightLimit} ton olmalıdır.`;
        const volume = form.volume_m3.trim() === "" ? null : Number(form.volume_m3);
        if (volume !== null && (!Number.isFinite(volume) || volume <= 0)) return "Həcm müsbət rəqəm olmalıdır.";
        if (volume !== null && selectedLoadVehicle.capacity_m3 !== null && volume > selectedLoadVehicle.capacity_m3) {
            return `Bu nəqliyyat vasitəsinin tutumu ${selectedLoadVehicle.capacity_m3} m³-dür. Həcm daha böyük ola bilməz.`;
        }
        const cargoName = (cargo?.name ?? "").toLocaleLowerCase();
        if (!cargoName) return null;
        const isContainerCargo = cargoName.includes("konteyner") || cargoName.includes("container");
        if (isContainerCargo && selectedLoadVehicle.category !== "container_carrier") {
            return "Konteyner yükü üçün konteyner daşıyıcı seçilməlidir.";
        }
        if (!isContainerCargo && selectedLoadVehicle.category === "container_carrier") {
            return "Konteyner daşıyıcı yalnız konteyner yükü üçün seçilə bilər.";
        }
        return null;
    }, [selectedLoadVehicle, form.weight_ton, form.volume_m3, cargo]);
    useEffect(() => {
        const l = loadQuery.data?.data;
        if (!l) return;
        setForm({
            cargo_type_id: String(l.cargo_type_id ?? ""),
            from_country_id: String(l.from_country_id),
            from_location_id: String(l.from_location_id ?? ""),
            from_location_name: l.from_location_name ?? "",
            from_lat: l.from_lat == null ? "" : String(l.from_lat),
            from_lng: l.from_lng == null ? "" : String(l.from_lng),
            from_customs_location: l.from_customs_location ?? "",
            to_country_id: String(l.to_country_id),
            to_location_id: String(l.to_location_id ?? ""),
            to_location_name: l.to_location_name ?? "",
            to_lat: l.to_lat == null ? "" : String(l.to_lat),
            to_lng: l.to_lng == null ? "" : String(l.to_lng),
            to_customs_location: l.to_customs_location ?? "",
            weight_ton: String(Number(l.weight_kg ?? 0) / 1000),
            volume_m3: String(l.volume_m3 ?? ""),
            count: String(l.quantity ?? ""),
            load_vehicle_type_id: String(l.load_vehicle_type_id ?? ""),
            date_mode: l.is_ready_for_loading ? "ready" : "choose",
            pickup_from: l.pickup_from ?? today(),
            description: l.description ?? "",
            is_hazardous: Boolean(l.is_hazardous),
            price_mode: l.price_negotiable ? "negotiable" : "fixed",
            price: String(l.price ?? ""),
        });
    }, [loadQuery.data]);
    const mutation = useMutation({
        mutationFn: (p: CreateLoadPayload) =>
            editing ? loadsApi.update(loadId!, p) : loadsApi.create(p),
        onSuccess: async () => {
            await Promise.all([
                qc.invalidateQueries({ queryKey: loadsQueryKey }),
                qc.invalidateQueries({ queryKey: myLoadsQueryKey }),
                ...(editing
                    ? [
                          qc.invalidateQueries({
                              queryKey: [...loadsQueryKey, "detail", loadId],
                          }),
                      ]
                    : []),
            ]);
            navigate("/my/loads", { replace: true });
        },
    });
    function set<K extends keyof State>(key: K, value: State[K]) {
        mutation.reset();
        setClientErrors({});
        setForm((v) => ({ ...v, [key]: value }));
    }
    function openPlace(t: Target) {
        setTarget(t);
        setStep("country");
        setCountry(null);
        setSearch("");
    }
    function pickCountry(c: Country) {
        setCountry(c);
        setStep("city");
        setSearch("");
    }
    function pickCity(city: Location | null) {
        if (!target || !country) return;
        mutation.reset();
        setClientErrors({});
        setMapSyncHint((h) => ({ ...h, [target]: "" }));
        setForm((v) =>
            target === "from"
                ? {
                      ...v,
                      from_country_id: String(country.id),
                      from_location_id: city ? String(city.id) : "",
                      from_location_name: city?.name ?? "",
                      from_lat: "",
                      from_lng: "",
                  }
                : {
                      ...v,
                      to_country_id: String(country.id),
                      to_location_id: city ? String(city.id) : "",
                      to_location_name: city?.name ?? "",
                      to_lat: "",
                      to_lng: "",
                  },
        );
        setTarget(null);
    }
    async function selectMapPoint(t: Target, point: { lat: number; lng: number }) {
        const countryId = Number(t === "from" ? form.from_country_id : form.to_country_id);
        if (!countryId) {
            setMapSyncHint((h) => ({ ...h, [t]: "Əvvəlcə ölkə və şəhər seçin." }));
            return;
        }
        setMapSyncHint((h) => ({ ...h, [t]: "" }));
        try {
            const nearest = await catalogApi.nearestLocation(countryId, point.lat, point.lng);
            if (nearest.distance_km > 75) {
                setMapSyncHint((h) => ({ ...h, [t]: "Seçilən nöqtə ən yaxın şəhərdən 75 km-dən uzaqdır. Daha yaxın nöqtə seçin." }));
                return;
            }
            setForm((v) => t === "from"
                ? { ...v, from_location_id: String(nearest.id), from_location_name: nearest.name, from_lat: String(point.lat), from_lng: String(point.lng) }
                : { ...v, to_location_id: String(nearest.id), to_location_name: nearest.name, to_lat: String(point.lat), to_lng: String(point.lng) });
        } catch {
            setMapSyncHint((h) => ({ ...h, [t]: "Şəhəri koordinata görə tapmaq mümkün olmadı. Nöqtə seçilmədi." }));
        }
    }
    const countriesFiltered = useMemo(
        () =>
            countries.filter((x) =>
                x.name.toLowerCase().includes(search.toLowerCase()),
            ),
        [countries, search],
    );
    const citiesFiltered = useMemo(
        () =>
            (modalCities.data ?? []).filter((x) =>
                x.name.toLowerCase().includes(search.toLowerCase()),
            ),
        [modalCities.data, search],
    );
    const countryLabel = (id: string) =>
        countries.find((x) => String(x.id) === id)?.name ?? "Ölkə seçin";
    function submit(e: FormEvent) {
        e.preventDefault();
        if (vehicleValidationError) {
            const field = /həcm|tutumu/i.test(vehicleValidationError)
                ? "volume_m3"
                : /çəki|maksimum yük/i.test(vehicleValidationError)
                  ? "weight_kg"
                  : "load_vehicle_type_id";
            const errors = { [field]: vehicleValidationError };
            setClientErrors(errors);
            focusFirstInvalidField(formRef.current, errors);
            return;
        }

        const localErrors: Record<string, string> = {};
        if (!form.cargo_type_id) localErrors.cargo_type_id = "Yük növünü seçin.";
        if (!form.from_country_id) localErrors.from_country_id = "Yükləmə ölkəsini seçin.";
        if (!form.to_country_id) localErrors.to_country_id = "Çatdırılma ölkəsini seçin.";
        if (!form.load_vehicle_type_id) localErrors.load_vehicle_type_id = "Yük yeri növünü seçin.";
        if (!form.weight_ton || !Number.isFinite(Number(form.weight_ton)) || Number(form.weight_ton) <= 0) localErrors.weight_kg = "Çəkini düzgün daxil edin.";
        if (!form.count || !Number.isInteger(Number(form.count)) || Number(form.count) < 1) localErrors.quantity = "Say ən azı 1 olmalıdır.";
        if (form.date_mode === "choose" && !form.pickup_from) localErrors.pickup_from = "Yükləmə tarixini seçin.";
        if (form.price_mode === "fixed" && (!form.price || !Number.isFinite(Number(form.price)) || Number(form.price) <= 0)) localErrors.price = "Qiyməti düzgün daxil edin.";
        if (Object.keys(localErrors).length) {
            setClientErrors(localErrors);
            focusFirstInvalidField(formRef.current, localErrors);
            return;
        }
        setClientErrors({});

        const p: CreateLoadPayload = {
            title: cargo?.name ?? "Yük",
            cargo_type_id: Number(form.cargo_type_id),
            from_country_id: Number(form.from_country_id),
            from_location_id: Number(form.from_location_id) || null,
            from_lat: form.from_lat !== "" ? Number(form.from_lat) : null,
            from_lng: form.from_lng !== "" ? Number(form.from_lng) : null,
            from_customs_location: form.from_customs_location.trim() || null,
            to_country_id: Number(form.to_country_id),
            to_location_id: Number(form.to_location_id) || null,
            to_lat: form.to_lat !== "" ? Number(form.to_lat) : null,
            to_lng: form.to_lng !== "" ? Number(form.to_lng) : null,
            to_customs_location: form.to_customs_location.trim() || null,
            pickup_from:
                form.date_mode === "ready"
                    ? editing && loadQuery.data?.data.is_ready_for_loading
                        ? loadQuery.data.data.pickup_from
                        : today()
                    : form.pickup_from,
            is_ready_for_loading: form.date_mode === "ready",
            description: form.description.trim() || null,
            is_hazardous: form.is_hazardous,
            weight_kg: Number(form.weight_ton) * 1000,
            volume_m3: form.volume_m3 ? Number(form.volume_m3) : null,
            quantity: Number(form.count),
            load_vehicle_type_id: Number(form.load_vehicle_type_id),
            price:
                form.price_mode === "fixed" && form.price
                    ? Number(form.price)
                    : null,
            currency:
                form.price_mode === "fixed" && form.price
                    ? "USD"
                    : null,
            price_negotiable: form.price_mode === "negotiable",
            publish: true,
        };
        mutation.mutate(p);
    }
    const busy =
        countriesQ.isLoading ||
        cargoQ.isLoading ||
        bodiesQ.isLoading ||
        (editing && loadQuery.isLoading);
    const fieldErrors = useMemo(
        () => ({ ...extractFieldErrors(mutation.error), ...clientErrors }),
        [mutation.error, clientErrors],
    );
    useEffect(() => {
        if (mutation.isError && Object.keys(fieldErrors).length > 0) {
            focusFirstInvalidField(formRef.current, fieldErrors);
        }
    }, [mutation.isError, fieldErrors]);

    const err = mutation.error as {
        response?: { data?: { error?: { message?: string }; message?: string } };
    } | null;
    const error = err?.response?.data?.error?.message
        ?? (Object.keys(fieldErrors).length === 0 ? err?.response?.data?.message : undefined)
        ?? (mutation.isError && Object.keys(fieldErrors).length === 0
            ? "Elanı göndərmək mümkün olmadı."
            : "");
    if (!auth.isLoading && !canCreateLoad) {
        return (
            <div className="app-shell" data-theme="light">
                <MyWorkspaceSidebar />
                <div className="workspace">
                    <UnifiedTopbar page={editing ? "Elanı redaktə et" : "Yeni elan"} />
                    <main className="content-area">
                        <section className="form-page">
                            <h2>Yük sahibi hesabı tələb olunur</h2>
                            <p>Yük elanı yaratmaq və redaktə etmək yalnız yük sahibi hesabları üçün mümkündür.</p>
                            <Link to="/my/loads" className="outline-action">Elanlarıma qayıt</Link>
                        </section>
                    </main>
                </div>
            </div>
        );
    }

    return (
        <div className="app-shell" data-theme="light">
            <MyWorkspaceSidebar />
            <div className="workspace">
                <UnifiedTopbar page={editing ? "Elanı redaktə et" : "Yeni yük elanı"} />
                <main className="content-area">
                    <section className="form-page">
                        <div className="form-page-heading">
                            <div>
                                <span className="overline">
                                    LOAD MANAGEMENT
                                </span>
                                <h2>
                                    {editing
                                        ? "Elan məlumatlarını redaktə edin"
                                        : "Yeni yük elanı yaradın"}
                                </h2>
                                <p>
                                    {editing
                                        ? "Elanın məlumatlarını yeniləyin."
                                        : "Yük məlumatlarını daxil edin və moderasiyaya göndərin."}
                                </p>
                            </div>
                            <Link to="/my/loads" className="outline-action">
                                Geri qayıt
                            </Link>
                        </div>
                        {editing && loadQuery.isError ? (
                            <div className="my-loads-state" role="alert">
                                Elan məlumatlarını yükləmək mümkün olmadı. Elan
                                mövcud olmaya bilər və ya redaktə icazəniz
                                yoxdur.
                                <button
                                    type="button"
                                    className="outline-action"
                                    onClick={() =>
                                        navigate("/my/loads", { replace: true })
                                    }
                                >
                                    Mənim elanlarıma qayıt
                                </button>
                            </div>
                        ) : busy ? (
                            <div className="my-loads-state">
                                Məlumatlar yüklənir…
                            </div>
                        ) : (
                            <form
                                ref={formRef}
                                className="data-form load-ad-form"
                                noValidate
                                onSubmit={submit}
                            >
                                <section className="data-form-section">
                                    <h3>Yük məlumatları</h3>
                                    <label className="data-field data-field-wide">
                                        <span>Yük növü *</span>
                                        <select
                                            data-validation-field="cargo_type_id"
                                            required
                                            value={form.cargo_type_id}
                                            onChange={(e) =>
                                                set(
                                                    "cargo_type_id",
                                                    e.target.value,
                                                )
                                            }
                                        >
                                            <option value="">
                                                Yük növünü seçin
                                            </option>
                                            {(cargoQ.data ?? []).map((x) => (
                                                <option key={x.id} value={x.id}>
                                                    {x.name}
                                                </option>
                                            ))}
                                        </select>
                                        {fieldErrors.cargo_type_id && <small className="auth-error" role="alert">{fieldErrors.cargo_type_id}</small>}
                                    </label>

                                    <label
                                        className="load-choice"
                                        style={{
                                            margin: "0.6rem 0",
                                            border: "1px solid var(--brand-orange)",
                                        }}
                                    >
                                        <input
                                            type="checkbox"
                                            checked={form.is_hazardous}
                                            onChange={(e) =>
                                                set(
                                                    "is_hazardous",
                                                    e.target.checked,
                                                )
                                            }
                                        />
                                        ☣️ Təhlükəli yükdür
                                    </label>

                                    <div className="data-form-grid">
                                        <div className="data-field">
                                            <span>Haradan *</span>
                                            <button
                                                type="button"
                                                data-validation-fields="from_country_id from_location_id"
                                                className="load-place-trigger"
                                                onClick={() =>
                                                    openPlace("from")
                                                }
                                            >
                                                <MapPin size={17} />
                                                {countryLabel(
                                                    form.from_country_id,
                                                )}
                                                {form.from_location_name
                                                    ? ", " +
                                                      form.from_location_name
                                                    : ""}
                                                <Search size={16} />
                                            </button>
                                            {(fieldErrors.from_country_id || fieldErrors.from_location_id) && <small className="auth-error" role="alert">{fieldErrors.from_country_id || fieldErrors.from_location_id}</small>}
                                            <LocationMapPicker
                                                label="Yükləmə nöqtəsini xəritədə seçin"
                                                focus={cityCoordinates(fromMapCityQ.data, form.from_location_name)}
                                                selected={form.from_lat !== "" && form.from_lng !== "" ? { lat: Number(form.from_lat), lng: Number(form.from_lng) } : null}
                                                onSelect={(point) => void selectMapPoint("from", point)}
                                                onClear={() => { setForm((v) => ({ ...v, from_lat: "", from_lng: "" })); setMapSyncHint((h) => ({ ...h, from: "" })); }}
                                                hint={mapSyncHint.from}
                                            />
                                            <label className="data-field">
                                                <span>Gömrüklənmə yeri</span>
                                                <input
                                                    type="text"
                                                    maxLength={255}
                                                    value={form.from_customs_location}
                                                    onChange={(e) => set("from_customs_location", e.target.value)}
                                                    placeholder="Gömrük məntəqəsinin adı"
                                                />
                                            </label>
                                        </div>
                                        <div className="data-field">
                                            <span>Haraya *</span>
                                            <button
                                                type="button"
                                                data-validation-fields="to_country_id to_location_id"
                                                className="load-place-trigger"
                                                onClick={() => openPlace("to")}
                                            >
                                                <MapPin size={17} />
                                                {countryLabel(
                                                    form.to_country_id,
                                                )}
                                                {form.to_location_name
                                                    ? ", " +
                                                      form.to_location_name
                                                    : ""}
                                                <Search size={16} />
                                            </button>
                                            {(fieldErrors.to_country_id || fieldErrors.to_location_id) && <small className="auth-error" role="alert">{fieldErrors.to_country_id || fieldErrors.to_location_id}</small>}
                                            <LocationMapPicker
                                                label="Çatdırılma nöqtəsini xəritədə seçin"
                                                focus={cityCoordinates(toMapCityQ.data, form.to_location_name)}
                                                selected={form.to_lat !== "" && form.to_lng !== "" ? { lat: Number(form.to_lat), lng: Number(form.to_lng) } : null}
                                                onSelect={(point) => void selectMapPoint("to", point)}
                                                onClear={() => { setForm((v) => ({ ...v, to_lat: "", to_lng: "" })); setMapSyncHint((h) => ({ ...h, to: "" })); }}
                                                hint={mapSyncHint.to}
                                            />
                                            <label className="data-field">
                                                <span>Gömrüklənmə yeri</span>
                                                <input
                                                    type="text"
                                                    maxLength={255}
                                                    value={form.to_customs_location}
                                                    onChange={(e) => set("to_customs_location", e.target.value)}
                                                    placeholder="Gömrük məntəqəsinin adı"
                                                />
                                            </label>
                                        </div>
                                    </div>

                                    <div
                                            style={{
                                                display: "flex",
                                                justifyContent: "space-between",
                                                flexWrap: "wrap",
                                                marginTop: "0.7rem",
                                            }}
                                        >
                                            <label className="data-field">
                                                <span>Çəki (ton) *</span>
                                                <input
                                                    data-validation-fields="weight_kg weight_ton"
                                                    required
                                                    type="number"
                                                    min="0.01"
                                                    step="0.01"
                                                    value={form.weight_ton}
                                                    onChange={(e) =>
                                                        set(
                                                            "weight_ton",
                                                            e.target.value,
                                                        )
                                                    }
                                                    placeholder="Məs. 20"
                                                />
                                                {fieldErrors.weight_kg && <small className="auth-error" role="alert">{fieldErrors.weight_kg}</small>}
                                            </label>
                                            <label className="data-field">
                                                <span>Həcm (m³)</span>
                                                <input
                                                    data-validation-field="volume_m3"
                                                    type="number"
                                                    min="0.01"
                                                    step="0.01"
                                                    value={form.volume_m3}
                                                    onChange={(e) =>
                                                        set(
                                                            "volume_m3",
                                                            e.target.value,
                                                        )
                                                    }
                                                />
                                                {fieldErrors.volume_m3 && <small className="auth-error" role="alert">{fieldErrors.volume_m3}</small>}
                                            </label>
                                            <label className="data-field">
                                                <span>Say *</span>
                                                <input
                                                    required
                                                    type="number"
                                                    min="1"
                                                    step="1"
                                                    value={form.count}
                                                    onChange={(e) =>
                                                        set(
                                                            "count",
                                                            e.target.value,
                                                        )
                                                    }
                                                />
                                                {fieldErrors.quantity && <small className="auth-error" role="alert">{fieldErrors.quantity}</small>}
                                            </label>
                                        </div>
                                </section>
                                <section className="data-form-section">
                                    <h3>Nəqliyyat vasitəsinin növü *</h3>
                                    <button
                                        type="button"
                                        data-validation-field="load_vehicle_type_id"
                                        className="load-place-trigger load-body-type-trigger"
                                        aria-haspopup="dialog"
                                        aria-expanded={bodyModalOpen}
                                        onClick={() => {
                                            setBodySearch("");
                                            setActiveBodyCategory(null);
                                            setBodyModalOpen(true);
                                        }}
                                    >
                                        {selectedLoadVehicle &&
                                        getVehicleTypeImage(selectedLoadVehicle.image_path) ? (
                                            <img
                                                src={getVehicleTypeImage(selectedLoadVehicle.image_path)}
                                                alt=""
                                            />
                                        ) : (
                                            <span className="load-body-type-placeholder">＋</span>
                                        )}
                                        <span>
                                            {selectedLoadVehicle?.name ?? "Nəqliyyat vasitəsinin növünü seçin"}
                                        </span>
                                        <ChevronDown size={18} />
                                    </button>
                                    {fieldErrors.load_vehicle_type_id && <small className="auth-error" role="alert">{fieldErrors.load_vehicle_type_id}</small>}
                                    {vehicleValidationError && <p className="load-vehicle-validation" role="alert">{vehicleValidationError}</p>}
                                </section>
                                <section className="data-form-section">
                                    <h3>Yükləmə tarixi</h3>
                                    <div className="load-choice-row">
                                        <label
                                            className={
                                                form.date_mode === "ready"
                                                    ? "load-choice is-selected"
                                                    : "load-choice"
                                            }
                                        >
                                            <input
                                                type="radio"
                                                checked={
                                                    form.date_mode === "ready"
                                                }
                                                onChange={() =>
                                                    set("date_mode", "ready")
                                                }
                                            />
                                            Yükləməyə hazır
                                        </label>
                                        <label
                                            className={
                                                form.date_mode === "choose"
                                                    ? "load-choice is-selected"
                                                    : "load-choice"
                                            }
                                        >
                                            <input
                                                type="radio"
                                                checked={
                                                    form.date_mode === "choose"
                                                }
                                                onChange={() =>
                                                    set("date_mode", "choose")
                                                }
                                            />
                                            Tarix seçin
                                        </label>
                                    </div>
                                    {form.date_mode === "choose" && (
                                        <label className="data-field load-date-field">
                                            <span>Yükləmə tarixi *</span>
                                            <input
                                                required
                                                type="date"
                                                min={
                                                    editing
                                                        ? undefined
                                                        : today()
                                                }
                                                value={form.pickup_from}
                                                onChange={(e) =>
                                                    set(
                                                        "pickup_from",
                                                        e.target.value,
                                                    )
                                                }
                                            />
                                            {fieldErrors.pickup_from && <small className="auth-error" role="alert">{fieldErrors.pickup_from}</small>}
                                        </label>
                                    )}
                                </section>

                                <section className="data-form-section">
                                    <h3>Əlavə məlumat</h3>
                                    <label className="data-field data-field-wide">
                                        <textarea
                                            rows={3}
                                            maxLength={5000}
                                            value={form.description}
                                            onChange={(e) =>
                                                set(
                                                    "description",
                                                    e.target.value,
                                                )
                                            }
                                            placeholder="Yük haqqında təsvir…"
                                        />
                                    </label>
                                </section>
                                <section className="data-form-section">
                                    <h3>Qiymət</h3>
                                    <div className="load-choice-row">
                                        <label
                                            className={
                                                form.price_mode === "negotiable"
                                                    ? "load-choice is-selected"
                                                    : "load-choice"
                                            }
                                        >
                                            <input
                                                type="radio"
                                                checked={
                                                    form.price_mode ===
                                                    "negotiable"
                                                }
                                                onChange={() =>
                                                    set(
                                                        "price_mode",
                                                        "negotiable",
                                                    )
                                                }
                                            />
                                            Razılaşma ilə
                                        </label>
                                        <label
                                            className={
                                                form.price_mode === "fixed"
                                                    ? "load-choice is-selected"
                                                    : "load-choice"
                                            }
                                        >
                                            <input
                                                type="radio"
                                                checked={
                                                    form.price_mode === "fixed"
                                                }
                                                onChange={() =>
                                                    set("price_mode", "fixed")
                                                }
                                            />
                                            Qiymət təyin et
                                        </label>
                                    </div>
                                    {form.price_mode === "fixed" && (
                                        <div className="data-form-grid">
                                            <label className="data-field">
                                                <span>Qiymət (USD) *</span>
                                                <input
                                                    data-validation-field="price"
                                                    required
                                                    type="number"
                                                    min="0"
                                                    step="0.01"
                                                    value={form.price}
                                                    onChange={(e) =>
                                                        set(
                                                            "price",
                                                            e.target.value,
                                                        )
                                                    }
                                                />
                                                {fieldErrors.price && <small className="auth-error" role="alert">{fieldErrors.price}</small>}
                                            </label>
                                            <label className="data-field">
                                            </label>
                                        </div>
                                    )}
                                </section>
                                {error && (
                                    <div className="form-error" role="alert">
                                        {error}
                                    </div>
                                )}
                                <div className="data-form-actions">
                                    <button
                                        type="submit"
                                        className="primary-button"
                                        disabled={
                                            mutation.isPending
                                        }
                                    >
                                        {mutation.isPending
                                            ? "Göndərilir…"
                                            : editing
                                              ? "Dəyişiklikləri yadda saxla"
                                              : "Moderasiyaya göndər"}
                                    </button>
                                </div>
                            </form>
                        )}
                    </section>
                </main>
            </div>
            {target && (
                <div
                    className="load-modal-backdrop"
                    onMouseDown={(e) => {
                        if (e.target === e.currentTarget) setTarget(null);
                    }}
                >
                    <section
                        className="load-place-modal"
                        role="dialog"
                        aria-modal="true"
                    >
                        <header>
                            <div>
                                <h3>
                                    {step === "country"
                                        ? "Ölkə seçin"
                                        : "Şəhər seçin"}
                                </h3>
                                <p>
                                    {step === "city"
                                        ? country?.name
                                        : "Əvvəlcə ölkə, sonra şəhər seçin"}
                                </p>
                            </div>
                            <button
                                type="button"
                                onClick={() => setTarget(null)}
                                aria-label="Bağla"
                            >
                                <X />
                            </button>
                        </header>
                        <label className="load-modal-search">
                            <Search size={18} />
                            <input
                                autoFocus
                                value={search}
                                onChange={(e) => setSearch(e.target.value)}
                                placeholder={
                                    step === "country"
                                        ? "Ölkə axtar…"
                                        : "Şəhər axtar…"
                                }
                            />
                        </label>
                        <div className="load-modal-list">
                            {step === "country" ? (
                                countriesFiltered.map((c) => (
                                    <button
                                        type="button"
                                        key={c.id}
                                        onClick={() => pickCountry(c)}
                                    >
                                        <img src={`https://flagcdn.com/w40/${c.iso2.toLowerCase()}.png`} alt={c.name} /> {c.name}
                                        
                                    </button>
                                ))
                            ) : (
                                <>
                                    {modalCities.isLoading ? (
                                        <p>Şəhərlər yüklənir…</p>
                                    ) : (
                                        <>
                                            <button
                                                type="button"
                                                onClick={() => pickCity(null)}
                                            >
                                                Şəhər göstərilməsin
                                            </button>
                                            {citiesFiltered.map((c) => (
                                                <button
                                                    type="button"
                                                    key={c.id}
                                                    onClick={() => pickCity(c)}
                                                >
                                                    {c.name}
                                                </button>
                                            ))}
                                        </>
                                    )}
                                </>
                            )}
                        </div>
                        {step === "city" && (
                            <button
                                type="button"
                                className="load-modal-back"
                                onClick={() => {
                                    setStep("country");
                                    setCountry(null);
                                    setSearch("");
                                }}
                            >
                                Ölkə siyahısına qayıt
                            </button>
                        )}
                    </section>
                </div>
            )}
            {bodyModalOpen && (
                <div
                    className="load-modal-backdrop"
                    onMouseDown={(e) => {
                        if (e.target === e.currentTarget) {
                            setBodyModalOpen(false);
                            setActiveBodyCategory(null);
                        }
                    }}
                >
                    <section
                        className="load-place-modal load-body-modal"
                        role="dialog"
                        aria-modal="true"
                        aria-labelledby="load-body-modal-title"
                    >
                        <header>
                            <div>
                                <h3 id="load-body-modal-title">
                                    {activeBodyGroup?.label ??
                                        "Yük yeri növünü seçin"}
                                </h3>
                                <p>
                                    {activeBodyGroup
                                        ? "Alt kateqoriyanı seçin"
                                        : "Əsas kateqoriyanı seçin"}
                                </p>
                            </div>
                            <button
                                type="button"
                                onClick={() => {
                                    setBodyModalOpen(false);
                                    setActiveBodyCategory(null);
                                }}
                                aria-label="Bağla"
                            >
                                <X />
                            </button>
                        </header>
                        <label className="load-modal-search">
                            <Search size={18} />
                            <input
                                autoFocus
                                value={bodySearch}
                                onChange={(e) => setBodySearch(e.target.value)}
                                placeholder="Kateqoriya və ya növ axtar…"
                            />
                        </label>
                        {!activeBodyGroup ? (
                            <div className="load-body-category-grid">
                                {bodyGroupsFiltered.map((group) => (
                                    <button
                                        type="button"
                                        key={group.key}
                                        className="load-body-category-card"
                                        onClick={() =>
                                            setActiveBodyCategory(group.key)
                                        }
                                    >
                                        {getVehicleTypeImage(
                                            group.imagePath,
                                        ) && (
                                            <img
                                                src={getVehicleTypeImage(
                                                    group.imagePath,
                                                )}
                                                alt={group.label}
                                            />
                                        )}
                                        <span>{group.label}</span>
                                        <small>
                                            {group.items.length} alt növ
                                        </small>
                                    </button>
                                ))}
                                {bodyGroupsFiltered.length === 0 && (
                                    <p className="load-body-empty">
                                        Uyğun kateqoriya və ya növ tapılmadı.
                                    </p>
                                )}
                            </div>
                        ) : (
                            <>
                                <div className="load-body-subcategory-list">
                                    {activeBodyItems.map((item) => (
                                        <button
                                            type="button"
                                            key={item.id}
                                            className={
                                                form.load_vehicle_type_id ===
                                                String(item.id)
                                                    ? "load-body-subcategory-option is-selected"
                                                    : "load-body-subcategory-option"
                                            }
                                            onClick={() => {
                                                set(
                                                    "load_vehicle_type_id",
                                                    String(item.id),
                                                );
                                                setBodyModalOpen(false);
                                                setActiveBodyCategory(null);
                                            }}
                                        >
                                            <span>{item.name}</span>
                                            {item.capacity_m3 ? (
                                                <small>
                                                    {item.capacity_m3} m³
                                                </small>
                                            ) : null}
                                        </button>
                                    ))}
                                    {activeBodyItems.length === 0 && (
                                        <p className="load-body-empty">
                                            Bu kateqoriyada uyğun növ tapılmadı.
                                        </p>
                                    )}
                                </div>
                                <button
                                    type="button"
                                    className="load-modal-back"
                                    onClick={() => setActiveBodyCategory(null)}
                                >
                                    Əsas kateqoriyalara qayıt
                                </button>
                            </>
                        )}
                    </section>
                </div>
            )}
        </div>
    );
}
