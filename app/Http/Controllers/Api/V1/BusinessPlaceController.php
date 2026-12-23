<?php

namespace App\Http\Controllers\Api\V1;

use App\Http\Controllers\Controller;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\DB;

class BusinessPlaceController extends Controller
{
    private function owner(Request $request): bool
    {
        return DB::table('user_roles')->where(['user_id' => $request->user()->id, 'role' => 'business_owner'])->exists();
    }

    public function categories()
    {
        return response()->json(['data' => DB::table('business_categories')->where('is_active', true)->orderBy('name')->get()]);
    }

    public function mine(Request $request)
    {
        if (!$this->owner($request)) return $this->forbidden();
        $places = DB::table('business_places as bp')
            ->leftJoin('business_categories as bc', 'bc.id', '=', 'bp.category_id')
            ->leftJoin('countries as c', 'c.id', '=', 'bp.country_id')
            ->leftJoin('locations as l', 'l.id', '=', 'bp.location_id')
            ->where('bp.owner_id', $request->user()->id)
            ->orderByDesc('bp.id')
            ->get(['bp.*', 'bc.name as category_name', 'c.name as country_name', 'l.name as city_name']);
        $placePrice = (float) (DB::table('subscription_settings')->where('id', 1)->value('monthly_place_price') ?? 0);
        foreach ($places as $place) {
            $place->socials = $place->socials ? json_decode($place->socials, true) : [];
            $place->subscription = DB::table('subscriptions')->where('kind', 'business_place')->where('place_id', $place->id)->orderByDesc('id')->first();
            $place->monthly_price_usd = $place->subscription->monthly_price_usd ?? $placePrice;
        }
        return response()->json(['data' => $places]);
    }

    public function quote(Request $request, int $id)
    {
        if (!$this->owner($request)) return $this->forbidden();
        $request->validate(['promo_code' => 'nullable|string|max:64']);
        $place = DB::table('business_places')->where('id', $id)->where('owner_id', $request->user()->id)->first();
        if (!$place || $place->status === 'deactivated') return response()->json(['error' => ['code' => 'place_not_found', 'message' => 'Məkan tapılmadı.']], 404);
        $country = DB::table('countries')->where('id', $place->country_id)->where('is_active', true)->first();
        $basePrice = (float) (DB::table('subscription_settings')->where('id', 1)->value('monthly_place_price') ?? 0);
        if (!$country || $basePrice <= 0) return response()->json(['error' => ['code' => 'price_not_configured', 'message' => 'Məkan abunəliyinin aylıq qiyməti administrator tərəfindən təyin edilməyib.']], 503);
        $multiplier = (float) ($country->subscription_multiplier ?? 0);
        if ($multiplier <= 0) return response()->json(['error' => ['code' => 'price_not_configured', 'message' => 'Məkan abunəliyinin aylıq qiyməti və ölkə əmsalı administrator tərəfindən təyin edilməyib.']], 503);
        $subtotal = round($basePrice * $multiplier, 2);
        $discounts = app(\App\Services\SubscriptionDiscountService::class)->calculate($country, $subtotal, $request->input('promo_code'), (int) $request->user()->id, 'business_place', $id);
        return response()->json(['data' => ['place_id' => $id, 'base_price_usd' => $basePrice, 'country_multiplier' => $multiplier, 'subtotal_usd' => $subtotal, ...$discounts, 'currency' => 'USD']]);
    }

    public function store(Request $request)
    {
        if (!$this->owner($request)) return $this->forbidden();
        $data = $request->validate([
            'category_id' => 'required|integer|exists:business_categories,id',
            'name' => 'required|string|max:200',
            'description' => 'nullable|string|max:5000',
            'country_id' => 'required|integer|exists:countries,id',
            'location_id' => 'nullable|integer|exists:locations,id',
            'address' => 'required|string|max:255',
            'lat' => 'required|numeric|between:-90,90',
            'lng' => 'required|numeric|between:-180,180',
            'phone' => ['required','string','regex:/^\+[1-9][0-9]{7,14}$/','max:30'],
            'email' => 'nullable|email|max:190',
            'socials' => 'nullable|array|max:30',
            'socials.*.platform' => 'required|string|max:40',
            'socials.*.url' => 'required|url|max:255',
            'website' => 'nullable|url|max:255',
        ]);
        if ($data['location_id'] && !DB::table('locations')->where('id', $data['location_id'])->where('country_id', $data['country_id'])->exists()) {
            return response()->json(['error' => ['code' => 'location_country_mismatch', 'message' => 'Şəhər seçilmiş ölkəyə aid deyil.']], 422);
        }
        $data['socials'] = isset($data['socials']) ? json_encode($data['socials'], JSON_UNESCAPED_UNICODE) : null;
        $id = DB::table('business_places')->insertGetId([
            ...$data,
            'owner_id' => $request->user()->id,
            'status' => 'pending',
            'created_at' => now(),
            'updated_at' => now(),
        ]);
        return response()->json(['data' => DB::table('business_places')->where('id', $id)->first(), 'message' => 'Məkan yaradıldı. Aktivləşdirmək üçün aylıq ödəniş edin.'], 201);
    }

    public function update(Request $request, int $id)
    {
        if (!$this->owner($request)) return $this->forbidden();
        $place = DB::table('business_places')->where('id', $id)->where('owner_id', $request->user()->id)->first();
        if (!$place) return response()->json(['error' => ['code' => 'place_not_found', 'message' => 'Məkan tapılmadı.']], 404);
        $data = $request->validate([
            'category_id' => 'sometimes|required|integer|exists:business_categories,id',
            'name' => 'sometimes|required|string|max:200',
            'description' => 'nullable|string|max:5000',
            'country_id' => 'sometimes|required|integer|exists:countries,id',
            'location_id' => 'nullable|integer|exists:locations,id',
            'address' => 'sometimes|required|string|max:255',
            'lat' => 'sometimes|required|numeric|between:-90,90',
            'lng' => 'sometimes|required|numeric|between:-180,180',
            'phone' => ['sometimes','required','string','regex:/^\+[1-9][0-9]{7,14}$/','max:30'],
            'email' => 'nullable|email|max:190',
            'socials' => 'nullable|array|max:30',
            'socials.*.platform' => 'required|string|max:40',
            'socials.*.url' => 'required|url|max:255',
            'website' => 'nullable|url|max:255',
        ]);
        $effectiveCountryId = $data['country_id'] ?? $place->country_id;
        if (isset($data['location_id']) && $data['location_id'] && !DB::table('locations')->where('id', $data['location_id'])->where('country_id', $effectiveCountryId)->exists()) {
            return response()->json(['error' => ['code' => 'location_country_mismatch', 'message' => 'Şəhər seçilmiş ölkəyə aid deyil.']], 422);
        }
        if (array_key_exists('socials', $data)) $data['socials'] = $data['socials'] ? json_encode($data['socials'], JSON_UNESCAPED_UNICODE) : null;
        DB::table('business_places')->where('id', $id)->update([...$data, 'updated_at' => now()]);
        return response()->json(['data' => DB::table('business_places')->where('id', $id)->first()]);
    }

    public function destroy(Request $request, int $id)
    {
        if (!$this->owner($request)) return $this->forbidden();
        $place = DB::table('business_places')->where('id', $id)->where('owner_id', $request->user()->id)->first();
        if (!$place) return response()->json(['error' => ['code' => 'place_not_found', 'message' => 'Məkan tapılmadı.']], 404);
        DB::table('business_places')->where('id', $id)->update(['status' => 'deactivated', 'updated_at' => now()]);
        DB::table('subscriptions')->where('kind', 'business_place')->where('place_id', $id)->whereIn('status', ['active','grace'])->update(['status' => 'cancelled', 'auto_renew' => false, 'updated_at' => now()]);
        return response()->json(['data' => ['deactivated' => true]]);
    }

    private function forbidden()
    {
        return response()->json(['error' => ['code' => 'business_owner_required', 'message' => 'Məkan sahibi hesabı tələb olunur.']], 403);
    }
}
