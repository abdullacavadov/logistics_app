<?php

namespace App\Http\Controllers\Api\V1;

use App\Http\Controllers\Controller;
use App\Services\SubscriptionService;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\DB;
use Illuminate\Validation\ValidationException;

class CarrierRouteController extends Controller
{
    public function index(Request $request)
    {
        $query = DB::table('carrier_routes as r')
            ->join('users as u', 'u.id', '=', 'r.user_id')
            ->join('countries as fc', 'fc.id', '=', 'r.from_country_id')
            ->leftJoin('countries as tc', 'tc.id', '=', 'r.to_country_id')
            ->leftJoin('locations as fl', 'fl.id', '=', 'r.from_location_id')
            ->leftJoin('locations as tl', 'tl.id', '=', 'r.to_location_id')
            ->join('load_vehicle_types as lvt', 'lvt.id', '=', 'r.load_vehicle_type_id')
            ->where('r.status', 'active')
            ->where(fn ($q) => $q->whereNull('r.loading_date')->orWhere('r.loading_date', '>=', now()->toDateString()));

        foreach (['from_country_id', 'from_location_id', 'load_vehicle_type_id'] as $field) {
            if ($request->filled($field)) $query->where("r.$field", $request->input($field));
        }
        if ($request->filled('to_country_id')) {
            $query->where(fn ($q) => $q->whereNull('r.to_country_id')->orWhere('r.to_country_id', $request->input('to_country_id')));
        }
        if ($request->filled('to_location_id')) {
            $query->where(fn ($q) => $q->whereNull('r.to_country_id')->orWhere('r.to_location_id', $request->input('to_location_id')));
        }
        if ($request->filled('min_weight')) $query->where('r.weight_tons', '>=', $request->input('min_weight'));
        if ($request->filled('max_weight')) $query->where('r.weight_tons', '<=', $request->input('max_weight'));
        if ($request->filled('min_price') || $request->filled('max_price')) $query->where('r.currency', 'USD');
        if ($request->filled('min_price')) $query->where('r.price', '>=', $request->input('min_price'));
        if ($request->filled('max_price')) $query->where('r.price', '<=', $request->input('max_price'));
        if ($request->filled('date_from')) $query->whereDate('r.loading_date', '>=', $request->input('date_from'));
        if ($request->filled('search')) {
            $search = '%' . str_replace(['%', '_'], ['\\%', '\\_'], $request->input('search')) . '%';
            $query->where(function ($q) use ($search) {
                $q->where('fc.name', 'like', $search)->orWhere('tc.name', 'like', $search)
                    ->orWhere('fl.name', 'like', $search)->orWhere('tl.name', 'like', $search)
                    ->orWhere('lvt.name', 'like', $search)->orWhere('u.name', 'like', $search);
            });
        }
        $direction = $request->input('sort') === 'oldest' ? 'asc' : 'desc';

        return response()->json(['data' => $query->orderBy('r.id', $direction)->select(
            'r.*', 'u.name as carrier_name',
            'fc.name as from_country_name', 'fc.iso2 as from_country_iso2', 'fl.name as from_location_name',
            'tc.name as to_country_name', 'tc.iso2 as to_country_iso2', 'tl.name as to_location_name',
            'lvt.name as load_vehicle_type_name'
        )->paginate($request->integer('per_page', 15))]);
    }

    public function adminPending(Request $request)
    {
        if (!DB::table('user_roles')->where(['user_id' => $request->user()->id, 'role' => 'admin'])->exists()) {
            return $this->error('forbidden', 'Administrator hüququ lazımdır', 403);
        }

        $rows = DB::table('carrier_routes as r')
            ->join('users as u', 'u.id', '=', 'r.user_id')
            ->leftJoin('countries as fc', 'fc.id', '=', 'r.from_country_id')
            ->leftJoin('countries as tc', 'tc.id', '=', 'r.to_country_id')
            ->leftJoin('locations as fl', 'fl.id', '=', 'r.from_location_id')
            ->leftJoin('locations as tl', 'tl.id', '=', 'r.to_location_id')
            ->leftJoin('load_vehicle_types as lvt', 'lvt.id', '=', 'r.load_vehicle_type_id')
            ->where('r.status', 'pending_moderation')->orderBy('r.created_at')
            ->select('r.*', 'u.name as carrier_name', 'fc.name as from_country_name', 'fl.name as from_location_name',
                'tc.name as to_country_name', 'tl.name as to_location_name', 'lvt.name as load_vehicle_type_name')
            ->paginate($request->integer('per_page', 20));

        return response()->json($rows);
    }

    public function moderate(Request $request, int $id)
    {
        if (!DB::table('user_roles')->where(['user_id' => $request->user()->id, 'role' => 'admin'])->exists()) {
            return $this->error('forbidden', 'Administrator hüququ lazımdır', 403);
        }
        $data = $request->validate(['decision' => 'required|in:approve,reject']);
        $route = DB::table('carrier_routes')->where('id', $id)->first();
        if (!$route) return $this->error('not_found', 'Marşrut tapılmadı', 404);
        if ($route->status !== 'pending_moderation') return $this->error('bad_status', 'Yalnız moderasiya gözləyən marşrutlara qərar verilə bilər', 409);
        $status = $data['decision'] === 'approve' ? 'active' : 'rejected';
        DB::table('carrier_routes')->where('id', $id)->update(['status' => $status, 'updated_at' => now()]);
        return response()->json(['data' => ['id' => $id, 'status' => $status]]);
    }

    public function mine(Request $request)
    {
        return response()->json(['data' => DB::table('carrier_routes as r')
            ->leftJoin('countries as fc', 'fc.id', '=', 'r.from_country_id')
            ->leftJoin('countries as tc', 'tc.id', '=', 'r.to_country_id')
            ->leftJoin('locations as fl', 'fl.id', '=', 'r.from_location_id')
            ->leftJoin('locations as tl', 'tl.id', '=', 'r.to_location_id')
            ->leftJoin('load_vehicle_types as lvt', 'lvt.id', '=', 'r.load_vehicle_type_id')
            ->where('r.user_id', $request->user()->id)
            ->orderByDesc('r.id')
            ->select('r.*', 'fc.name as from_country_name', 'fl.name as from_location_name',
                'tc.name as to_country_name', 'tl.name as to_location_name', 'lvt.name as load_vehicle_type_name')
            ->get()]);
    }

    public function store(Request $request)
    {
        $this->ensureCarrier($request, true);
        $data = $request->validate($this->rules());
        $this->validateLocations($data);
        $this->enforceQuantityLimit($request, (int) $data['quantity']);
        $this->enforceRoleRouteLimit($request);

        $id = DB::table('carrier_routes')->insertGetId($this->normalize($data) + [
            'user_id' => $request->user()->id,
            'status' => 'pending_moderation',
            'created_at' => now(),
            'updated_at' => now(),
        ]);

        return response()->json(['data' => DB::table('carrier_routes')->find($id)], 201);
    }

    public function update(Request $request, int $id)
    {
        $this->ensureCarrier($request);
        $route = DB::table('carrier_routes')->where('user_id', $request->user()->id)->find($id);
        if (!$route) return $this->error('not_found', 'Marşrut tapılmadı', 404);
        if ($route->status !== 'active') return $this->error('locked', 'Bu statusda marşrut redaktə edilə bilməz', 409);

        $data = $request->validate($this->rules(true));
        $this->validateLocations($data, $route);
        $this->enforceQuantityLimit($request, (int) ($data['quantity'] ?? $route->quantity));
        DB::table('carrier_routes')->where('id', $id)->update($this->normalize($data, $route) + ['updated_at' => now()]);

        return response()->json(['data' => DB::table('carrier_routes')->find($id)]);
    }

    public function cancel(Request $request, int $id)
    {
        $this->ensureCarrier($request);
        $updated = DB::table('carrier_routes')->where('id', $id)->where('user_id', $request->user()->id)
            ->where('status', 'active')->update(['status' => 'cancelled', 'updated_at' => now()]);
        if (!$updated) return $this->error('not_found', 'Aktiv marşrut tapılmadı', 404);
        return response()->json(['data' => ['id' => $id, 'status' => 'cancelled']]);
    }

    private function rules(bool $partial = false): array
    {
        $p = $partial ? 'sometimes|' : '';
        return [
            'from_country_id' => $p.'required|integer|exists:countries,id',
            'from_location_id' => 'nullable|integer|exists:locations,id',
            'to_country_id' => $p.'nullable|integer|exists:countries,id',
            'to_location_id' => 'nullable|integer|exists:locations,id',
            'load_vehicle_type_id' => $p.'required|integer|exists:load_vehicle_types,id',
            'weight_tons' => $p.'required|numeric|gt:0|lte:100000',
            'quantity' => $p.'required|integer|min:1|max:1000',
            'loading_date' => 'nullable|date|after_or_equal:today',
            'is_ready_for_loading' => 'sometimes|boolean',
            'additional_info' => 'nullable|string|max:3000',
            'price' => 'nullable|numeric|min:0|max:999999999',
            'currency' => 'nullable|required_with:price|string|size:3',
            'price_negotiable' => 'sometimes|boolean',
        ];
    }

    private function normalize(array $data, ?object $existing = null): array
    {
        $ready = (bool) ($data['is_ready_for_loading'] ?? $existing->is_ready_for_loading ?? false);
        $negotiable = (bool) ($data['price_negotiable'] ?? $existing->price_negotiable ?? true);
        $data['loading_date'] = $ready ? null : ($data['loading_date'] ?? $existing->loading_date ?? null);
        $data['is_ready_for_loading'] = $ready;
        $data['price_negotiable'] = $negotiable;
        $price = $data['price'] ?? $existing->price ?? null;
        if ($negotiable || $price === null) {
            $data['price'] = null;
            $data['currency'] = null;
        } else {
            $data['price'] = $price;
            $data['currency'] = 'USD';
        }
        return $data;
    }

    private function validateLocations(array $data, ?object $existing = null): void
    {
        foreach (['from', 'to'] as $prefix) {
            $country = $data[$prefix.'_country_id'] ?? $existing->{$prefix.'_country_id'} ?? null;
            $location = $data[$prefix.'_location_id'] ?? $existing->{$prefix.'_location_id'} ?? null;
            if ($location && !DB::table('locations')->where(['id' => $location, 'country_id' => $country])->exists()) {
                throw ValidationException::withMessages([$prefix.'_location_id' => 'Seçilmiş şəhər ölkəyə aid deyil.']);
            }
        }
        $fromCountry = $data['from_country_id'] ?? $existing->from_country_id ?? null;
        $toCountry = $data['to_country_id'] ?? $existing->to_country_id ?? null;
        if ($fromCountry && $toCountry && $fromCountry === $toCountry) {
            // Same-country routes are valid; this branch intentionally documents no restriction.
        }
    }

    private function enforceQuantityLimit(Request $request, int $quantity): void
    {
        $hasCompany = DB::table('companies')->where('user_id', $request->user()->id)->exists();
        if (!$hasCompany && $quantity > 1) {
            throw ValidationException::withMessages(['quantity' => 'Adi daşıyıcı maksimum 1 maşın qeyd edə bilər.']);
        }
    }

    private function enforceRoleRouteLimit(Request $request): void
    {
        $userId = (int) $request->user()->id;
        $isForwarder = DB::table('user_roles')->where(['user_id' => $userId, 'role' => 'forwarder'])->exists();

        // Forwarders have unlimited routes; carriers may have one active or pending route.
        if (!$isForwarder) {
            $routeExists = DB::table('carrier_routes')
                ->where('user_id', $userId)
                ->whereIn('status', ['active', 'pending_moderation'])
                ->exists();

            if ($routeExists) {
                abort(response()->json([
                    'error' => [
                        'code' => 'route_limit_reached',
                        'message' => 'Daşıyıcı hesabı yalnız 1 aktiv marşrut yarada bilər.',
                    ],
                ], 403));
            }
        }
    }

    private function ensureCarrier(Request $request, bool $requireActiveSubscription = false): void
    {
        if (!DB::table('user_roles')->where('user_id', $request->user()->id)->whereIn('role', ['carrier', 'forwarder'])->exists()) {
            abort(response()->json(['error' => ['code' => 'not_carrier', 'message' => 'Daşıyıcı hüququ lazımdır']], 403));
        }

        if ($requireActiveSubscription && !app(SubscriptionService::class)->hasActiveCarrierSubscription($request->user()->id)) {
            abort(response()->json([
                'error' => [
                    'code' => 'subscription_required',
                    'message' => 'Marşrut yaratmaq üçün aktiv abunəlik tələb olunur.',
                ],
            ], 402));
        }
    }

    private function error(string $code, string $message, int $status)
    {
        return response()->json(['error' => ['code' => $code, 'message' => $message]], $status);
    }
}
