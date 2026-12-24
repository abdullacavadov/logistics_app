<?php

namespace App\Http\Controllers\Api\V1;

use App\Http\Controllers\Controller;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Storage;

class BusinessPlaceController extends Controller
{
    private function owner(Request $request): bool
    {
        return DB::table('user_roles')->where(['user_id' => $request->user()->id, 'role' => 'business_owner'])->exists();
    }

    public function categories()
    {
        return response()->json(['data' => DB::table('business_categories')->where('is_active', true)->orderBy('name')->get(['id', 'name', 'marker_color', 'marker_icon'])]);
    }

    public function publicIndex(Request $request)
    {
        $query = DB::table('business_places as bp')
            ->join('business_categories as bc', 'bc.id', '=', 'bp.category_id')
            ->leftJoin('countries as c', 'c.id', '=', 'bp.country_id')
            ->leftJoin('locations as l', 'l.id', '=', 'bp.location_id')
            ->where('bp.status', 'published');

        if ($request->filled('search')) {
            $search = trim((string) $request->query('search'));
            $query->where(function ($q) use ($search) {
                $q->where('bp.name', 'like', '%' . $search . '%')
                  ->orWhere('bp.address', 'like', '%' . $search . '%')
                  ->orWhere('l.name', 'like', '%' . $search . '%');
            });
        }
        if ($request->filled('place_id')) $query->where('bp.id', (int) $request->query('place_id'));
        if ($request->filled('category_id')) $query->where('bp.category_id', (int) $request->query('category_id'));
        if ($request->filled('country_id')) $query->where('bp.country_id', (int) $request->query('country_id'));
        if ($request->filled('location_id')) $query->where('bp.location_id', (int) $request->query('location_id'));

        $places = $query->orderBy('bp.name')->limit(300)->get([
            'bp.id', 'bp.name', 'bp.description', 'bp.address', 'bp.lat', 'bp.lng',
            'bp.phone', 'bp.email', 'bp.website', 'bp.socials',
            'bc.id as category_id', 'bc.name as category_name', 'bc.marker_color as category_color', 'bc.marker_icon as category_icon',
            'c.name as country_name', 'l.name as city_name'
        ]);
        foreach ($places as $place) {
            $place->socials = $place->socials ? json_decode($place->socials, true) : [];
            $place->images = DB::table('business_place_images')
                ->where('business_place_id', $place->id)
                ->orderBy('sort_order')->orderBy('id')->get(['id', 'path', 'sort_order'])
                ->map(function ($image) {
                    $image->url = Storage::disk('public')->url($image->path);
                    unset($image->path);
                    return $image;
                });
        }
        return response()->json(['data' => $places]);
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
            $place->images = DB::table('business_place_images')->where('business_place_id', $place->id)->orderBy('sort_order')->orderBy('id')->get()->map(function ($image) {
                $image->url = Storage::disk('public')->url($image->path);
                return $image;
            });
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
            'phone' => ['required','string','regex:/^\\+[1-9][0-9]{7,14}$/','max:30'],
            'email' => 'nullable|email|max:190',
            'socials' => 'nullable|array|max:30',
            'socials.*.platform' => 'required|string|max:40',
            'socials.*.url' => 'required|url|max:255',
            'website' => 'nullable|url|max:255',
            'images' => 'required|array|min:1|max:10',
            'images.*' => 'required|image|mimes:jpg,jpeg,png,webp|max:5120',
        ]);
        if (!empty($data['location_id']) && !DB::table('locations')->where('id', $data['location_id'])->where('country_id', $data['country_id'])->exists()) {
            return response()->json(['error' => ['code' => 'location_country_mismatch', 'message' => 'Şəhər seçilmiş ölkəyə aid deyil.']], 422);
        }
        $files = $request->file('images', []);
        $socials = isset($data['socials']) ? json_encode($data['socials'], JSON_UNESCAPED_UNICODE) : null;
        unset($data['images'], $data['socials']);
        $storedPaths = [];
        try {
            $id = DB::transaction(function () use ($data, $files, $socials, $request, &$storedPaths) {
                $id = DB::table('business_places')->insertGetId([
                    ...$data,
                    'socials' => $socials,
                    'owner_id' => $request->user()->id,
                    'status' => 'pending',
                    'created_at' => now(),
                    'updated_at' => now(),
                ]);
                foreach ($files as $index => $file) {
                    $path = $file->store("business-places/{$id}", 'public');
                    if (!$path) throw new \RuntimeException('Şəkil faylı saxlanıla bilmədi.');
                    $storedPaths[] = $path;
                    DB::table('business_place_images')->insert([
                        'business_place_id' => $id,
                        'path' => $path,
                        'sort_order' => $index,
                        'created_at' => now(),
                        'updated_at' => now(),
                    ]);
                }
                return $id;
            });
        } catch (\Throwable $exception) {
            Storage::disk('public')->delete($storedPaths);
            throw $exception;
        }
        $place = DB::table('business_places')->where('id', $id)->first();
        $place->images = DB::table('business_place_images')->where('business_place_id', $id)->orderBy('sort_order')->get()->map(function ($image) {
            $image->url = Storage::disk('public')->url($image->path);
            return $image;
        });
        return response()->json(['data' => $place, 'message' => 'Məkan yaradıldı. Aktivləşdirmək üçün aylıq ödəniş edin.'], 201);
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
            'phone' => ['sometimes','required','string','regex:/^\\+[1-9][0-9]{7,14}$/','max:30'],
            'email' => 'nullable|email|max:190',
            'socials' => 'nullable|array|max:30',
            'socials.*.platform' => 'required|string|max:40',
            'socials.*.url' => 'required|url|max:255',
            'website' => 'nullable|url|max:255',
            'images' => 'sometimes|array|max:10',
            'images.*' => 'required|image|mimes:jpg,jpeg,png,webp|max:5120',
            'image_order' => 'required|string',
        ]);
        $effectiveCountryId = $data['country_id'] ?? $place->country_id;
        if (array_key_exists('location_id', $data) && $data['location_id'] && !DB::table('locations')->where('id', $data['location_id'])->where('country_id', $effectiveCountryId)->exists()) {
            return response()->json(['error' => ['code' => 'location_country_mismatch', 'message' => 'Şəhər seçilmiş ölkəyə aid deyil.']], 422);
        }

        $order = json_decode($request->input('image_order'), true);
        if (!is_array($order) || !array_is_list($order)) {
            return response()->json(['error' => ['code' => 'invalid_image_order', 'message' => 'Şəkillərin sıralaması düzgün deyil.']], 422);
        }
        $currentImages = DB::table('business_place_images')->where('business_place_id', $id)->orderBy('sort_order')->get();
        $currentIds = $currentImages->pluck('id')->map(fn ($value) => (int) $value)->all();
        $files = $request->file('images', []);
        $seenExisting = [];
        $seenNew = [];
        if (count($order) < 1 || count($order) > 10) {
            return response()->json(['error' => ['code' => 'invalid_image_count', 'message' => 'Məkan üçün 1–10 şəkil tələb olunur.']], 422);
        }
        foreach ($order as $token) {
            if (!is_string($token)) return response()->json(['error' => ['code' => 'invalid_image_order', 'message' => 'Şəkil sıralaması düzgün deyil.']], 422);
            if (preg_match('/^existing:(\\d+)$/', $token, $match)) {
                $imageId = (int) $match[1];
                if (!in_array($imageId, $currentIds, true) || in_array($imageId, $seenExisting, true)) {
                    return response()->json(['error' => ['code' => 'invalid_image_order', 'message' => 'Şəkil siyahısı dəyişib. Səhifəni yeniləyin.']], 422);
                }
                $seenExisting[] = $imageId;
            } elseif (preg_match('/^new:(\\d+)$/', $token, $match)) {
                $fileIndex = (int) $match[1];
                if (!array_key_exists($fileIndex, $files) || in_array($fileIndex, $seenNew, true)) {
                    return response()->json(['error' => ['code' => 'invalid_image_order', 'message' => 'Yeni şəkil siyahısı düzgün deyil.']], 422);
                }
                $seenNew[] = $fileIndex;
            } else {
                return response()->json(['error' => ['code' => 'invalid_image_order', 'message' => 'Şəkil sıralaması düzgün deyil.']], 422);
            }
        }
        if (count($seenNew) !== count($files)) {
            return response()->json(['error' => ['code' => 'invalid_image_order', 'message' => 'Yeni şəkillərin sıralaması natamamdır.']], 422);
        }
        if (array_key_exists('socials', $data)) $data['socials'] = $data['socials'] ? json_encode($data['socials'], JSON_UNESCAPED_UNICODE) : null;
        unset($data['images'], $data['image_order']);

        $removedPaths = [];
        $newPaths = [];
        try {
            DB::transaction(function () use ($id, $data, $order, $currentImages, $files, &$removedPaths, &$newPaths) {
                DB::table('business_places')->where('id', $id)->update([...$data, 'updated_at' => now()]);
                $keepIds = [];
                foreach ($order as $sortOrder => $token) {
                    if (str_starts_with($token, 'existing:')) {
                        $imageId = (int) substr($token, 9);
                        $keepIds[] = $imageId;
                        DB::table('business_place_images')->where('id', $imageId)->where('business_place_id', $id)->update([
                            'sort_order' => $sortOrder,
                            'updated_at' => now(),
                        ]);
                    } else {
                        $fileIndex = (int) substr($token, 4);
                        $file = $files[$fileIndex];
                        $path = $file->store("business-places/{$id}", 'public');
                        if (!$path) throw new \RuntimeException('Şəkil faylı saxlanıla bilmədi.');
                        $newPaths[] = $path;
                        DB::table('business_place_images')->insert([
                            'business_place_id' => $id,
                            'path' => $path,
                            'sort_order' => $sortOrder,
                            'created_at' => now(),
                            'updated_at' => now(),
                        ]);
                    }
                }
                foreach ($currentImages as $image) {
                    if (!in_array((int) $image->id, $keepIds, true)) {
                        $removedPaths[] = $image->path;
                        DB::table('business_place_images')->where('id', $image->id)->delete();
                    }
                }
            });
        } catch (\Throwable $exception) {
            Storage::disk('public')->delete($newPaths);
            throw $exception;
        }
        foreach ($removedPaths as $path) Storage::disk('public')->delete($path);

        $updated = DB::table('business_places')->where('id', $id)->first();
        $updated->images = DB::table('business_place_images')->where('business_place_id', $id)->orderBy('sort_order')->get()->map(function ($image) {
            $image->url = Storage::disk('public')->url($image->path);
            return $image;
        });
        return response()->json(['data' => $updated]);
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
